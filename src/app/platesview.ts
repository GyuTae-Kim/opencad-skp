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
 * - 572차: 「앞 판의 부품과 견주기…」(versusview.ts)는 고른 앞 판의 목록과 이 목록을 견준다. 다시 찾으면 견준 것은 놓는다
 * - 588차: 「가공 도면 인쇄」(drawview.ts)는 부품마다 한 쪽에 윤곽과 구멍 · 홈의 자리를 그려 인쇄한다
 * - 589차: 「조립 그림」(apartview.ts — 누를 때 받는 조각)은 3D 보기의 부품마다 번호를 붙이고 조립한 방향으로 떨어뜨려 보이고 인쇄한다
 * - 590차: 「치수 도면」(sizeview.ts — 누를 때 받는 조각)은 가구 전체를 앞 · 위 · 오른쪽에서 본 그림에 전체 크기와 칸의 안쪽 치수를 넣어 인쇄하고 DXF로 저장한다
 * - 591차: 「작업 묶음 인쇄」(packview.ts — 누를 때 받는 조각)는 위의 도면과 표 가운데 고른 것을 한 번에 인쇄한다. 단추는 저장 · 인쇄 · 셈 · 목록으로 묶어 놓는다
 * - 592차: 「가구 나누기」(furnview.ts — 누를 때 받는 조각)는 가구가 여럿인 모형을 가구마다 나눠 보이고 고친다. 치수 도면 · 조립 그림 · 작업 묶음이 이것을 쓰므로 그것들과 함께 받는다
 * - 593차: 고친 가구 번호와 앞, 부품마다의 돌리기, 작업 묶음에 넣을 것을 파일마다 이 브라우저에 기억한다(keep.ts). 이름표와 원판 배치는 부품마다 어느 가구의 것인지 적는다(owners.ts). 둘 다 가구 나누기의 조각을 쓴다
 * - 596차: 「철물 목록」(goodsview.ts — 누를 때 받는 조각)은 판도 각재도 아닌 그룹과 구성 요소를 종류마다, 가구마다 센다
 * - 598차: 「재료비 셈」(costview.ts — 누를 때 받는 조각)은 원판 배치 · 각재 자르기 · 엣지 · 철물 · 가공이 센 것에 사람이 넣은 값을 곱해 더하고 가구마다 나눈다. 남은 각재도 각재 자르기의 재료로 고른다(barview.ts)
 * - 604차: 「만들기 전 점검」(checkview.ts — 누를 때 받는 조각)은 자르기 전에 파고든 부품과 구멍, 문과 서랍이 걸리는 것을 찾는다. 줄을 누르는 동안은 그 부품들만 보인다
 * - 606차: 「포장과 출고」(loadview.ts — 누를 때 받는 조각)는 현장에 보낼 것을 묶음으로 나누고 묶음 이름표와 출고 목록을 인쇄한다. 작업장 화면의 「실었음」이 같은 묶음을 쓴다
 * - 608차: 「설치도」(installview.ts — 누를 때 받는 조각)는 가구를 현장의 어느 벽 어디에 어떤 차례로 놓는지 그린다. 작업장 화면의 「설치함」이 같은 차례를 쓴다
 * - 609차: 「여러 현장 함께 재단」(poolview.ts — 누를 때 받는 조각)은 여러 파일의 부품을 모아 한 번에 앉히고 이름표와 표시, 재료비를 현장마다 나눈다. 다른 SKP는 화면에 띄우지 않고 이 탭과 같은 길로 읽는다(readJob)
 * - 611차: 「원판에 앉히기」의 「나란한 문짝의 무늬 잇기」(matchview.ts — 누를 때 받는 조각)는 나란한 문짝과 서랍 앞판을 한 원판에 차례대로 앉히게 묶는다. 묶어 둔 파일이면 배치하기 전에 받는다
 * - 610차: 「가진 재료와 발주」(stockview.ts — 누를 때 받는 조각)는 드는 원판 · 각재 · 엣지 · 철물에서 창고의 장부에 적힌 것을 빼고 살 것을 사는 곳마다 적는다. 장부를 쓰고 있으면 다 자른 원판을 장부에서 뺄지 이 탭에서 묻는다
 * - 613차: 「철물 구멍의 틀」(setsview.ts — 누를 때 받는 조각. 틀을 기억해 두었으면 목록과 함께)은 함께 뚫는 구멍을 틀로 기억하고 모든 부품에서 빠지거나 어긋난 묶음을 찾는다. 점검 · 가공 도면 · 가공 합계 · 작업장이 같은 답을 쓴다
 * - 605차: 「견적서」(quoteview.ts — 누를 때 받는 조각)는 재료비 셈에 품과 이윤을 얹거나 직접 적은 값으로 고객에게 줄 견적서와 만드는 사람의 속셈을 인쇄한다
 * - 599차: 「재단 의뢰표」(orderview.ts — 누를 때 받는 조각)는 재단 업체마다의 서식으로 부품을 적어 엑셀 파일과 CSV로 낸다
 * - 601차: 「작업장」(shopview.ts — 누를 때 받는 조각)은 부품마다 잘랐음 · 가공함 · 조립함을 표시하고 남은 수를 보인다. 표시한 적이 있는 파일이면 구역을 바로 보인다
 * - 597차: 철물로 센 것의 조각(경첩의 컵과 팔, 봉 손잡이, 레일)은 처음부터 부품 목록에서 뺀다(aside.ts). 자를 판이 아닌데 번호와 이름표와 배치를 차지했고, 하나로 세는 것은 큰 판이 들지 않은 묶음뿐이다. 무엇을 몇 개 뺐는지 목록의 셈 옆에 적고 되돌린다.
 *   찾은 목록(found)은 그대로 두고 뺀 목록을 모든 묶음에 준다. 고른 것은 이 파일에 기억하므로 기억을 읽은 다음 번호와 함께 정한다(trim → number)
 * - 574차: 옆면에 칠한 재질은 어느 변에 얼마나 있는지 적고, 그 가운데 엣지 테이프로 셀 것은 사람이 고른다(edgeview.ts). 옆면에 재질이 없거나 넓은 면과 같으면 전과 같다
 * - 575차: 고른 재질에 테이프의 두께를 넣으면 마감 크기와 재단 크기를 나란히 적고, DXF의 자르는 윤곽과 재단 배치·이름표도 그 재단 크기를 쓴다. 넣지 않으면 전과 같다
 * - 577차: 그때 옆면 구멍과 홈은 재단한 판의 끝에서 잰 자리와 깊이도 적는다(목록은 괄호 안에, CSV는 마감과 재단의 두 칸 — convert/sidecuts.ts)
 * - 586차: 「가공 합계」(worksview.ts)는 목록의 구멍과 홈을 규격마다 모두 더해 보인다. 펴지 않으면 셈하지 않는다. 587차: 그 줄을 눌러도 든 부품들을 같은 꼴로 강조한다
 * - 줄을 누르면 3D 보기에서 그 부품들을 강조한다(카메라와 숨긴 것은 그대로). 574차: 다른 부품 뒤에 가린 것도 모서리가 비쳐 보인다(plateglow.ts). 564차: 한 그룹 안의 떨어진 판과 그룹에 넣지 않은 판은 노드가 아니라 삼각형 구간으로 강조한다. 3D 보기에서 부품을 고르면 그 줄을 표시한다
 * - 635차: 고친 가구를 보는 동안 「SketchUp으로 되돌리기」(backview.ts — 누를 때 받는 조각)로 그 가구를 COLLADA 파일로 저장한다. 차례로 한 고침을 워커가 처음 파일에서 다시 해 짓는다
 */
import type { Box3, CameraState, IndexRange, Viewer3d } from 'opencad-viewer3d';
import type { Pick3d } from 'opencad-viewer3d/types';
import { MeshMaker } from '../convert/make';
import { MESH_MIME, MeshRefused, type MeshFile } from '../convert/rules';
import { boxOf } from './apartmesh';
import type { ApartHost, ApartView } from './apartview';
import { type Cut, cutList, spotsOf } from './aside';
import { asideOf } from './goods';
import type { Keep, Kept, KeptAside } from './keep';
import type { FinishView, Trial } from './finishview';
import type { FitView } from './fitview';
import { held } from './press';
import type { RunView } from './runview';
import type { BackView } from './backview';
import { type Deed, DEEDS, rank } from './deeds';
import type { FurnView, Past, Trimmed } from './furnview';
import type { CheckView } from './checkview';
import type { WorkKind } from './costs';
import type { CostView } from './costview';
import type { QuoteView } from './quoteview';
import type { InstallView } from './installview';
import type { LoadView } from './loadview';
import type { MatchView } from './matchview';
import { keyOf } from './shopmarks';
import type { GoodsView } from './goodsview';
import type { PackView } from './packview';
import type { Job } from './pool';
import type { PoolView } from './poolview';
import type { RemakeView } from './remakeview';
import type { ShopView } from './shopview';
import type { SizeView } from './sizeview';
import type { StepView } from './stepview';
import { anySets } from './setkey';
import type { SetsView } from './setsview';
import { anyStock } from './stockkey';
import type { StockView } from './stockview';
import type { Added } from './leadjob';
import type { LeadView } from './leadview';
import type { HingeView } from './hingeview';
import type { HoleView } from './holeview';
import type { DropView } from './dropview';
import type { DoorView } from './doorview';
import { changesInside } from './insidestore';
import type { InsideView } from './insideview';
import type { FrontView } from './frontview';
import type { RowView } from './rowview';
import type { LightView } from './lightview';
import type { TopView } from './topview';
import type { HangView } from './hangview';
import type { NicheView } from './nicheview';
import type { Rounded } from './fitview';
import type { RailView } from './railview';
import type { SurveyView } from './surveyview';
import type { Goto } from './surveyjob';
import type { Threads } from './threads';
import type { PaintView } from './paintview';
import { safeStorage } from './backdrop';
import { createDoc, litIds, litRanges, nodeSelection, pickDeepest, selectedNode, selectionIds, selectionRanges, type Selection, type SkpDoc } from './doc';
import { h } from './dom';
import { downloadBlob } from './exporter';
import { exportScope, scopeEmpty } from './exportparts';
import { fileText as F, isAppName, joinMixed, mix, nameText, type Mixed } from './filetext';
import { baseName, fmtCount, fmtNum, formatBytes } from './format';
import { errorParts, mixNodes, mixText, uiText } from './i18n';
import { pickSkp } from './infotab';
import { DrawView, type Rip } from './drawview';
import { JoinsView } from './joinview';
import { anyKept } from './keepkey';
import { LabelView } from './labelview';
import { moreBtn } from './more';
import { NestView } from './nestview';
import { EdgeView, type PlateCut } from './edgeview';
import type { OrderView } from './orderview';
import type { Overlay } from './overlay';
import { groupSection, hint, loadFailText, section } from './panel';
import { noOf, twinNo } from './partno';
import { nameOf, num, save, table, text } from './partscsv';
import { creases } from './plateglow';
import type { SideCut } from '../convert/sidecuts';
import { barTexts, boreTexts, carveTexts, CAVITY, CROSS, lostNote, millTexts, names, put, rimSaid, rimsShown, rimTexts, rowNotes, type Sawn, sideNote, slopeNote, slotTexts, tieNote, tiltNote, untold } from './platetext';
import { isBigScene, type BackAsk, type FacesAsk, type FinishAsk, type InsideAsk, type FitAsk, type GoodsPicks, type PastAsk, type MadeScene, type MeshCut, type MeshScope, type PartPrints, type PlateCarve, type PlateLay, type PlateList, type PlateLoop, type PlateMill, type PlateRow, type PlateVersus, type PlateWhy, type KeepAsk, type RowAsk, type RunAsk, type SizeAsk } from './protocol';
import { nodeRanges, normalizeRanges, subtractRanges } from './tree';
import { mmPerSceneUnit, plainUnit, usesDecimalComma, type UnitsDisplay } from './units';
import { BarView } from './barview';
import type { Built, ResizeView } from './resizeview';
import { RecutView } from './recut';
import { VersusView } from './versusview';
import { WorksView } from './worksview';

export { boreTexts, carveTexts, slotTexts };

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
  /** 589차: 항목 보이기를 다시 맞춘다(그 끝에 cover를 부른다), 카메라, 3D 보기의 테마를 화면의 것으로 */
  refresh(): void;
  fly(to: CameraState): void;
  camera(box: Box3): CameraState | null;
  theme(): void;
  /** 재는 중인가 */
  measuring(): boolean;
  /** 601차: 3D 보기를 담은 칸과, 휴대폰이면 패널을 닫아 3D가 보이게 */
  stage?(): HTMLElement | null;
  reveal?(): void;
  /** 화면을 다 덮는 상자를 열었다(back: Esc가 할 일) · 닫았다(null). 그동안 앱의 키는 뒤로 가지 않는다 */
  modal?(back: (() => void) | null): void;
  /** 605차: 화면에 켜진 단면 */
  cuts?(): MeshCut[];
  /** 593차: 연 파일의 내용의 지문(SHA-256). 구하지 못하면 null */
  print?(): PromiseLike<ArrayBuffer | null> | null;
  /** 614차: 파일이 아니라 치수를 바꿔 지은 가구다: 3D 보기에는 처음 모형이 있다 */
  sized?: true;
  /** 617차: 파일 대신 이 장들로 지은 부엌이다: 크기 바꾸기 · 마감 · 벽에 맞추기는 워커가 부엌을 다시 지은 다음에 한다 */
  base?: RunAsk;
  /** 628차: 처음 모형이나 지은 부엌을 고친 가구다(벽에 맞춤 · 구멍 · 상판을 나눔): 그 처음 화면과, 여기까지 한 고침들, 마지막 고침과 그 앞의 가구 */
  step?: { root: PlatesView; kind: Deed; past: readonly PastAsk[]; before: Past; /** 633차: 마지막 고침을 한 화면 */ from: PlatesView };
  /** 615차: 지은 가구의 조립 그림이 쓸 3D 보기 */
  apart?: Omit<ApartHost, 'out'>;
  /** 615차: 처음부터 기억한 것으로 볼 것과, 엣지로 볼 재질과 두께(마감을 바꾼 목록) */
  seed?: Kept;
  tapes?: ReadonlyMap<string, number>;
  /** 늦게 받는 조각을 받았다 · 받지 못했다(다시 시도) */
  loaded(name: string): void;
  failed(name: string, again: () => void, e: unknown): void;
}

const WHYS: Readonly<Record<PlateWhy, string>> = {
  block: '덩어리나 네모나지 않은 막대',
  curved: '휜 면이 있음',
  sloped: '비스듬해서 두께가 고르지 않음',
  hollow: '깊이 파였거나 꺾인 모양',
  open: '닫힌 입체가 아님',
  void: '막힌 빈 데의 안쪽 벽',
  goods: '철물이나 소품이라 뺀 것',
};
const ROWS = 100;
/** 한 번에 DXF를 적는 시간(ms). 그 사이마다 화면을 그린다 */
const SLICE = 12;

/** 줄 하나의 세부에 적는 옆면 구멍과 옆면 홈의 갈래 수(저마다) */
const BORES = 6;
/** 579차: 각재 한 줄의 세부에 적는 가공의 갈래 수 */
const WORKS = 12;
const NONE: ReadonlySet<string> = new Set();
/** 이 탭에서 여는 다시 지은 가구: 크기를 바꾼 것(614차) · 마감을 바꾼 것(615차) · 현장 벽에 맞춘 것(616차) · 구멍을 낸 것(625차) · 조명의 홈을 낸 것(632차) · 위에서 놓을 기구의 구멍을 낸 것(633차). back: 돌아왔을 때 초점이 갈 단추 */
const INNER = {
  size: { name: '크기를 바꾼 가구', title: '크기를 바꾼 가구를 보는 중', back: '[data-size="open"]', about: '부품과 도면, 재단, 셈은 모두 새 크기로 지은 가구의 것입니다. 3D 보기에는 처음 모형이 그대로 있고, 줄을 누르면 거기서 같은 부품을 강조합니다. 「조립 그림」을 펴면 지은 가구를 그 자리에 보입니다.' },
  row: { name: '이어진 장의 폭 나누기', title: '줄의 크기를 바꾼 가구를 보는 중', back: '[data-lineup="open"]', about: '부품과 도면, 재단, 셈은 모두 크기를 바꾼 줄의 것입니다. 이 줄에 들지 않은 가구는 그대로 있습니다. 3D 보기에는 처음 모형이 그대로 있고, 줄을 누르면 거기서 같은 부품을 강조합니다. 「조립 그림」을 펴면 바꾼 줄을 그 자리에 보입니다.' },
  inside: { name: '장 안의 선반 · 서랍 · 칸막이', title: '장 안을 바꾼 가구를 보는 중', back: '[data-inside="open"]', about: '부품과 도면, 재단, 셈은 모두 장 안을 바꾼 가구의 것입니다. 양쪽 판의 구멍과 홈도 옮긴 자리입니다. 3D 보기에는 처음 모형이 그대로 있고, 줄을 누르면 거기서 같은 부품을 강조합니다. 「조립 그림」을 펴면 바꾼 가구를 그 자리에 보입니다.' },
  front: { name: '앞판의 줄과 틈 맞추기', title: '앞판의 줄과 틈을 맞춘 가구를 보는 중', back: '[data-front="open"]', about: '부품과 도면, 재단, 셈은 모두 앞판을 맞춘 가구의 것입니다. 경첩과 손잡이 구멍, 서랍의 통과 레일도 옮긴 자리입니다. 3D 보기에는 처음 모형이 그대로 있고, 줄을 누르면 거기서 같은 부품을 강조합니다. 「조립 그림」을 펴면 맞춘 앞판을 그 자리에 보입니다.' },
  door: { name: '짠 문의 홈과 장부', title: '짠 문에 홈과 장부를 넣은 가구를 보는 중', back: '[data-door="open"]', about: '부품과 도면, 재단, 셈은 모두 홈과 장부를 넣은 가구의 것입니다. 사이에 든 울거미는 장부만큼 길고, 알판은 홈에 드는 만큼 큽니다. 3D 보기에는 처음 모형이 그대로 있고, 줄을 누르면 거기서 같은 부품을 강조합니다. 「조립 설명서」에서는 짜는 차례를 봅니다.' },
  finish: { name: '마감 바꿔 보기', title: '마감을 바꾼 가구를 보는 중', back: '[data-finish="open"]', about: '부품과 도면, 재단, 셈은 모두 이 안의 마감으로 바꾼 가구의 것입니다. 배치의 값과 재료의 값을 여기서 넣으면 안을 견줄 때도 씁니다. 줄을 누르면 3D 보기에서 같은 부품을 강조합니다.' },
  hole: { name: '콘센트와 전선 구멍', title: '구멍을 낸 가구를 보는 중', back: '[data-hole="open"]', about: '부품과 도면, 재단, 셈은 모두 구멍을 낸 가구의 것입니다. 3D 보기에는 처음 모형이 그대로 있고, 줄을 누르면 거기서 같은 부품을 강조합니다. 낸 구멍은 「조립 그림」을 펴면 보입니다.' },
  drop: { name: '위에서 놓는 인덕션과 개수대', title: '기구의 구멍을 낸 가구를 보는 중', back: '[data-drop="open"]', about: '부품과 도면, 재단, 셈은 모두 기구의 구멍을 내고 가로대를 파낸 가구의 것입니다. 3D 보기에는 처음 모형이 그대로 있고, 줄을 누르면 거기서 같은 부품을 강조합니다. 낸 구멍은 「조립 그림」을 펴면 보입니다.' },
  light: { name: '가구 속의 조명', title: '조명의 홈과 전선 구멍을 낸 가구를 보는 중', back: '[data-light="open"]', about: '부품과 도면, 재단, 셈은 모두 조명의 홈과 전선 구멍을 낸 가구의 것입니다. 3D 보기에는 처음 모형이 그대로 있고, 줄을 누르면 거기서 같은 부품을 강조합니다. 낸 홈은 「조립 그림」을 펴면 보입니다.' },
  top: { name: '상판을 나누고 잇기', title: '상판을 나눈 가구를 보는 중', back: '[data-top="open"]', about: '부품과 도면, 재단, 셈은 모두 상판을 토막으로 나눈 가구의 것입니다. 처음의 상판은 없고 토막만 들어 있습니다. 3D 보기에는 처음 모형이 그대로 있고, 나눈 토막은 「조립 그림」을 펴면 보입니다.' },
  run: { name: '우리 장으로 벽 채우기', title: '보관한 장으로 지은 부엌을 보는 중', back: '[data-run="open"]', about: '부품과 도면, 재단, 셈은 모두 지은 부엌의 것입니다. 3D 보기에는 지은 부엌이 보이고, 돌아오면 처음 모형이 다시 보입니다. 제안서는 「마감 바꿔 보기」에 있습니다. 모형 파일(SKP)로 저장하지는 않습니다.' },
  fit: { name: '현장 벽에 맞추기', title: '현장 벽에 맞춘 가구를 보는 중', back: '[data-fit="open"]', about: '부품과 도면, 재단, 셈은 모두 필러와 걸레받이를 더하고 구멍을 뚫은 가구의 것입니다. 3D 보기에는 처음 모형이 그대로 있고, 줄을 누르면 거기서 같은 부품을 강조합니다. 더한 판은 「조립 그림」을 펴면 보입니다.' },
} as const;
type Inner = keyof typeof INNER;
/** 597차: 뺀 것의 종 수와 개수 */
const NOTHING = [0, 0] as const;
/** 줄의 세부. edging: 엣지로 고른 재질, cut(575차): 테이프의 두께를 뺀 재단 크기(두께를 넣지 않았으면 null) */
export function plateDetails(r: PlateRow, u: UnitsDisplay, edging = NONE, cut: PlateCut | null = null): Mixed[] {
  const { per, name: unit } = plainUnit(u);
  const n = (mm: number): string => fmtNum(mm / per, 1 + Math.ceil(Math.log10(per)));
  /** 재단 크기: 테이프의 두께가 0.45 같을 수 있어 CSV처럼 한 자리 더 */
  const fine = (mm: number): string => fmtNum(mm / per, 2 + Math.ceil(Math.log10(per)));
  const list = (l: readonly string[]): Mixed => joinMixed(l.map((x) => [nameText(x)]), ', ');
  // 577차: 옆면 구멍과 홈의 재단한 판에서의 자리와 깊이(테이프를 붙이지 않는 부품은 마감과 같아 적지 않는다)
  const sides = cut && !('why' in cut) ? cut.sides : null;
  const by = <X,>(own: readonly SideCut<X>[] | undefined): Sawn<X> | undefined => (sides ? { cut: own ?? [], n: fine } : undefined);
  // 579차: 각재는 네 면과 두 끝의 것을 모두 같은 꼴로. 앞뒤의 것도 어느 면의 어디인지 적으므로 개수와 깊이만 적은 것은 뺀다
  const works = r.bar ? barTexts(r.works ?? [], n, unit) : [];
  const bores = r.bar ? [] : boreTexts(r, r.bores ?? [], n, unit, ', ', by(sides?.bores));
  const slots = r.bar ? [] : slotTexts(r, r.slots ?? [], n, unit, ', ', by(sides?.slots));
  // 588차: 넓은 면의 것은 곧게 판 것(지름과 폭까지)과 원뿔 · V홈 등을 저마다 여섯 갈래까지. 크기를 적지 못한 것만 개수와 깊이로
  const cutMills = cut && !('why' in cut) ? cut.mills : undefined;
  const mills = r.bar ? [] : millTexts(r.mills ?? [], n, unit, cutMills && { cut: cutMills, n: fine });
  const carves = r.bar ? [] : carveTexts(r.carves ?? [], n, unit, by(sides?.carves));
  const more = Math.max(0, mills.length - BORES) + Math.max(0, carves.length - BORES);
  const rest = untold(r);
  const tie = tieNote(r);
  // 변을 적지 못한 옆면 재질(홈의 벽만 칠한 것 등)은 이름만
  const told = new Set(r.rims?.map((x) => x.mat));
  const edges = r.edges.filter((s) => !told.has(s));
  return [
    ...(cut ? [[`마감 ${r.size.map(n).join(' × ')} ${unit}`], 'why' in cut ? lostNote(r, cut.why) : [`재단 ${[...cut.size, r.size[2]].map(fine).join(' × ')} ${unit}`]] : [[`${r.size.map(n).join(' × ')} ${unit}`]]),
    ...(r.mats.length ? [mix`재질 ${list(r.mats)}`] : []),
    ...rimTexts(r, edging, n, unit),
    ...(edges.length ? [mix`옆면 재질 ${list(edges)}`] : []),
    // 모두 기본 태그(파일에는 늘 Layer0)면 적지 않는다
    ...(r.tags.some((t) => t !== 'Layer0') ? [mix`태그 ${list(r.tags)}`] : []),
    ...works.slice(0, WORKS),
    ...(works.length > WORKS ? [[`가공 ${fmtCount(works.length - WORKS)}갈래 더`]] : []),
    ...(rest.holes > 0 && !r.bar ? [[`구멍 ${fmtCount(rest.holes)}개`]] : []),
    ...(rest.depths.length && !r.bar ? [[`홈 깊이 ${rest.depths.map(n).join(', ')} ${unit}`]] : []),
    ...mills.slice(0, BORES),
    ...carves.slice(0, BORES),
    ...(more ? [[`넓은 면 가공 ${fmtCount(more)}갈래 더`]] : []),
    ...bores.slice(0, BORES),
    ...(bores.length > BORES ? [[`옆면 구멍 ${fmtCount(bores.length - BORES)}갈래 더`]] : []),
    ...slots.slice(0, BORES),
    ...(slots.length > BORES ? [[`옆면 홈 ${fmtCount(slots.length - BORES)}갈래 더`]] : []),
    ...(r.cross ? [[CROSS]] : []),
    ...(tie ? [[tie]] : []),
    ...(r.twin === undefined ? [] : [[`${twinNo(r)}번과 거울 모양`]]),
    ...(r.side ? [[sideNote(r)]] : []),
    ...(r.slope ? [[slopeNote(r)]] : []),
    ...(r.tilt ? [[tiltNote(r)]] : []),
    ...(r.cavity ? [[CAVITY]] : []),
  ];
}

/** 판 부품 CSV(partscsv.ts와 같은 꼴 — BOM·CRLF·수식 막기·독일어는 `;`). 번호는 DXF의 글과 같다. 564차: 옆면 구멍 칸과 옆면 홈 칸(566차), 넓은 면 가공 칸(573차, 588차부터 곧게 판 구멍과 홈의 지름 · 폭도)은 그런 부품이 있을 때만 끝에 더한다.
 * 574차: 옆면 재질의 변도 그렇다. 엣지로 고른 재질(edging)이 있으면 부품 하나의 길이와 개수를 곱한 길이의 칸, 끝에 재질마다의 합. 안쪽 구멍의 둘레는 길이에 넣지 않으므로 그 줄의 변 칸에 따로 적는다.
 * 575차: 테이프의 두께를 넣었으면 길이와 폭은 「마감 길이」·「마감 폭」이고 그 옆에 「재단 길이」·「재단 폭」. 셈하지 못한 부품은 비워 두고 비고에 까닭을 적는다. 합의 줄에는 테이프의 두께 */
export function platesCsv(l: Pick<PlateList, 'rows'>, u: UnitsDisplay, lang: string, edging = NONE, cuts: Pick<EdgeView, 'cutting' | 'cut' | 'tape'> | null = null): string {
  const comma = usesDecimalComma(lang);
  const { per, name: unit } = plainUnit(u);
  const digits = Math.ceil(2 + Math.log10(per));
  const len = (mm: number): string => num(mm / per, digits, comma);
  const list = (x: readonly string[]): string => text(x.map((s) => (isAppName(s) ? uiText(s) : s)).join(' / '));
  const flat = l.rows.filter((r) => !r.bar);
  const bored = flat.some((r) => r.bores);
  const slotted = flat.some((r) => r.slots);
  const carved = flat.some((r) => r.carves || r.mills);
  // 579차: 각재는 네 면과 두 끝의 가공을 한 칸에(화면의 글과 같은 말)
  const bars = l.rows.some((r) => r.works);
  const rimmed = l.rows.some((r) => rimsShown(r, edging).length);
  /** 엣지로 고른 것의 길이 */
  const taped = (r: PlateRow, all: boolean): number => (r.rims ?? []).reduce((v, x) => v + (edging.has(x.mat) ? (all ? x.all : x.len) : 0), 0);
  /** 엣지로 고른 재질마다의 길이의 합과, 그 합에 넣지 않은 안쪽 구멍 둘레의 합 */
  const sums = new Map<string, { all: number; inner: number }>();
  for (const r of l.rows)
    for (const { mat, all, inner = 0 } of r.rims ?? []) {
      const had = sums.get(mat);
      if (edging.has(mat)) sums.set(mat, { all: (had?.all ?? 0) + all, inner: (had?.inner ?? 0) + inner * r.count });
    }
  const cutting = !!cuts?.cutting;
  // 577차: 두께를 넣었으면 구멍과 홈은 마감 크기에서 잰 것과 재단한 판에서 잰 것의 두 칸
  const head = [...(bored ? (cutting ? ['옆면 구멍(마감)', '옆면 구멍(재단)'] : ['옆면 구멍']) : []), ...(slotted ? (cutting ? ['옆면 홈(마감)', '옆면 홈(재단)'] : ['옆면 홈']) : []), ...(carved ? (cutting ? ['넓은 면 가공(마감)', '넓은 면 가공(재단)'] : ['넓은 면 가공']) : []), ...(rimmed ? ['옆면 재질의 변'] : []), ...(bars ? ['각재 가공'] : [])];
  return table(
    ['번호', '이름', '개수', ...(cutting ? ['마감 길이', '마감 폭', '재단 길이', '재단 폭'] : ['길이', '폭']), '두께', '단위', '재질', '옆면 재질', '태그', '관통 구멍', '홈 깊이', '비고', ...head, ...(sums.size ? ['엣지 길이(1개)', '엣지 길이(모두)'] : [])],
    [...l.rows.map((r, i) => {
      const cut = cuts?.cut(i) ?? null;
      const sawn = cut && !('why' in cut) ? { ...(cut.sides ?? r), size: cut.size } : null;
      const plate: Pick<PlateRow, 'bores' | 'slots' | 'carves' | 'mills'> = r.bar ? {} : r;
      const faces = (mills: readonly PlateMill[] = [], carves: readonly SideCut<PlateCarve>[] = []): (PlateMill | SideCut<PlateCarve>)[] => [...mills, ...carves];
      const milled = (x: PlateMill | PlateCarve): x is PlateMill => x.kind === 'hole' || x.kind === 'pocket';
      /** 마감 칸과(두께를 넣었으면) 재단 칸 */
      const sides = <X extends object>(own: readonly X[] = [], now: readonly SideCut<X>[] = [], say: (at: Pick<PlateRow, 'size'>, l: readonly X[]) => Mixed[]): string[] => {
        const one = (l: Mixed[]): string => text(l.map(mixText).join(' · '));
        if (!cutting) return [one(say(r, own))];
        const count = (kind: 'gone' | 'edge'): number => now.filter((x) => x === kind).length;
        return [one(say(r, own)), sawn ? one([
          ...say({ size: [...sawn.size, r.size[2]] }, now.flatMap((x) => (typeof x === 'object' ? [x] : []))),
          ...(count('gone') ? [[`테이프에만 있어 재단한 판에는 없는 것 ${fmtCount(count('gone'))}개`]] : []),
          ...(count('edge') ? [[`재단한 판의 끝에 걸려 자리를 적지 않은 것 ${fmtCount(count('edge'))}개`]] : []),
        ]) : ''];
      };
      return [
      String(noOf(l.rows, i)),
      list(r.names),
      String(r.count),
      len(r.size[0]),
      len(r.size[1]),
      // 579차: 각재는 마감과 재단이 같다
      ...(cut ? ('why' in cut ? ['', ''] : cut.size.map(len)) : cutting ? [len(r.size[0]), len(r.size[1])] : []),
      len(r.size[2]),
      text(unit),
      list(r.mats),
      list(r.edges),
      list(r.tags),
      r.bar ? '' : String(r.holes),
      r.bar ? '' : text(r.depths.map(len).join(' / ')),
      text(rowNotes(r, cut && 'why' in cut ? cut.why : null).join(' · ')),
      ...(bored ? sides(plate.bores, sawn?.bores, (at, x) => boreTexts(at, x, len, unit, ' / ')) : []),
      ...(slotted ? sides(plate.slots, sawn?.slots, (at, x) => slotTexts(at, x, len, unit, ' / ')) : []),
      ...(carved ? sides<PlateMill | PlateCarve>(faces(plate.mills, plate.carves) as (PlateMill | PlateCarve)[], cut && !('why' in cut) && !r.bar ? faces(cut.mills ?? r.mills, sawn?.carves) : [], (_, x) => [...millTexts(x.filter(milled), len, unit), ...carveTexts(x.flatMap((y) => (milled(y) ? [] : [y])), len, unit)]) : []),
      ...(rimmed ? [text(rimTexts(r, edging, len, unit).map(mixText).join(' · '))] : []),
      ...(bars ? [text(barTexts(r.works ?? [], len, unit, ' / ').map(mixText).join(' · '))] : []),
      ...(sums.size ? [len(taped(r, false)), len(taped(r, true))] : []),
      ];
    }), ...[...sums].map(([mat, { all, inner }]) => ['', text(uiText('엣지 길이의 합')), '', '', '', ...(cutting ? ['', ''] : []), cuts?.tape(mat) ? len(cuts.tape(mat)) : '', text(unit), '', list([mat]), '', '', '', text(uiText('부품이 아님')), ...head.map((x) => (inner && x === '옆면 재질의 변' ? text(mixText([...rimSaid({ len: 0, spans: [], inner }, len), ` ${unit}`])) : '')), '', len(all)])],
    comma,
  );
}

export class PlatesView {
  private maker: MeshMaker | null = null;
  private failed: Mixed | null = null;
  private file: MeshFile | null = null;
  private list: PlateList | null = null;
  /** 597차: 찾은 목록과, 거기서 철물의 조각을 뺀 것(뺄 것이 없으면 null). next: 번호를 정하면 쓸 것 */
  private found: PlateList | null = null;
  private cut: Cut | null = null;
  private next: Cut | null | undefined;
  private wanted = '';
  private picks: GoodsPicks = {};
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
  /** 부품마다의 윤곽(파일 단위) */
  private shapes: readonly (readonly PlateLoop[])[] = [];
  private saving = false;
  private readonly edges: EdgeView;
  private readonly nest: NestView;
  private readonly joins: JoinsView;
  private nesting = false;
  private readonly labels: LabelView;
  private labeling = false;
  /** 588차: 부품마다의 가공 도면 */
  private readonly draws: DrawView;
  private drawing = false;
  private readonly versus: VersusView;
  private readonly recut: RecutView;
  /** 579차: 각재를 원재에서 자르기와, 3D 보기의 면 이름 */
  private readonly bars: BarView;
  private barring = false;
  /** 586차: 가공마다의 합계 */
  private readonly works: WorksView;
  private summing = false;
  /** 589차: 조립 그림(누를 때 받는다) */
  private apart: ApartView | null = null;
  private aparting = false;
  /** 590차: 치수 도면(누를 때 받는다) */
  private sizes: SizeView | null = null;
  private sizing = false;
  /** 603차: 조립 설명서(누를 때 받는다) */
  private steps: StepView | null = null;
  private stepping = false;
  /** 591차: 작업 묶음(누를 때 받는다) */
  private pack: PackView | null = null;
  private packing = false;
  /** 592차: 가구 나누기(위의 셋과 함께 받는다) */
  private furn: FurnView | null = null;
  private keep: Keep | null = null;
  private furning = false;
  /** 596차: 철물 목록(누를 때 받는다) */
  private goods: GoodsView | null = null;
  private counting = false;
  /** 598차: 재료비 셈(누를 때 받는다) */
  private cost: CostView | null = null;
  private costing = false;
  /** 605차: 견적서(누를 때 받는다) */
  private quote: QuoteView | null = null;
  private loads: LoadView | null = null;
  /** 608차: 설치도(누를 때 받는다) */
  private installs: InstallView | null = null;
  private putting = false;
  /** 609차: 여러 현장 함께 재단(누를 때 받는다) */
  private pool: PoolView | null = null;
  private pooling = false;
  /** 611차: 무늬를 이을 묶음(칸을 펴거나, 묶어 둔 파일에서 앉힐 때 받는다)과 놓인 판마다의 자세(지금 목록의 자리로) */
  private match: MatchView | null = null;
  private lays: { of: Cut | null; at: Map<string, PlateLay> } | null = null;
  private quoting = false;
  /** 610차: 가진 재료와 발주(누를 때 받는다). listed: 모은 현장이라 거기서도 센다 */
  private stock: StockView | null = null;
  private stocking = false;
  private stockAsked = false;
  /** 620차: 공정 시간과 납기 */
  private lead: LeadView | null = null;
  private leading = false;
  /** 622차: 칠하기 */
  private paints: PaintView | null = null;
  private painting = false;
  /** 623차: 문의 경첩과 쇼바 */
  private hinges: HingeView | null = null;
  private holes: HoleView | null = null;
  private lights: LightView | null = null;
  private drops: DropView | null = null;
  private lineup: RowView | null = null;
  private facing: FrontView | null = null;
  private doors: DoorView | null = null;
  private inside: InsideView | null = null;
  private tops: TopView | null = null;
  private rails: RailView | null = null;
  private niches: NicheView | null = null;
  private hangs: HangView | null = null;
  /** 626차: 가구마다 확인과, 펴 놓았나 */
  private survey: SurveyView | null = null;
  private surveying = false;
  private hinging = false;
  private listed = false;
  private loading = false;
  /** 599차: 재단 의뢰표(누를 때 받는다) */
  private orders: OrderView | null = null;
  private ordering = false;
  /** 601차: 작업장(누를 때 받는다) */
  private shop: ShopView | null = null;
  private remake: RemakeView | null = null;
  private shopping = false;
  /** 613차: 철물 구멍의 틀(누를 때나, 기억한 틀이 있으면 목록과 함께 받는다)과, 가공 합계의 자리 */
  private sets: SetsView | null = null;
  private setting = false;
  private sumsAt: HTMLElement | null = null;
  /** 614차: 치수를 바꾼 가구(누를 때 받는다)와, 이 탭에서 보고 있는 지은 가구. shone: 지은 가구의 줄에서 고른 것(처음 모형의 같은 부품) */
  private resizer: ResizeView | null = null;
  private resizing = false;
  private inner: { view: PlatesView; title: Mixed; kind: Inner } | null = null;
  /** 628차: 차례로 고친 가구들(마지막이 inner), 함께 할 고침(기억한 것을 읽기 전이면 null), 지금 짓는 것과 하지 못해 멈춘 것, 짓는 일의 차례 */
  private chain: { kind: Deed; view: PlatesView; title: Mixed }[] = [];
  private deeds_: Set<Deed> | null = null;
  private linking: Deed | null = null;
  private stuck: Deed | null = null;
  private links = 0;
  /** 고친 가구를 여는 중인 일 */
  private opening: Promise<boolean> | null = null;
  /** 615차: 마감 바꿔 보기(누를 때 받는다) */
  private finish: FinishView | null = null;
  private finishing = false;
  /** 616차: 현장 벽에 맞추기 */
  private fit: FitView | null = null;
  private fitting = false;
  private holing = false;
  private lighting = false;
  private dropping = false;
  private lining = false;
  private fronting = false;
  private dooring = false;
  private insiding = false;
  private topping = false;
  private railing = false;
  private seating = false;
  private hanging = false;
  /** 617차: 우리 장으로 벽 채우기와, 지은 부엌의 3D에서 방금 누른 부품 */
  private runs: RunView | null = null;
  private filling = false;
  private tapped: number[] | null = null;
  private shone: Pick<PlateRow, 'nodes' | 'bits'> | null = null;
  /** 604차: 만들기 전 점검(누를 때 받는다) */
  private checks: CheckView | null = null;
  private checking = false;
  /** 594차: 묶음들에 준 목록과, 부품 번호를 정하는 중인가 */
  private published: PlateList | null = null;
  private naming = false;
  /** 595차: 고른 부품에 따라 바뀌는 묶음만 다시 그린다(다른 묶음에서 치던 칸은 그대로) */
  private redraw: () => void = () => {};
  /** 「이 파일에서 고친 것」의 자리 */
  private keptAt: HTMLElement | null = null;
  /** 593차: 가구를 나누고 기억한 것을 되살리는 중 */
  private soon: Promise<unknown> | null = null;

  constructor(
    private readonly host: PlatesHost,
    private readonly d: SkpDoc,
    /** 614차: 이미 지어 읽은 목록. 파일을 다시 읽지 않는다 */
    private readonly ready: MeshFile | null = null,
  ) {
    const host_ = host;
    // 619차: 누르는 중에는 탭을 다시 그리지 않는다. 누르던 단추가 새것으로 바뀌어 누름이 사라진다
    this.host = host = Object.create(host, { show: { value: (open?: boolean): void => { if (open || !held(this, () => host_.show())) host_.show(open); } } }) as PlatesHost;
    this.edges = new EdgeView(d, host.tapes);
    this.recut = new RecutView(() => host.show(), () => this.toNest(), () => this.toLabels(), () => this.redraw(), d.units);
    /** 594차: 번호를 적은 파일을 저장하면 그 번호를 기억한다 */
    const out = (): void => this.out();
    const own = Object.create(host, {
      out: { value: out },
      track: { value: (f: 'dxf' | 'csv') => { host.track(f); out(); } },
      less: { value: () => (this.file?.goods ? { out: this.cut?.out ?? [], picks: this.picks } : null) },
      older: { value: async (v: PlateVersus) => (await this.getFurn(() => {}))?.older(v) },
      adopt: { value: (v: PlateVersus) => this.adopt(v) },
    }) as PlatesHost & { out(): void; older(v: PlateVersus): Promise<void>; adopt(v: PlateVersus): void; less(): { out: number[]; picks: GoodsPicks } | null };
    const [owners, wait] = [(): FurnView | null => this.furn, (): Promise<unknown> | null => this.soon];
    const kept = (): Promise<unknown> | null => (anyKept() && !this.furn?.blank ? this.soon : null);
    this.nest = new NestView({ show: () => host.show(), track: (f) => own.track(f), owners, wait: kept, match: () => this.match, wantMatch: () => void this.getMatch(() => host.show()).then((x) => x && host.show()), turned: () => void Promise.resolve(this.soon).then(() => this.furn?.remember(() => ({ turns: this.nest.keptTurns() }))) }, d, this.edges, this.recut);
    this.bars = new BarView(Object.create(own, { owners: { value: owners }, wait: { value: kept } }) as typeof own & { owners: typeof owners; wait: typeof kept }, d, this.recut);
    this.works = new WorksView({ track: (f) => own.track(f), light: (x) => this.goWork(x), sets: (count) => this.sets?.sums(count) ?? null }, d, this.edges, this.recut);
    this.joins = new JoinsView(own, d, () => this.edges.chosen, (l) => this.edges.seen(l));
    this.labels = new LabelView(d, (row) => this.nest.grainOf(row), this.edges, this.recut, owners, wait, out, () => {
      const [board, bar] = [this.nest.fromOf(), this.bars.fromOf()];
      return (row, nth) => board(row, nth) || bar(row, nth);
    }, () => this.nest.matchOf(), () => this.furn?.tagger() ?? null, async () => (await this.getFurn(() => host.show()))?.ready());
    this.draws = new DrawView(d, this.edges, this.recut, out, null, (row) => this.sets?.told(row) ?? [], (row) => this.rips(row));
    this.versus = new VersusView(own, d, this.edges, this.recut);
  }

  /** 617차: 현장 벽에 맞춘 필러의 눕혀 켤 변(그 줄의 도면에서)과 각 */
  private rips(row: number): Rip[] {
    const at = this.cut ? this.cut.from[row] : row;
    return (this.ready?.fitted?.bevels ?? []).flatMap((x): Rip[] => (x.row === at ? [[x.side, x.deg]] : []));
  }

  /** 찾는다. again: 범위는 그대로 */
  async start(again = false): Promise<void> {
    const { d, host } = this;
    this.halt();
    this.shop?.end();
    if (this.lit()) host.select(null);
    this.at = -1;
    this.file = this.list = this.failed = this.found = this.cut = null;
    this.next = undefined;
    this.edges.set(null);
    this.nest.set(null);
    this.joins.set(null);
    this.labels.set(null);
    this.draws.set(null);
    this.versus.set(null);
    this.bars.set(null);
    this.works.set(null);
    this.apart?.set(null);
    this.sizes?.set(null);
    this.steps?.set(null);
    this.pack?.set(null);
    this.furn?.set(null);
    this.goods?.set(null);
    this.cost?.set(null);
    this.quote?.set(null);
    this.lead?.set();
    this.loads?.set(null);
    this.installs?.set(null);
    this.orders?.set(null);
    this.shop?.set(null);
    this.remake?.set(null);
    this.checks?.set(null);
    this.sets?.set(null);
    this.leave();
    this.rest();
    this.resizer?.set(null);
    this.finish?.set(null);
    this.paints?.set(null);
    this.hinges?.set(null);
    this.holes?.set(null);
    this.lights?.set(null);
    this.drops?.set(null);
    this.lineup?.set(null);
    this.facing?.set(null);
    this.doors?.set(null);
    this.inside?.set(null);
    this.tops?.set(null);
    this.rails?.set(null);
    this.niches?.set(null);
    this.hangs?.set(null);
    this.survey?.set(null);
    this.fit?.set(null);
    this.runs?.set(null);
    this.match?.set(null);
    this.lays = null;
    this.recut.numbers(null);
    this.soon = null;
    this.published = null;
    this.naming = false;
    this.said = [];
    this.shown = ROWS;
    this.rowOf.clear();
    const { ready } = this;
    if (!ready && (!again || !this.scope)) {
      const sel = this.picked ? d.selection : null;
      this.scope = this.picked && !sel ? null : exportScope(d, { sel, pictures: false, edges: false });
    }
    if (ready) this.failed = null;
    else if (!this.scope) this.failed = ['고른 것이 없습니다. 3D 보기나 구성 탭에서 고른 뒤 다시 누르세요.'];
    else if (scopeEmpty(d, this.scope)) this.failed = [this.picked ? '고른 것에 저장할 수 있는 보이는 면이 없습니다.' : '화면에 저장할 수 있는 면이 없습니다.'];
    if (this.failed || (!this.scope && !ready)) return host.show(true);
    const maker = (this.maker = ready ? null : new MeshMaker());
    host.show(true);
    let file: MeshFile | null = ready;
    if (maker) try {
      file = await maker.make(
        new File([d.source!], d.name),
        { format: 'dxf' },
        (f) => {
          const bar = this.body?.querySelector('progress');
          if (bar && this.maker === maker) bar.value = f;
        },
        { ...this.scope!, plates: { label: uiText('{0}개 · 두께 {1}'), loose: uiText('모형에 바로 놓인 형상'), bar: uiText('{0}개 · 단면 {1}'), guess: this.guess } },
      );
    } catch (e) {
      if (this.maker !== maker) return;
      this.failed = e instanceof MeshRefused ? e.failure.text : errorParts(e);
    }
    if (this.maker !== maker) return;
    this.halt();
    if (file) {
      if (typeof file.plates === 'object') {
        const found = (this.found = file.plates);
        this.file = file;
        this.wanted = '';
        this.trim(null);
        this.take(this.next ?? null);
        this.furn?.set(this.list, this.prints, this.picked, this.cut);
        // 594차: 앞에 뽑은 번호를 이어 갈 파일이면 번호를 정한 다음에 보인다. 그 전에 저장하거나 인쇄하면 처음 번호가 나간다
        if (anyKept() && found.rows.length) {
          this.naming = true;
          await this.wake();
          if (this.found !== found) return;
          this.naming = false;
        }
        if (this.next !== undefined) this.take(this.next);
        if (this.published !== this.list) this.publish();
      } else this.failed = ['모형이 커서 구성 나무가 없어 부품을 나눌 수 없습니다.'];
    }
    if (this.nesting || this.labeling) void this.wake();
    const open = !!this.body?.isConnected && host.doc()?.panelTab === 'plates';
    host.show();
    // 다른 탭이나 닫은 패널에서 기다렸으면 끝난 것을 알린다
    if (!open) host.notify(this.failed ? 'error' : 'info', ['판 부품 목록'], this.failed ?? this.summary());
  }

  private get prints(): PartPrints | null {
    return (this.cut ? this.cut.prints : this.file?.prints) ?? null;
  }
  /** 597차: 고른 것대로 철물의 조각을 뺀 목록. 지금 것과 같으면 null. 쓰는 것은 번호를 정한 다음이다(number) */
  private trim(kept: Pick<Kept, 'goods' | 'aside'> | null): Trimmed | null {
    const { found, file, d } = this;
    if (!found || !file?.goods) return null;
    const { goods, aside } = kept ?? {};
    this.picks = { ...(goods ? { goods } : {}), ...aside };
    const why = asideOf(file.goods, this.picks);
    if (why.join('') === this.wanted) return null;
    this.wanted = why.join('');
    const cut = (this.next = cutList(found, spotsOf(file.goods, why), { shapes: file.shapes, prints: file.prints, goods: file.goods, tree: d.tree }));
    return { list: cut?.list ?? found, prints: (cut ? cut.prints : file.prints) ?? null, cut };
  }
  /** 597차: 그 목록을 쓴다. 줄의 차례가 달라지므로 강조하던 줄은 푼다 */
  private take(cut: Cut | null): void {
    if (this.published && this.lit()) this.host.select(null);
    [this.next, this.cut, this.at] = [undefined, cut, -1];
    this.list = cut?.list ?? this.found;
    this.shapes = cut?.shapes ?? this.file?.shapes ?? [];
    this.rowOf.clear();
    this.lines().forEach((l, i) => {
      // 568차: 빈 데의 벽은 그 판의 일부라, 그 그룹을 고르면 판의 줄을 표시한다
      if ('why' in l && l.why === 'void') return;
      const { nodes, bits = [] } = l;
      for (const n of nodes) this.rowOf.set(n, i);
      for (const { node } of bits) this.rowOf.set(node, (this.rowOf.get(node) ?? i) === i ? i : -1);
    });
  }
  /** 597차: 철물 목록에서 고른 것이 바뀌었다: 이 파일에 기억하고, 뺄 것이 달라졌으면 번호까지 다시 정해 모든 묶음에 준다 */
  private async repick(part: Pick<Kept, 'goods' | 'aside'>): Promise<void> {
    const { found } = this;
    const furn = await this.getFurn(() => void this.repick(part));
    if (!furn || !found) return;
    await furn.remember(() => part);
    if (this.found !== found || !furn.retrim({ marks: [], ...furn.kept, ...part })) return;
    await furn.ready();
    if (this.found !== found) return;
    // 가구를 나누지 못했으면 번호를 정하지 않았다
    if (this.next !== undefined) this.number(null);
    this.goods?.apply(part.goods ?? null, part.aside ?? null);
    // 센 다음에 그린다: 줄이 잠깐 없어지면 보던 자리와 고치던 칸을 잃는다
    if (this.counting) await this.goods?.ready();
    if (this.found !== found) return;
    this.host.show();
    this.goods?.refocus();
  }

  /** 묶음들에 목록을 준다. 594차: 번호가 바뀌면 다시 */
  private publish(): void {
    const { list, shapes } = this;
    const again = this.published === list;
    /** 597차: 같은 모형에서 뺄 것만 달라졌다 */
    const recut = !!this.published && !again;
    this.published = list;
    this.edges.set(list, shapes);
    this.nest.set(list, shapes, this.prints);
    this.joins.set(list);
    this.labels.set(list, shapes);
    this.draws.set(list, shapes);
    // 번호만 바뀌었으면 앞 판과 견준 것은 그대로다
    if (recut) this.versus.again(list);
    else if (!again) this.versus.set(list);
    this.bars.set(list, this.prints);
    this.works.set(list);
    this.apart?.set(list);
    if (this.aparting) this.apart?.open();
    this.sizes?.set(list);
    if (this.sizing) this.sizes?.open();
    this.steps?.set(list);
    if (this.stepping) this.steps?.open();
    this.pack?.set(list);
    // 센 것은 번호가 바뀌어도 그대로다
    if (again) this.goods?.regroup();
    else this.goods?.set(list, this.file?.goods, recut);
    this.cost?.set(list);
    this.quote?.set(list);
    this.lead?.set();
    if (this.quoting) this.quote?.open();
    this.loads?.set(list, shapes);
    if (this.loading) this.loads?.open();
    this.installs?.set(list);
    if (this.putting) this.installs?.open();
    this.orders?.set(list, shapes);
    this.remake?.set(list, shapes);
    this.shop?.set(list);
    this.checks?.set(list, shapes);
    if (again) this.sets?.renumber();
    else this.sets?.set(list, shapes);
    if (!this.sets && anySets(safeStorage())) void this.getSets(() => {});
    this.match?.set(list);
    if (this.checking) this.checks?.open();
    this.resizer?.set(list);
    this.finish?.set(list);
    this.paints?.set(list);
    this.hinges?.set(list);
    this.holes?.set(list);
    this.lights?.set(list);
    this.drops?.set(list);
    this.lineup?.set(list);
    this.facing?.set(list);
    this.doors?.set(list);
    this.inside?.set(list);
    this.tops?.set(list);
    this.rails?.set(list);
    this.niches?.set(list);
    this.hangs?.set(list);
    this.survey?.set(list);
    this.fit?.set(list);
    this.runs?.set(list);
    this.restore();
  }
  /** 602차: 자르기 시작한 배치를 되살린다. 번호를 정하는 것과 표시를 읽는 것 가운데 나중에 끝난 쪽에서 된다 */
  private restore(): void {
    if (this.list && this.published === this.list) [this.nest, this.bars].forEach((x) => x.restore());
  }
  /** 594차: 줄마다의 번호를 적는다(null이면 목록의 차례) */
  private number(nos: readonly number[] | null): void {
    if (this.next !== undefined) this.take(this.next);
    const { list } = this;
    if (!list) return;
    const same = this.published === list && list.rows.every((_, i) => noOf(list.rows, i) === (nos?.[i] ?? i + 1));
    list.rows.forEach((r, i) => {
      delete r.no;
      delete r.twinNo;
      if (!nos) return;
      r.no = nos[i]!;
      if (r.twin !== undefined) r.twinNo = nos[r.twin]!;
    });
    if (!same) this.publish();
  }
  /** 594차: 견주는 앞 판의 번호를 이어 쓴다. 견준 것은 그대로 두고 번호만 다시 적는다 */
  private adopt(v: PlateVersus): void {
    void this.getFurn(() => this.adopt(v)).then(async (f) => {
      await f?.adopt(v);
      if (!f || !this.body?.isConnected) return;
      this.host.show();
      this.body.querySelector<HTMLElement>('.ver-off')?.focus({ preventScroll: true });
    });
  }
  /** 594차: 부품 번호를 적은 종이나 파일을 내보냈다 */
  private out(): void {
    const { list } = this;
    void this.getFurn(() => this.out()).then(async (f) => {
      if (f && (await f.ready()) && this.list === list) f.pinParts();
    });
  }

  private halt(): void {
    const m = this.maker;
    this.maker = null;
    m?.release();
  }

  /** 도는 일을 멈추고 놓는다(다른 문서를 열 때) */
  drop(): void {
    this.halt();
    this.rest();
    this.edges.set(null);
    this.nest.set(null);
    this.joins.set(null);
    this.labels.set(null);
    this.draws.set(null);
    this.versus.set(null);
    this.bars.set(null);
    this.works.set(null);
    this.apart?.forget();
    this.sizes?.close();
    this.steps?.close();
    this.sizes?.set(null);
    this.steps?.set(null);
    this.pack?.set(null);
    this.furn?.set(null);
    this.goods?.set(null);
    this.cost?.set(null);
    this.pool?.close();
    this.quote?.close();
    this.loads?.close();
    this.installs?.close();
    this.quote?.set(null);
    this.lead?.set();
    this.loads?.set(null);
    this.installs?.set(null);
    this.orders?.set(null);
    this.shop?.set(null);
    this.remake?.set(null);
    this.checks?.close();
    this.checks?.set(null);
    this.sets?.set(null);
    this.leave(true);
    this.rest();
    this.resizer?.close();
    this.resizer?.set(null);
    this.finish?.close(true);
    this.paints?.close(true);
    this.hinges?.close();
    this.rails?.close();
    this.niches?.close();
    this.hangs?.close();
    this.survey?.close();
    this.fit?.close();
    this.holes?.close();
    this.lights?.close();
    this.drops?.close();
    this.lineup?.close();
    this.facing?.close();
    this.doors?.close();
    this.inside?.close();
    this.tops?.close();
    this.runs?.close();
    this.finish?.set(null);
    this.paints?.set(null);
    this.hinges?.set(null);
    this.holes?.set(null);
    this.lights?.set(null);
    this.drops?.set(null);
    this.lineup?.set(null);
    this.facing?.set(null);
    this.doors?.set(null);
    this.inside?.set(null);
    this.tops?.set(null);
    this.rails?.set(null);
    this.niches?.set(null);
    this.hangs?.set(null);
    this.survey?.set(null);
    this.fit?.set(null);
    this.runs?.set(null);
    this.match?.set(null);
    this.at = -1;
    this.list = this.file = this.found = this.cut = null;
    this.next = undefined;
  }

  /** 이 탭의 줄을 눌러 강조하는 중인가 */
  private lit(): boolean {
    return this.at >= 0 || this.joins.at >= 0 || this.versus.at >= 0 || !!this.works.now() || !!this.furn?.now() || !!this.goods?.now();
  }

  stop(): void {
    const { d, host } = this;
    const lit = this.lit();
    this.apart?.close();
    this.finish?.close();
    this.paints?.close();
    this.hinges?.close();
    this.rails?.close();
    this.niches?.close();
    this.hangs?.close();
    this.survey?.close();
    this.shop?.end();
    this.drop();
    delete d.plates;
    if (d.panelTab === 'plates') d.panelTab = 'info';
    if (lit) host.select(null);
    host.show();
  }

  // ───────────────────────── 614차: 치수를 바꾼 가구 ─────────────────────────

  /** 조각을 받는다(위와 같다) */
  private async getResizer(again: () => void): Promise<ResizeView | null> {
    const { d, host } = this;
    if (this.resizer) return this.resizer;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./resizeview');
    try {
      m = await import('./resizeview');
    } catch (e) {
      host.failed('크기를 바꾼 가구', again, e);
      return null;
    }
    host.loaded('크기를 바꾼 가구');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.resizer) {
      this.resizer = new m.ResizeView({
        show: () => host.show(), goods: () => this.getGoods(() => host.show()), overlay: () => host.overlay(),
        kits: () => this.kits(),
        make: (ask, step) => this.makeSized(ask, step), light: (own) => this.goOwn(own), open: (x) => void this.openSized(x), gather: (l) => this.gatherSized(l),
        kept: () => this.furn?.kept?.size, keep: (size) => void this.furn?.remember(() => ({ size })),
      }, d, furn);
      if (this.published) this.resizer.set(this.list);
    }
    return this.resizer;
  }
  /** 기억한 철물 구멍의 틀로 찾은 묶음들의 자리 */
  private async kits(): Promise<SizeAsk['kits']> {
    return this.sets || anySets(safeStorage()) ? ((await (await this.getSets(() => {}))?.spots()) ?? []) : [];
  }
  private async toggleResize(): Promise<void> {
    if (this.resizing) {
      this.resizing = false;
      this.resizer!.close();
    } else {
      if (!(await this.getResizer(() => void this.toggleResize()))) return;
      // 632차: 가구를 다 나눈 다음에 편다. 전에는 느린 기기에서 나누기 전에 편 칸에 크기를 넣고 누르면 「가구를 짓지 못했습니다」가 되고 넣은 것이 지워졌다
      await this.furn?.ready();
      this.resizing = true;
    }
    this.host.show();
    this.body?.querySelector<HTMLElement>(this.resizing ? '.resize .nest-input' : '.plate-resize')?.focus({ preventScroll: true });
    if (this.resizing) this.body?.querySelector('.resize')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 618차: 「크기를 바꾼 가구」를 펴고 그 가구의 새 폭을 넣어 둔다 */
  private async widen(no: number, mm: number, /** 619차: 폭이 아니라 이 부품의 두께 */ board?: number): Promise<void> {
    if (!this.resizing) await this.toggleResize();
    if (!this.resizing) return;
    await (board === undefined ? this.resizer!.want(no, mm) : this.resizer!.thicken(no, board, mm));
    this.body?.querySelector('.resize')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 부품들(찾은 목록의 차례)을 강조한다 */
  private goOwn(own: readonly number[]): void {
    const nodes = own.flatMap((i) => { const a = this.furn?.aparts[i]; return a && a.node >= 0 ? [a.node] : []; });
    this.shine(nodes.length ? { nodes } : null);
  }
  /** 새 치수로 지어 부품을 찾는다. 찾는 범위와 고른 것은 목록과 같다 */
  private makeSized(ask: SizeAsk, step: (f: number) => void): Promise<MeshFile | { why: Mixed }> {
    return this.makeAs({ size: ask }, step);
  }
  private async makeAs(ask: { size: SizeAsk } | { finish: FinishAsk } | { fit: FitAsk | { row: RowAsk } | { faces: FacesAsk } | { inside: InsideAsk }; past?: PastAsk[] } | { keep: KeepAsk } | { run: RunAsk } | { back: BackAsk; past?: PastAsk[]; finish?: FinishAsk }, step: (f: number) => void): Promise<MeshFile | { why: Mixed }> {
    // 628차: 고친 가구를 또 고칠 때는 처음 파일에서 차례로 다시 한다. 찾는 범위도 처음 화면의 것이다
    const { step: at } = this.host;
    if (at && 'fit' in ask) return at.root.makeAs({ fit: ask.fit, past: [...at.past] }, step);
    // 629차: 차례로 고칠 때는 워커 하나가 읽은 장면을 쥐고 다음 고침까지 한다. 큰 모형은 이어서 할 것이 있을 때만
    const hold = 'fit' in ask || 'size' in ask || ('back' in ask && !ask.finish) ? !isBigScene(this.d) || !!this.linking || this.deeds.size > 0 : false;
    const own = hold ? (this.reader ??= { maker: new MeshMaker(), busy: 0, last: false }) : null;
    if (own) [own.busy, own.last] = [own.busy + 1, false];
    const maker = own?.maker ?? new MeshMaker();
    try {
      const { base } = this.host;
      return await maker.make(new File(this.d.source ? [this.d.source] : [], this.d.name), { format: 'dxf' }, step, { ...(this.scope ?? exportScope(this.d, { sel: null, pictures: false, edges: false })), plates: { label: uiText('{0}개 · 두께 {1}'), loose: uiText('모형에 바로 놓인 형상'), bar: uiText('{0}개 · 단면 {1}'), guess: this.guess, ...(base ? { run: base } : {}), ...ask, ...(own ? { hold: true as const } : {}) } });
    } catch (e) {
      if (!(e instanceof MeshRefused)) console.error(e);
      if (own) own.last = true;
      return { why: e instanceof MeshRefused ? e.failure.text : errorParts(e) };
    } finally {
      if (!own) maker.release();
      else if (!--own.busy && own.last) this.rest();
    }
  }
  /** 629차: 차례로 고치는 동안 쓰는 워커 */
  private reader: { maker: MeshMaker; busy: number; last: boolean } | null = null;
  /** 그 워커를 놓는다. 하던 일이 있으면 그것을 마친 다음에 */
  private rest(): void {
    const { reader } = this;
    if (!reader) return;
    reader.last = true;
    if (reader.busy) return;
    reader.maker.release();
    this.reader = null;
  }
  /** 지은 가구의 목록을 이 탭과 같은 길로 읽는다. 표시와 번호의 기억은 파일과 치수마다 따로다 */
  private async sizedView(x: Built, host: Partial<PlatesHost>): Promise<PlatesView> {
    const info = this.d.scene.meta?.treeInfo as { volume?: Float64Array } | undefined;
    const { to, split, parts, groups, snap, thick, rest, own, irons } = x.ask;
    // 631차: 나머지를 그대로 둔 것이면 고친 부품의 부피만 모른다
    const volume = info?.volume?.slice();
    if (volume && !rest) volume.fill(NaN);
    if (volume && rest) for (const i of [...own, ...irons.flat()]) { const a = this.furn?.aparts[i]; for (const n of a ? [a.node, ...a.path] : []) if (n >= 0) volume[n] = NaN; }
    const made = this.docOf(`${x.name}.skp`, x.file.sized!.scene!, volume ? { treeInfo: { ...info, volume } } : {});
    const view = await this.innerView(made, x.file, JSON.stringify([x.unit.no, x.file.sized!.now.map((v) => v.toFixed(3)), to, split, parts, groups, ...(snap ? [snap] : []), ...(thick ? [{ thick }] : []), ...(rest ? [{ rest }] : [])]), host);
    // 631차: 온 파일이면 가구마다의 번호와 앞을 처음 모형에서 잇는다(furnview.ts Past)
    if (rest) return view;
    // 앞으로 볼 쪽은 처음 모형에서 고른 것 그대로
    const furn = await view.getFurn(() => undefined);
    if (furn && this.furn && (await furn.ready())) {
      const side = this.furn.sideOf(x.unit);
      if (furn.sideOf(furn.whole) !== side) furn.face(furn.whole, side);
    }
    return view;
  }
  /** 다시 지은 문서의 목록. key: 이 파일의 어느 것인가(기억을 가른다) */
  private async innerView(made: SkpDoc, file: MeshFile, key: string, host: Partial<PlatesHost>): Promise<PlatesView> {
    const none = (): null => null;
    const off = (): void => undefined;
    let print: Promise<ArrayBuffer | null> | null = null;
    const view: PlatesView = new PlatesView({
      viewer: none, overlay: none, doc: () => made, select: off, show: off, notify: off, track: off, refresh: off, fly: off, camera: none, theme: off, measuring: () => false, sized: true,
      print: () => (print ??= Promise.resolve(this.host.print?.() ?? null).then(async (p) => (p ? (await import('../sha256')).sha256(new Uint8Array([...new Uint8Array(p), ...new TextEncoder().encode(key)])).slice().buffer as ArrayBuffer : null)).catch(() => null)),
      loaded: (name) => this.host.loaded(name), failed: (name, again, e) => this.host.failed(name, again, e), ...host,
    }, made, file);
    made.plates = view;
    await view.start();
    return view;
  }
  /** 다시 지은 장면의 문서. 태그와 숨긴 것은 이 문서와 같다 */
  private docOf(name: string, { meshes, lines, meta }: MadeScene, more: Record<string, unknown> = {}): SkpDoc {
    const { d } = this;
    const scene = { ...d.scene, meshes, lines, meta: { ...d.scene.meta, ...meta, ...more } } as SkpDoc['scene'];
    const made = createDoc(name, d.size, { scene, ms: 0 } as Parameters<typeof createDoc>[2]);
    return Object.assign(made, { hiddenTags: new Set(d.hiddenTags), hiddenFolders: new Set(d.hiddenFolders), hiddenTagNodes: new Set(d.hiddenTagNodes), panelTab: 'plates' as const });
  }

  // ───────────────────────── 616차: 현장 벽에 맞추기 ─────────────────────────

  /** 조각을 받는다(위와 같다) */
  private async getFit(again: () => void): Promise<FitView | null> {
    if (this.fit) return this.fit;
    const made = await this.makeFit(again);
    if (made && !this.fit) {
      this.fit = made;
      this.fit.set(this.list);
    }
    return made && this.fit;
  }
  /** 626차: 「가구마다 확인」은 화면에 편 것과 따로 하나를 더 쓴다 */
  private async makeFit(again: () => void): Promise<FitView | null> {
    const { d, host } = this;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./fitview');
    try {
      m = await import('./fitview');
    } catch (e) {
      host.failed('현장 벽에 맞추기', again, e);
      return null;
    }
    host.loaded('현장 벽에 맞추기');
    if (host.doc() !== d || d.plates !== this) return null;
    return new m.FitView({
        show: () => host.show(), installs: () => this.getInstalls(() => host.show()), goods: () => this.getGoods(() => host.show()), make: (fit, step) => this.makeAs({ fit }, step), light: (own) => this.goOwn(own), track: (f) => host.track(f), out: () => this.out(), fresh: () => this.fresh(),
        ...this.deedHost('fit', (name) => joinMixed([[F(name)], ['필러와 구멍을 더한 것']])),
    }, d, furn, host.step?.root.furn ?? furn, host.step?.root.furn?.units.length && !furn.units.length ? (host.step.root.furn.kept?.size?.no ?? null) : null);
  }
  private async toggleFit(): Promise<void> {
    if (this.fitting) {
      this.fitting = false;
      this.fit!.close();
    } else {
      const fit = await this.getFit(() => void this.toggleFit());
      if (!fit) return;
      this.fitting = true;
      fit.open();
    }
    this.host.show();
    this.body?.querySelector<HTMLElement>('.plate-fit')?.focus({ preventScroll: true });
    if (this.fitting) this.body?.querySelector('.fit')?.scrollIntoView?.({ block: 'nearest' });
  }

  // ───────────────────────── 628차: 고친 가구를 한 번 더 고치기 ─────────────────────────
  // 크기 → 벽에 맞추기 → 구멍 → 위에서 놓는 기구 → 조명 → 상판 나누기를 늘 이 차례로 한다: 벽까지의 틈은 새 크기에서 재고, 구멍은 벽에 맞춰 옮겨진 끝에서 재고, 이음은 낸 구멍을 피한다. 그래서 어느 것을 먼저 눌러도 답이 같다.
  // 넣은 것은 모두 처음 모형의 기억에 있다. 앞의 것을 고쳐 다시 지으면 뒤의 것도 그 가구에서 다시 셈하고, 하지 못하면 그 앞까지만 보이며 까닭을 말한다

  /** 함께 할 고침. 적어 둔 벽이나 구멍이 없으면 할 것이 없다 */
  private get deeds(): Set<Deed> {
    const kept = this.furn?.kept;
    this.deeds_ ??= new Set(kept?.deeds ?? []);
    return new Set([...this.deeds_].filter((k) => (k === 'size' ? !!kept?.size : k === 'row' ? !!kept?.row : k === 'front' ? !!kept?.front : k === 'door' ? !!kept?.doors : k === 'inside' ? !!kept?.inside && changesInside(kept.inside) : k === 'fit' ? !!kept?.fit?.on?.length : k === 'hole' ? !!kept?.holes?.length : k === 'light' ? !!kept?.light?.lamps.length : k === 'drop' ? !!kept?.drop?.seats.length : true)));
  }
  private turnDeed(k: Deed, on: boolean): void {
    const now = this.deeds;
    if (now.has(k) === on && this.deeds_?.has(k) === on) return;
    if (on) now.add(k); else now.delete(k);
    this.deeds_ = now;
    void this.furn?.remember(() => ({ deeds: now.size ? DEEDS.filter((x) => now.has(x)) : undefined }));
  }
  /** 고치는 절마다 같은 것: 지은 가구를 열고, 모으고, 함께 할 것이 더 있으면 차례로 짓는다 */
  private deedHost(kind: Deed, title: (name: string) => Mixed): { open(file: MeshFile, name: string, key: string, ask: FitAsk | { row: RowAsk } | { faces: FacesAsk } | { inside: InsideAsk }): void; gather(file: MeshFile, name: string, key: string, ask: FitAsk | { row: RowAsk } | { faces: FacesAsk } | { inside: InsideAsk }): Promise<Mixed | null>; chain(gather: boolean): boolean; note(): Mixed } {
    const root = this.host.step?.root ?? this;
    const view = (file: MeshFile, name: string, key: string, ask: FitAsk | { row: RowAsk } | { faces: FacesAsk } | { inside: InsideAsk }, inner: Partial<PlatesHost>): Promise<PlatesView> => this.innerView(this.docOf(`${name}.skp`, file.made!), file, key, {
      ...inner, step: { root, kind, past: [...(this.host.step?.past ?? []), ask], before: { furn: this.furn!, pieces: 'inside' in ask ? (file.insided?.fresh ?? []) : 'row' in ask || 'faces' in ask ? [] : [...(ask.splits ?? []).flatMap((x) => x.pieces.map(() => x.i)), ...ask.adds.map(() => -1)], ...('row' in ask || 'faces' in ask || 'inside' in ask ? { sized: true as const } : {}) }, from: this },
    });
    /** 이 앞에 해야 하는데 아직 하지 않은 것, 뒤에 이어서 할 것 */
    const rest = (after: boolean): Deed[] => DEEDS.filter((k) => root.deeds.has(k) && (after ? rank(k) > rank(kind) : rank(k) < rank(kind) && !root.chain.some((x) => x.kind === k)));
    return {
      open: (file, name, key, ask) => {
        const at = root.chain.findIndex((x) => x.view === this) + 1;
        root.opening = root.openInner((inner) => view(file, name, key, ask, inner), title(name), kind, at).then((ok) => {
          if (!ok) { if (!root.linking) root.rest(); return false; }
          root.turnDeed(kind, true);
          if (!root.linking) void root.link(at + 1);
          return true;
        });
      },
      gather: (file, name, key, ask) => this.gatherViews([{ view: () => view(file, name, key, ask, {}), name, sets: 1 }]).finally(() => { if (!root.chain.length && !root.linking) root.rest(); }),
      chain: (gather) => {
        if (!rest(false).length && !(gather && rest(true).length)) return false;
        root.turnDeed(kind, true);
        void root.link(0, null, gather);
        return true;
      },
      note: () => (rest(false).length ? mix`${F(uiText('이것을 먼저 한 다음 여기의 것을 다시 셈합니다. 지금 보이는 자리는 그 전의 것입니다'))}: ${F(rest(false).map((k) => uiText(INNER[k].name)).join(', '))}` : []),
    };
  }
  /** 켜 둔 고침을 차례로 짓는다. from: 지은 것 가운데 앞의 몇을 그대로 둘지, until: 이것의 앞까지만 짓고 그 절을 편다, gather: 다 지은 다음 「여러 현장 함께 재단」에 더한다 */
  private async link(from: number, until: Deed | null = null, gather = false): Promise<void> {
    if (from < this.chain.length || (!from && this.inner)) this.stepBack(from);
    const turn = ++this.links;
    [this.linking, this.stuck] = [null, null];
    try {
      await this.linked(turn, until, gather);
    } finally {
      // 629차: 다 지었으면 쥔 장면을 놓는다. 작은 모형은 하나 더 고칠 때 또 읽지 않게 고친 가구를 보는 동안 둔다
      if (turn === this.links && (!this.chain.length || isBigScene(this.d))) this.rest();
    }
  }
  private async linked(turn: number, until: Deed | null, gather: boolean): Promise<void> {
    // 방금 고친 것을 기억에 적은 다음에 본다
    if (!(await this.furn?.ready()) || turn !== this.links) return;
    for (const k of DEEDS) {
      if (until && rank(k) >= rank(until)) break;
      if (!this.deeds.has(k) || this.chain.some((x) => x.kind === k) || (this.chain.length && rank(k) < rank(this.chain.at(-1)!.kind))) continue;
      [this.linking, this.stuck, this.opening] = [k, null, null];
      this.host.show();
      const view = this.last;
      const tool = await view.openTool(k);
      if (turn !== this.links) return;
      const ok = !!tool && (await tool.redo()) && !!(await this.opening);
      if (turn !== this.links) return;
      if (ok) continue;
      [this.linking, this.stuck] = [null, k];
      this.host.show();
      return this.toTool(k);
    }
    this.linking = null;
    if (until) { await this.last.openTool(until); if (turn !== this.links) return; this.host.show(); return this.toTool(until); }
    this.host.show();
    if (!gather || !this.chain.length) return;
    const { view, title } = this.chain.at(-1)!;
    const why = await view.gatherViews([{ view: () => Promise.resolve(view), name: mixText(title), sets: 1 }], true);
    if (turn !== this.links) return;
    if (why) this.host.notify('error', ['여러 현장 함께 재단'], why);
    else this.body?.querySelector('.pool')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 마지막으로 지은 가구의 화면. 없으면 처음 모형 */
  private get last(): PlatesView {
    return this.chain.at(-1)?.view ?? this;
  }
  /** 그 고침의 절을 편다 */
  private async openTool(k: Deed): Promise<{ redo(): Promise<boolean> } | null> {
    const show = (): void => this.host.show();
    if (k === 'size') { const tool = await this.getResizer(show); if (tool) this.resizing = true; return tool; }
    const tool = k === 'row' ? await this.getLineup(show) : k === 'front' ? await this.getFacing(show) : k === 'door' ? await this.getDoors(show) : k === 'inside' ? await this.getInside(show) : k === 'fit' ? await this.getFit(show) : k === 'hole' ? await this.getHoles(show) : k === 'light' ? await this.getLights(show) : k === 'drop' ? await this.getDrops(show) : await this.getTops(show);
    if (!tool) return null;
    if (k === 'row') this.lining = true; else if (k === 'front') this.fronting = true; else if (k === 'door') this.dooring = true; else if (k === 'inside') this.insiding = true; else if (k === 'fit') this.fitting = true; else if (k === 'hole') this.holing = true; else if (k === 'light') this.lighting = true; else if (k === 'drop') this.dropping = true; else this.topping = true;
    tool.open();
    return tool;
  }
  private toTool(k: Deed): void {
    const el = this.body?.querySelector<HTMLElement>(`.plate-${k === 'size' ? 'resize' : k === 'row' ? 'lineup' : k}`);
    el?.focus({ preventScroll: true });
    this.body?.querySelector(k === 'size' ? '.resize' : k === 'row' ? '.lineup' : k === 'front' ? '.facing' : k === 'door' ? '.doors-made' : k === 'inside' ? '.inside' : k === 'fit' ? '.fit' : k === 'hole' ? '.holes' : k === 'light' ? '.lights' : k === 'drop' ? '.drops' : '.tops')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 지은 것 가운데 앞의 n까지로 돌아간다 */
  private stepBack(n: number): void {
    const to = this.chain[n - 1];
    this.leave(false, n);
    if (to) this.inner = { view: to.view, title: to.title, kind: to.kind };
    this.host.select(null);
  }
  /** 고치거나 더할 고침의 절로: 그 앞까지 지은 가구에서 편다 */
  private editDeed(k: Deed): void {
    void this.link(this.chain.filter((x) => rank(x.kind) < rank(k)).length, k);
  }
  /** 하나만 되돌린다: 나머지는 그대로 다시 한다 */
  private undoDeed(k: Deed): void {
    this.turnDeed(k, false);
    if (this.stuck === k) this.stuck = null;
    if (!this.inner) return this.host.show();
    void this.link(this.chain.filter((x) => rank(x.kind) < rank(k)).length).then(() => this.body?.querySelector<HTMLElement>('.deeds button')?.focus({ preventScroll: true }));
  }
  /** 함께 고친 것의 목록: 저마다 고치고 빼고, 아직 하지 않은 것을 더한다 */
  private deedList(): HTMLElement | null {
    const { deeds, linking, stuck, chain } = this;
    if (!deeds.size && !chain.length) return null;
    const btn = (label: string, k: Deed, run: () => void): HTMLButtonElement => { const b = h('button', { class: 'mini-btn', type: 'button', 'data-deed': `${label} ${k}`, disabled: !!linking, 'aria-label': mixText(mix`${F(uiText(INNER[k].name))}: ${F(uiText(label))}`), 'data-i18n-keep': 'aria-label' }, label); b.addEventListener('click', run); return b; };
    const state = (k: Deed): string => (linking === k ? '하는 중…' : stuck === k ? '하지 못함' : chain.some((x) => x.kind === k) ? '완료' : '아직 하지 않음');
    const lost = chain.some((x) => x.kind === 'fit') ? (this.fit?.lost() ?? []) : [];
    const all = h('button', { class: 'mini-btn', type: 'button', 'data-deed': 'all' }, '차례로 고친 가구로 보기');
    all.addEventListener('click', () => void this.link(0));
    return h('div', { class: 'deeds' },
      h('h4', { class: 'nest-head' }, '함께 고치는 것'),
      h('ol', {}, ...DEEDS.map((k) => { const on = deeds.has(k) || chain.some((x) => x.kind === k); return h('li', {}, h('span', { class: 'deed-name' }, INNER[k].name), h('small', stuck === k ? { class: 'fit-no' } : {}, on || linking === k ? state(k) : ''), ...(on ? [btn('고치기', k, () => this.editDeed(k)), btn('빼기', k, () => this.undoDeed(k))] : [btn('더하기', k, () => this.editDeed(k))])); })),
      h('p', { class: 'cmp-status', role: 'status' }, linking ? '차례로 짓는 중…' : ''),
      ...(stuck ? [h('p', { class: 'nest-error', role: 'alert' }, '하지 못한 것이 있어 그 앞까지만 지었습니다. 까닭은 펴 둔 그 절에 있습니다. 고친 다음 그 절의 단추를 누르면 나머지까지 이어서 합니다.')] : []),
      ...lost.map((m) => h('p', { class: 'nest-error', 'data-i18n-skip': '' }, ...mixNodes(m))),
      this.inner || linking ? null : h('div', { class: 'file-acts' }, all));
  }

  // ───────────────────────── 634차: 이어진 장의 폭 나누기 ─────────────────────────

  /** 조각을 받는다(위와 같다) */
  private async getLineup(again: () => void): Promise<RowView | null> {
    const { d, host } = this;
    if (this.lineup) return this.lineup;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./rowview');
    try {
      m = await import('./rowview');
    } catch (e) {
      host.failed('이어진 장의 폭 나누기', again, e);
      return null;
    }
    host.loaded('이어진 장의 폭 나누기');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.lineup) {
      this.lineup = new m.RowView({
        goods: () => this.getGoods(() => host.show()), installs: () => this.getInstalls(() => host.show()), kits: () => this.kits(), make: (fit, step) => this.makeAs({ fit }, step), light: (own) => this.goOwn(own), track: (f) => host.track(f),
        ...this.deedHost('row', (name) => [F(name)]),
      }, d, furn, host.step?.root.furn ?? furn);
      this.lineup.set(this.list);
    }
    return this.lineup;
  }
  private async toggleLineup(): Promise<void> {
    if (this.lining) {
      this.lining = false;
      this.lineup!.close();
    } else {
      const view = await this.getLineup(() => void this.toggleLineup());
      if (!view || !(await this.furn!.ready())) return;
      this.lining = true;
      view.open();
    }
    this.host.show();
    this.body?.querySelector<HTMLElement>('.plate-lineup')?.focus({ preventScroll: true });
    if (this.lining) this.body?.querySelector('.lineup')?.scrollIntoView?.({ block: 'nearest' });
  }

  // ───────────────────────── 636차: 앞판의 줄과 틈 맞추기 ─────────────────────────

  /** 조각을 받는다(위와 같다) */
  private async getFacing(again: () => void): Promise<FrontView | null> {
    const { d, host } = this;
    if (this.facing) return this.facing;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./frontview');
    try {
      m = await import('./frontview');
    } catch (e) {
      host.failed('앞판의 줄과 틈 맞추기', again, e);
      return null;
    }
    host.loaded('앞판의 줄과 틈 맞추기');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.facing) {
      this.facing = new m.FrontView({ goods: () => this.getGoods(() => host.show()), make: (fit, step) => this.makeAs({ fit }, step), light: (own) => this.goOwn(own), ...this.deedHost('front', (name) => [F(name)]) }, d, furn, host.step?.root.furn ?? furn);
      this.facing.set(this.list);
    }
    return this.facing;
  }
  private async toggleFacing(): Promise<void> {
    if (this.fronting) {
      this.fronting = false;
      this.facing!.close();
    } else {
      const view = await this.getFacing(() => void this.toggleFacing());
      if (!view || !(await this.furn!.ready())) return;
      this.fronting = true;
      view.open();
    }
    this.host.show();
    this.body?.querySelector<HTMLElement>('.plate-front')?.focus({ preventScroll: true });
    if (this.fronting) this.body?.querySelector('.facing')?.scrollIntoView?.({ block: 'nearest' });
  }

  // ───────────────────────── 637차: 짠 문의 홈과 장부 ─────────────────────────

  /** 조각을 받는다(위와 같다) */
  private async getDoors(again: () => void): Promise<DoorView | null> {
    const { d, host } = this;
    if (this.doors) return this.doors;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./doorview');
    try {
      m = await import('./doorview');
    } catch (e) {
      host.failed('짠 문의 홈과 장부', again, e);
      return null;
    }
    host.loaded('짠 문의 홈과 장부');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.doors) {
      this.doors = new m.DoorView({ goods: () => this.getGoods(() => host.show()), make: (fit, step) => this.makeAs({ fit }, step), light: (own) => this.goOwn(own), ...this.deedHost('door', (name) => [F(name)]) }, d, furn, host.step?.root.furn ?? furn);
      this.doors.set(this.list);
    }
    return this.doors;
  }
  private async toggleDoors(): Promise<void> {
    if (this.dooring) {
      this.dooring = false;
      this.doors!.close();
    } else {
      const view = await this.getDoors(() => void this.toggleDoors());
      if (!view || !(await this.furn!.ready())) return;
      this.dooring = true;
      view.open();
    }
    this.host.show();
    this.body?.querySelector<HTMLElement>('.plate-door')?.focus({ preventScroll: true });
    if (this.dooring) this.body?.querySelector('.doors-made')?.scrollIntoView?.({ block: 'nearest' });
  }

  // ───────────────────────── 638차: 장 안의 선반 · 서랍 · 칸막이 ─────────────────────────

  /** 조각을 받는다(위와 같다) */
  private async getInside(again: () => void): Promise<InsideView | null> {
    const { d, host } = this;
    if (this.inside) return this.inside;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./insideview');
    try {
      m = await import('./insideview');
    } catch (e) {
      host.failed('장 안의 선반 · 서랍 · 칸막이', again, e);
      return null;
    }
    host.loaded('장 안의 선반 · 서랍 · 칸막이');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.inside) {
      this.inside = new m.InsideView({ goods: () => this.getGoods(() => host.show()), make: (fit, step) => this.makeAs({ fit }, step), light: (own) => this.goOwn(own), ...this.deedHost('inside', (name) => [F(name)]) }, d, furn, host.step?.root.furn ?? furn);
      this.inside.set(this.list);
    }
    return this.inside;
  }
  private async toggleInside(): Promise<void> {
    if (this.insiding) {
      this.insiding = false;
      this.inside!.close();
    } else {
      const view = await this.getInside(() => void this.toggleInside());
      if (!view || !(await this.furn!.ready())) return;
      this.insiding = true;
      view.open();
    }
    this.host.show();
    this.body?.querySelector<HTMLElement>('.plate-inside')?.focus({ preventScroll: true });
    if (this.insiding) this.body?.querySelector('.inside')?.scrollIntoView?.({ block: 'nearest' });
  }

  // ───────────────────────── 625차: 콘센트와 전선 구멍 ─────────────────────────

  /** 조각을 받는다(위와 같다) */
  private async getHoles(again: () => void): Promise<HoleView | null> {
    const { d, host } = this;
    if (this.holes) return this.holes;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./holeview');
    try {
      m = await import('./holeview');
    } catch (e) {
      host.failed('콘센트와 전선 구멍', again, e);
      return null;
    }
    host.loaded('콘센트와 전선 구멍');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.holes) {
      this.holes = new m.HoleView({
        goods: () => this.getGoods(() => host.show()), make: (fit, step) => this.makeAs({ fit }, step), light: (own) => this.goOwn(own),
        ...this.deedHost('hole', (name) => [F(name)]),
      }, d, furn, host.step?.root.furn ?? furn);
      this.holes.set(this.list);
    }
    return this.holes;
  }
  private async toggleHoles(): Promise<void> {
    if (this.holing) {
      this.holing = false;
      this.holes!.close();
    } else {
      const view = await this.getHoles(() => void this.toggleHoles());
      if (!view) return;
      this.holing = true;
      view.open();
    }
    this.host.show();
    this.body?.querySelector<HTMLElement>('.plate-hole')?.focus({ preventScroll: true });
    if (this.holing) this.body?.querySelector('.holes')?.scrollIntoView?.({ block: 'nearest' });
  }

  // ───────────────────────── 632차: 가구 속의 조명 ─────────────────────────

  /** 조각을 받는다(위와 같다) */
  private async getLights(again: () => void): Promise<LightView | null> {
    const { d, host } = this;
    if (this.lights) return this.lights;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./lightview');
    try {
      m = await import('./lightview');
    } catch (e) {
      host.failed('가구 속의 조명', again, e);
      return null;
    }
    host.loaded('가구 속의 조명');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.lights) {
      this.lights = new m.LightView({
        goods: () => this.getGoods(() => host.show()), overlay: () => host.overlay(), make: (fit, step) => this.makeAs({ fit }, step), light: (own) => this.goOwn(own), reveal: () => host.reveal?.(), track: (f) => host.track(f),
        bought: () => { this.cost?.regroup(); this.quote?.regroup(); this.redraw(); }, fresh: () => { this.steps?.rewire(); this.survey?.poke(); },
        ...this.deedHost('light', (name) => [F(name)]),
      }, d, furn, host.step?.root.furn ?? furn);
      this.lights.set(this.list);
    }
    return this.lights;
  }
  private async toggleLights(): Promise<void> {
    if (this.lighting) {
      this.lighting = false;
      this.lights!.close();
    } else {
      const view = await this.getLights(() => void this.toggleLights());
      if (!view || !(await this.furn!.ready())) return;
      this.lighting = true;
      view.open();
    }
    this.host.show();
    this.body?.querySelector<HTMLElement>('.plate-light')?.focus({ preventScroll: true });
    if (this.lighting) this.body?.querySelector('.lights')?.scrollIntoView?.({ block: 'nearest' });
  }

  /** 633차: 그 고침의 답을 셈한 화면. 홈과 구멍을 낸 가구에서 다시 셈하면 제가 낸 것에 걸리므로, 내기 앞의 가구의 것이다 */
  private ownerOf(k: Deed): PlatesView {
    for (let v: PlatesView = this; v.host.step; v = v.host.step.from) if (v.host.step.kind === k) return v.host.step.from;
    return this;
  }
  /** 조립 설명서에 적을 조명과 전선. 단 조명이 없으면 조각도 받지 않는다 */
  private async threads(): Promise<Threads | null> {
    const furn = this.host.step?.root.furn ?? this.furn;
    if (!furn?.kept?.light?.lamps.length) return null;
    const owner = this.ownerOf('light');
    const view = await owner.getLights(() => this.host.show());
    if (!view) return null;
    await view.ready();
    return view.threads(owner !== this);
  }

  // ───────────────────────── 633차: 위에서 놓는 인덕션과 개수대 ─────────────────────────

  /** 조각을 받는다(위와 같다) */
  private async getDrops(again: () => void): Promise<DropView | null> {
    const { d, host } = this;
    if (this.drops) return this.drops;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./dropview');
    try {
      m = await import('./dropview');
    } catch (e) {
      host.failed('위에서 놓는 인덕션과 개수대', again, e);
      return null;
    }
    host.loaded('위에서 놓는 인덕션과 개수대');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.drops) {
      this.drops = new m.DropView({
        goods: () => this.getGoods(() => host.show()), overlay: () => host.overlay(), picked: () => this.pickedParts(), make: (fit, step) => this.makeAs({ fit }, step), light: (own) => this.goOwn(own), reveal: () => host.reveal?.(), track: (f) => host.track(f),
        bought: () => { this.cost?.regroup(); this.quote?.regroup(); this.redraw(); }, fresh: () => this.survey?.poke(),
        ...this.deedHost('drop', (name) => [F(name)]),
      }, d, furn, host.step?.root.furn ?? furn);
      this.drops.set(this.list);
    }
    return this.drops;
  }
  private async toggleDrops(): Promise<void> {
    if (this.dropping) {
      this.dropping = false;
      this.drops!.close();
    } else {
      const view = await this.getDrops(() => void this.toggleDrops());
      if (!view || !(await this.furn!.ready())) return;
      this.dropping = true;
      view.open();
    }
    this.host.show();
    this.body?.querySelector<HTMLElement>('.plate-drop')?.focus({ preventScroll: true });
    if (this.dropping) this.body?.querySelector('.drops')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 설치도에 넣을 표. 놓을 기구가 없으면 조각도 받지 않는다 */
  private async dropBrief(cls: string): Promise<HTMLElement | null> {
    const furn = this.host.step?.root.furn ?? this.furn;
    return furn?.kept?.drop?.seats.length ? ((await (await this.ownerOf('drop').getDrops(() => this.host.show()))?.brief(cls)) ?? null) : null;
  }

  // ───────────────────────── 627차: 상판을 나누고 잇기 ─────────────────────────

  /** 조각을 받는다(위와 같다) */
  private async getTops(again: () => void): Promise<TopView | null> {
    const { d, host } = this;
    if (this.tops) return this.tops;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./topview');
    try {
      m = await import('./topview');
    } catch (e) {
      host.failed('상판을 나누고 잇기', again, e);
      return null;
    }
    host.loaded('상판을 나누고 잇기');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.tops) {
      this.tops = new m.TopView({
        goods: () => this.getGoods(() => host.show()), overlay: () => host.overlay(), make: (fit, step) => this.makeAs({ fit }, step), light: (own) => this.goOwn(own), track: (f) => host.track(f),
        ...this.deedHost('top', (name) => [F(name)]),
      }, d, furn, host.step?.root.furn ?? furn);
      this.tops.set(this.list);
    }
    return this.tops;
  }
  private async toggleTops(): Promise<void> {
    if (this.topping) {
      this.topping = false;
      this.tops!.close();
    } else {
      const view = await this.getTops(() => void this.toggleTops());
      if (!view) return;
      this.topping = true;
      view.open();
    }
    this.host.show();
    this.body?.querySelector<HTMLElement>('.plate-top')?.focus({ preventScroll: true });
    if (this.topping) this.body?.querySelector('.tops')?.scrollIntoView?.({ block: 'nearest' });
  }

  // ───────────────────────── 617차: 우리 장으로 벽 채우기 ─────────────────────────

  /** 조각을 받는다(위와 같다) */
  private async getRuns(again: () => void): Promise<RunView | null> {
    const { d, host } = this;
    if (this.runs) return this.runs;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./runview');
    try {
      m = await import('./runview');
    } catch (e) {
      host.failed('우리 장으로 벽 채우기', again, e);
      return null;
    }
    host.loaded('우리 장으로 벽 채우기');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.runs) {
      this.runs = new m.RunView({
        goods: () => this.getGoods(() => host.show()), kits: () => this.kits(), keep: (keep, step) => this.makeAs({ keep }, step), make: (run, step) => this.makeAs({ run }, step),
        open: (file, name, key, ask) => void this.openRun(file, name, key, ask), gather: (file, name, key, ask) => this.gatherViews([{ view: () => this.runInner(file, name, key, ask, {}, false), name, sets: 1 }]),
      }, d, furn);
      this.runs.set(this.list);
    }
    return this.runs;
  }
  private async toggleRuns(): Promise<void> {
    if (this.filling) {
      this.filling = false;
      this.runs!.close();
    } else {
      const runs = await this.getRuns(() => void this.toggleRuns());
      if (!runs) return;
      this.filling = true;
      void runs.open();
    }
    this.host.show();
    this.body?.querySelector<HTMLElement>('.plate-run')?.focus({ preventScroll: true });
    if (this.filling) this.body?.querySelector('.run')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 지은 부엌의 목록. 처음 문서의 단위만 이어받는다: 태그와 숨긴 것, 재질은 부엌의 것이다 */
  private async runInner(file: MeshFile, name: string, key: string, base: RunAsk, host: Partial<PlatesHost>, live = true): Promise<PlatesView> {
    const { d } = this;
    const { meshes, lines, meta } = file.made!;
    const scene = { ...d.scene, meshes, lines, textures: [], points: [], meta: { units: d.scene.meta?.units, lengthUnit: d.scene.meta?.lengthUnit, ...meta } } as unknown as SkpDoc['scene'];
    const made = Object.assign(createDoc(`${name}.skp`, 0, { scene, ms: 0 } as Parameters<typeof createDoc>[2]), { panelTab: 'plates' as const });
    const view = await this.innerView(made, file, key, { ...host, ...(live ? { base } : {}) });
    // 장마다 벽에서 방을 본다
    const furn = await view.getFurn(() => undefined);
    // 618차: 옆 벽의 장은 그 벽에서 방을 본다. 맨 위의 노드가 놓인 차례다
    const side = (base.walls?.[1]?.u[1] ?? 0) < 0 ? 3 : 1;
    const turned = (own: readonly number[]): 0 | 1 | 3 => { const a = furn?.aparts[own[0]!]; const top = a ? (a.path[0] ?? a.node) : -1; return base.items[top]?.wall ? side : 0; };
    if (furn && (await furn.ready())) for (const u of furn.units.length ? furn.units : [furn.whole]) { const to = turned(u.own); if (furn.sideOf(u) !== to) furn.face(u, to); }
    return view;
  }
  private async openRun(file: MeshFile, name: string, key: string, ask: RunAsk): Promise<void> {
    await this.openInner((inner) => this.runInner(file, name, key, ask, { ...inner, ...(inner.apart ? { apart: { ...inner.apart, fit: true } } : {}) }), joinMixed([[F(name)], [`장 ${fmtCount(ask.items.length)}개`]]), 'run');
    // 처음 모형의 자리에 없으므로 바로 3D에 세운다
    const { inner } = this;
    if (inner?.kind === 'run' && !inner.view.aparting) await inner.view.toggleApart();
    this.body?.querySelector<HTMLElement>('.plate-back')?.focus({ preventScroll: true });
    this.body?.scrollTo?.({ top: 0 });
  }

  // ───────────────────────── 615차: 마감 바꿔 보기 ─────────────────────────

  /** 조각을 받는다(위와 같다) */
  private async getFinish(again: () => void): Promise<FinishView | null> {
    const { d, host } = this;
    if (this.finish) return this.finish;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./finishview');
    try {
      m = await import('./finishview');
    } catch (e) {
      host.failed('마감 바꿔 보기', again, e);
      return null;
    }
    host.loaded('마감 바꿔 보기');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.finish) {
      this.finish = new m.FinishView({
        show: () => host.show(), goods: () => this.getGoods(() => host.show()), quote: () => this.getQuote(() => host.show()), ...(host.base && host.apart ? { ...host.apart } : { viewer: () => host.viewer(), refresh: () => host.refresh(), camera: (box: Box3) => host.camera(box), fly: (to: CameraState) => host.fly(to), theme: () => host.theme(), relight: () => this.relight() }),
        modelled: () => { if (this.aparting) { this.aparting = false; this.apart!.close(); host.show(); } }, make: (ask, step) => this.makeFinish(ask, step), trial: (file, tapes, alive) => this.trial(file, tapes, alive), open: (file, name, tapes, key) => void this.openFinish(file, name, tapes, key), light: (own) => this.goOwn(own), layAt: (row, nth) => this.layAt(row, nth), cross: (row) => this.nest.grainOf(row) === 'cross',
        failed: (name, back, e) => host.failed(name, back, e), loaded: (name) => host.loaded(name), niches: (cls) => this.nicheBrief(cls),
      }, d, furn, this.edges);
      if (this.published) this.finish.set(this.list);
    }
    return this.finish;
  }
  private async toggleFinish(): Promise<void> {
    if (this.finishing) {
      this.finishing = false;
      this.finish!.close();
    } else {
      if (!(await this.getFinish(() => void this.toggleFinish()))) return;
      this.finishing = true;
    }
    this.host.show();
    this.body?.querySelector<HTMLElement>('.plate-finish')?.focus({ preventScroll: true });
    if (this.finishing) this.body?.querySelector('.finish')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 마감을 바꾼 장면에서 부품을 찾는다. 찾는 범위와 고른 것은 목록과 같다 */
  private async makeFinish(finish: FinishAsk, step: (f: number) => void): Promise<MeshFile | { why: Mixed }> {
    const file = await this.makeAs({ finish }, step);
    if (!('why' in file)) this.finished.set(file, finish);
    return file;
  }
  /** 635차: 마감을 바꿔 지은 파일마다 무엇을 바꿨나(SketchUp으로 되돌릴 때 다시 짓는다) */
  private readonly finished = new WeakMap<MeshFile, FinishAsk>();
  /** 목록 하나를 화면에 띄우지 않고 원판부터 견적까지 셈한다(file이 없으면 지금 목록 그대로). 원판의 크기와 톱날, 재료의 값은 기억해 둔 것이고, 부품마다의 돌리기와 이 파일에 적은 값은 이 탭의 것이다. 적어 둔 남은 토막과 이미 자른 원판, 앞 판과 견줘 고른 부품은 넣지 않는다: 두 안을 같은 자로 잰다 */
  private async trial(file: MeshFile | null, tapes: ReadonlyMap<string, number>, alive: () => boolean): Promise<Trial | null> {
    const { d, furn } = this;
    const { scene } = d;
    const { picksAfter } = await import('./finishjob');
    const made = this.docOf(d.name, file?.made ?? { meshes: scene.meshes, lines: scene.lines, meta: {} });
    const { done: _d, turns: _t, parts: _p, finish: _f, ...kept } = furn!.kept ?? { marks: [] };
    void [_d, _t, _p, _f];
    const table = this.file?.goods;
    const after = (l: readonly string[] | undefined): string[] | undefined => (l && table && file?.goods ? picksAfter(table, file.goods, l) : l && [...l]);
    const { goods, aside } = kept;
    const seed: Kept = { ...kept, ...(goods ? { goods: after(goods)! } : {}), ...(aside ? { aside: { ...aside, ...(aside.props ? { props: after(aside.props)! } : {}), ...(aside.open ? { open: after(aside.open)! } : {}), ...(aside.shut ? { shut: after(aside.shut)! } : {}) } } : {}) };
    const none = (): null => null;
    const off = (): void => undefined;
    const view: PlatesView = (made.plates = new PlatesView({ viewer: none, overlay: none, doc: () => made, select: off, show: off, notify: off, track: off, refresh: off, fly: off, camera: none, theme: off, measuring: () => false, sized: true, print: none, seed, tapes, loaded: off, failed: (_, __, e) => console.error(e) }, made, { ...(file ?? this.file!), plates: structuredClone((file?.plates as PlateList | undefined) ?? this.found!) }));
    try {
      await view.start();
      if (!alive() || !(await (await view.getFurn(off))?.ready()) || !alive() || !view.list) return null;
      view.nest.preset((row) => { const [n] = view.list!.rows[row]!.nodes; const was = n === undefined ? -1 : (this.rowOf.get(n) ?? -1); return was >= 0 && was < this.list!.rows.length ? this.nest.turnOf(was) : undefined; });
      const match = kept.match?.length ? await view.getMatch(off) : null;
      await match?.ready();
      if (view.list.rows.some((r) => !r.bar)) await view.nest.begin();
      if (!alive()) return null;
      if (view.list.rows.some((r) => r.bar)) await view.bars.begin();
      if (!alive()) return null;
      const cost = await view.getCost(off);
      await cost?.ready();
      const quote = await view.getQuote(off);
      const sum = await quote?.total();
      const tally = cost?.tally();
      if (!alive() || !tally) return null;
      return { ...tally, left: view.nest.usage()?.left ?? 0, lots: view.nest.lotsNow(), quote: sum ?? null, loose: match ? match.count - match.asks().length : 0 };
    } finally {
      view.drop();
      view.keep?.leave();
    }
  }
  /** 마감을 바꾼 목록을 이 탭에서 본다. 표시와 번호의 기억은 파일과 안마다 따로다 */
  private async openFinish(file: MeshFile, name: string, tapes: ReadonlyMap<string, number>, key: string): Promise<void> {
    this.painted = this.finished.get(file) ?? null;
    await this.openInner((host) => this.innerView(this.docOf(`${name}.skp`, file.made!), file, key, { ...host, tapes }), joinMixed([[F(name)], ['마감을 바꾼 것']]), 'finish');
  }

  // ───────────────────────── 635차: SketchUp으로 되돌리기 ─────────────────────────

  private painted: FinishAsk | null = null;
  /** 지금 보는 고친 가구의 것. 다른 가구를 열면 새로 만든다 */
  private back: { at: PlatesView; view: BackView } | null = null;
  private async toggleBack(): Promise<void> {
    const { inner, d, host } = this;
    if (!inner) return;
    if (this.back?.at === inner.view) { this.shut(); host.show(); this.body?.querySelector<HTMLElement>('.plate-dae')?.focus({ preventScroll: true }); return; }
    let m: typeof import('./backview');
    try {
      m = await import('./backview');
    } catch (e) {
      host.failed('SketchUp으로 되돌리기', () => void this.toggleBack(), e);
      return;
    }
    host.loaded('SketchUp으로 되돌리기');
    if (host.doc() !== d || d.plates !== this || this.inner !== inner) return;
    // 지은 부엌이면 그 부엌이 처음 것이다
    const run = inner.kind === 'run';
    const root = run ? inner.view : this;
    const furn = await root.getFurn(() => void this.toggleBack());
    if (!furn || this.inner !== inner) return;
    const past = [...(inner.view.host.step?.past ?? [])];
    const finish = inner.kind === 'finish' ? this.painted : null;
    this.shut();
    this.back = { at: inner.view, view: new m.BackView({ show: () => host.show(), make: (back, step) => root.makeAs({ back, past, ...(finish ? { finish } : {}) }, step), furn, d: root.d, did: (this.chain.length ? this.chain.map((x) => x.kind) : [inner.kind]).map((k) => INNER[k].name), name: baseName(inner.view.d.name).replace(/\.[^./\\]+$/, '') }) };
    host.show();
    this.body?.querySelector<HTMLElement>('.plate-dae')?.focus({ preventScroll: true });
    this.body?.querySelector('.back-box')?.scrollIntoView?.({ block: 'nearest' });
  }
  private shut(): void {
    this.back?.view.drop();
    this.back = null;
  }
  /** 지은 가구를 이 탭에서 본다 */
  private async openSized(x: Built): Promise<void> {
    const { sized } = x.file;
    const { per, name: unit } = plainUnit(this.d.units);
    const n = (v: number): string => fmtNum(v / per, 1 + Math.ceil(Math.log10(per)));
    // 630차: 이 위에 벽에 맞추기 · 구멍 · 상판 나누기를 이어 한다
    this.opening = this.openInner((host) => this.sizedView(x, { ...host, step: { root: this, kind: 'size', past: [{ size: x.ask }], before: { furn: this.furn!, pieces: [], sized: true }, from: this } }), joinMixed([[F(x.name)], ...([[0, '폭'], [2, '높이'], [1, '깊이']] as const).flatMap(([a, name]): Mixed[] => (Math.abs(sized!.now[a] - sized!.size[a]) > 0.05 ? [mix`${put([name])} ${n(sized!.size[a])} → ${n(sized!.now[a])} ${unit}`] : []))]), 'size', 0).then((ok) => {
      if (!ok) { if (!this.linking) this.rest(); return false; }
      this.turnDeed('size', true);
      if (!this.linking) void this.link(1);
      return true;
    });
    await this.opening;
  }
  /** 다시 지은 것을 이 탭에서 본다 */
  private async openInner(make: (host: Partial<PlatesHost>) => Promise<PlatesView>, title: Mixed, kind: Inner, /** 628차: 차례로 고친 가구 가운데 앞의 몇을 그대로 두고 그 뒤에 잇나 */ after?: number): Promise<boolean> {
    const { d, host } = this;
    let view: PlatesView;
    const { links } = this;
    // 여는 동안의 알림(찾은 부품의 수)은 이 탭에 이미 보이므로 띄우지 않는다
    let quiet = true;
    try {
      view = await make({
        show: (open) => host.show(open), notify: (...l) => { if (!quiet) host.notify(...l); }, track: (f) => host.track(f), modal: (back) => host.modal?.(back),
        select: (sel) => { const { inner } = this; const v = inner?.view; if (!v) return; v.d.selection = sel; if (inner.kind === 'run') v.lit_(v.shown_()?.nodes ?? []); else this.shine(v.shown_()); },
        apart: host.base && host.apart ? host.apart : { ...this.apartHost(), stage: d },
      });
    } catch (e) {
      console.error(e);
      host.notify('error', [INNER[kind].name], ['가구를 열지 못했습니다.']);
      return false;
    }
    if (host.doc() !== d || d.plates !== this || (after !== undefined && links !== this.links)) { view.drop(); return false; }
    quiet = false;
    this.leave(false, after ?? 0, after !== undefined);
    if (after === undefined) this.rest();
    if (this.aparting) { this.aparting = false; this.apart!.close(); }
    this.inner = { view, title, kind };
    if (after !== undefined) this.chain.push({ kind: kind as Deed, view, title });
    host.show(true);
    this.body?.querySelector<HTMLElement>('.plate-back')?.focus({ preventScroll: true });
    this.body?.scrollTo?.({ top: 0 });
    return true;
  }
  /** 지금 줄에서 고른 부품들 */
  private shown_(): Pick<PlateRow, 'nodes' | 'bits'> | null {
    return this.works.now() ?? this.furn?.now() ?? this.goods?.now() ?? (this.joins.at < 0 ? (this.lines()[this.at] ?? null) : this.joins.parts(this.joins.at));
  }
  private leave(gone = false, /** 628차: 차례로 고친 가구 가운데 그대로 둘 앞의 수 */ keep = 0, /** 차례로 짓는 일을 이어 간다 */ on = false): void {
    if (!on) [this.links, this.linking, this.stuck] = [this.links + 1, null, null];
    const { inner } = this;
    // 다른 문서를 여는 것이 아니면 3D 보기에 둔 사본을 뺀다
    if (!gone && inner) { inner.view.leave(); inner.view.finish?.close(); inner.view.apart?.close(); inner.view.aparting = false; }
    const out = this.chain.splice(keep).map((x) => x.view);
    if (inner && !out.includes(inner.view) && !this.chain.some((x) => x.view === inner.view)) out.push(inner.view);
    for (const x of out) x.drop();
    this.inner = null;
    this.shone = null;
    this.shut();
  }
  /** 지은 것들을 「여러 현장 함께 재단」에 더한다 */
  private gatherSized(l: readonly Built[]): Promise<Mixed | null> {
    return this.gatherViews(l.map((x) => ({ view: () => this.sizedView(x, {}), name: x.name, sets: x.sets })));
  }
  private async gatherViews(l: readonly { view(): Promise<PlatesView>; name: string; sets: number }[], /** 628차: 화면에 보이는 것이라 놓지 않는다 */ shown = false): Promise<Mixed | null> {
    const failed: Mixed = ['모으지 못했습니다. 다시 시도하세요.'];
    try {
      const jobs: Job[] = [];
      for (const x of l) {
        const view = await x.view();
        const job = await view.job();
        if (!shown) view.drop();
        if (!job) return failed;
        jobs.push({ ...job, file: x.name, site: x.name, sets: x.sets });
      }
      const pool = await this.getPool(() => {});
      if (!pool) return failed;
      this.pooling = true;
      await pool.gather(jobs);
      this.host.show();
      return null;
    } catch (e) {
      console.error(e);
      return failed;
    }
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
      this.shone = null;
      this.joins.clear();
      this.versus.clear();
      this.works.clear();
      this.furn?.clear();
      this.goods?.clear();
      this.at = this.find(sel);
      this.bars.mark(this.at);
      this.sel = sel;
      this.mark();
      this.apart?.light(selectionIds(d, sel), selectionRanges(d, sel));
      const node = selectedNode(d, sel);
      // 617차: 지은 부엌은 처음 모형과 노드가 다르다. 부엌에서 방금 누른 것만
      this.inner?.view.lit_(this.inner.kind === 'run' ? (this.tapped ?? []) : node === null ? [] : [node], true);
      this.tapped = null;
      return;
    }
    const v = this.host.viewer();
    const { nodes = [], bits } = this.shone ?? this.works.now() ?? this.furn?.now() ?? this.goods?.now() ?? (this.versus.at >= 0 ? this.versus.parts(this.versus.at) : this.joins.at < 0 ? (this.lines()[this.at] ?? {}) : this.joins.parts(this.joins.at));
    if (!v) return;
    const ids = litIds(d, nodes);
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
    // 615차: 지은 가구의 사본에
    if (this.inner?.view.apart?.raised) return this.inner.view.lit_(nodes);
    // 589차: 떨어뜨리는 동안에는 사본에(앞 판의 점선은 제자리의 것이라 그리지 않는다)
    if (this.apart?.raised) return this.apart.light(ids, lit);
    if (nodes.length > 1 || bits) {
      v.highlight(ids.length ? ids : null);
      v.highlightRanges(lit.size ? lit : null);
    }
    // 앞 판을 점선으로 그리는 줄은 점선만(코어의 선 강조는 한 번에 한 색이다)
    if (this.versus.draw(v)) return;
    // 574차: 다른 부품 뒤에 가려도 보이게 부품의 모서리를 비치는 선으로
    const whole = new Set(ids);
    const parts = d.scene.meshes.flatMap((m): [typeof m, IndexRange[]][] => {
      const all = whole.has(m.id) ? [{ start: 0, count: (m.indices?.length ?? m.positions.length / 3) / 3 }] : lit.get(m.id);
      const seen = all && v.isVisible(m.id) ? subtractRanges(all, v.hiddenRanges(m.id)) : [];
      return seen.length ? [[m, seen]] : [];
    });
    const edges = creases(parts);
    if (edges) v.setHighlightSegments(edges.positions, { width: 2, hidden: 0.5, ...(edges.origin ? { origin: edges.origin } : {}) });
  }

  /** 615차: 지은 가구의 사본에서 그 부품들을 강조한다. row: 그것이 든 줄도 표시한다 */
  private lit_(nodes: readonly number[], row = false): void {
    this.apart?.light(litIds(this.d, nodes), litRanges(this.d, nodes));
    if (!row) return;
    this.at = nodes.length ? (this.rowOf.get(nodes[0]!) ?? -1) : -1;
    this.mark();
  }
  private go(k: number): void {
    this.joins.clear();
    this.versus.clear();
    this.works.clear();
    this.furn?.clear();
    this.goods?.clear();
    this.at = k;
    this.bars.mark(k);
    this.light(this.lines()[k]!);
  }
  /** 571차: 붙는 자리의 줄 */
  private goJoin(k: number): void {
    this.at = -1;
    this.bars.clear();
    this.versus.clear();
    this.works.clear();
    this.furn?.clear();
    this.goods?.clear();
    this.joins.show(k);
    this.light(this.joins.parts(k));
  }
  /** 572차: 앞 판과 견준 줄 */
  private goVersus(k: number): void {
    this.at = -1;
    this.bars.clear();
    this.joins.clear();
    this.works.clear();
    this.furn?.clear();
    this.goods?.clear();
    this.versus.show(k);
    this.light(this.versus.parts(k));
  }
  /** 587차: 가공 합계의 줄. 다시 눌렀으면 null */
  private goWork(x: Pick<PlateRow, 'nodes' | 'bits'> | null): void {
    this.at = -1;
    this.bars.clear();
    this.joins.clear();
    this.versus.clear();
    this.furn?.clear();
    this.goods?.clear();
    if (x) this.light(x);
    else this.host.select(null);
  }
  /** 592차: 가구 나누기의 줄, 596차: 철물의 줄(goods). 다시 눌렀으면 null */
  private goFurn(x: Pick<PlateRow, 'nodes' | 'bits'> | null, goods = false): void {
    this.at = -1;
    this.bars.clear();
    this.joins.clear();
    this.versus.clear();
    this.works.clear();
    (goods ? this.furn : this.goods)?.clear();
    if (x) this.light(x);
    else this.host.select(null);
  }
  /** 587차: 강조하는 동안 그 줄이 없어졌거나 든 부품이 달라졌으면 푼다(테이프의 두께, 고른 부품) */
  private settle(): void {
    if (!this.works.stale()) return;
    this.works.clear();
    this.host.select(null);
  }
  /** 614차: 지은 가구의 줄에서 고른 부품을 처음 모형에서 강조한다(노드가 같다) */
  private shine(x: Pick<PlateRow, 'nodes' | 'bits'> | null): void {
    this.at = -1;
    this.shone = x && { nodes: x.nodes };
    if (x?.nodes.length) this.light(this.shone!);
    else this.host.select(null);
  }
  private light({ nodes, bits }: Pick<PlateRow, 'nodes' | 'bits'>): void {
    // 604차: 다른 줄을 누르면 점검의 두 부품만 보이던 것을 끝낸다
    this.checks?.release();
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
    this.apart?.mark(this.at);
  }

  // ───────────────────────── 589차: 조립 그림 ─────────────────────────

  /** 떨어뜨려 놓은 동안인가(문서의 글 · 치수를 가린다) */
  get raised(): boolean {
    return !!this.apart?.raised || !!this.checks?.hiding || (!!this.host.base && !!this.finish?.standing) || !!this.inner?.view.raised;
  }
  /** 590차: 보이기가 바뀌면 알아야 하는가(떨어뜨려 놓았거나 치수 도면을 펴 놓았다) */
  get watching(): boolean {
    return this.raised || this.sizing || !!this.shop?.hiding || !!this.finish?.standing || !!this.paints?.standing;
  }
  /** 떨어뜨린 사본을 고른 것을 문서의 것으로. 사본이 아니면 그대로 */
  home(p: Pick3d | null): Pick3d | null {
    const { inner, d } = this;
    if (!inner) return (p && (this.apart?.home(p) ?? this.finish?.home(p) ?? this.paints?.home(p))) ?? p;
    // 615차: 지은 가구의 사본이면 처음 모형의 같은 부품으로(노드가 같다)
    const { view } = inner;
    const q = p && (view.apart?.home(p) ?? (view.host.base ? view.finish?.home(p) : null));
    if (!q) return p;
    const node = pickDeepest(view.d, q);
    if (inner.kind === 'run') {
      this.tapped = node === null || node < 0 ? [] : [node];
      view.lit_(this.tapped, true);
      return null;
    }
    const [item, l] = node === null || node < 0 || !d.tree ? [] : [...nodeRanges(d.tree, d.scene, node)].filter(([i]) => i < d.scene.meshes.length)[0] ?? [];
    return item === undefined ? p : { ...q, id: d.scene.meshes[item]!.id, index: l![0]!.start, raw: l![0]!.start };
  }
  /** 문서의 보이기를 맞출 때 */
  cover(hidden: Map<number, IndexRange[]>): void {
    // 601차: 작업장에서 표시한 것을 숨긴다(떨어뜨린 사본에서도)
    this.shop?.cover(hidden);
    this.checks?.cover(hidden);
    this.finish?.cover(hidden);
    this.paints?.cover(hidden);
    this.apart?.cover(hidden);
    this.inner?.view.coverStage(hidden);
    this.sizes?.changed();
  }
  /** 지은 가구의 사본이 처음 모형을 가린다. 부엌이면 그 안에서 연 것까지 */
  private coverStage(hidden: Map<number, IndexRange[]>): void {
    this.apart?.cover(hidden);
    if (this.host.base) this.finish?.cover(hidden);
    this.inner?.view.coverStage(hidden);
  }
  /** 재기나 견주기를 켜거나 껐다 */
  hold(): void {
    this.apart?.hold();
    this.inner?.view.apart?.hold();
  }
  /** 떨어뜨린 동안 고른 것이 놓인 자리 */
  where(): Box3 | null {
    return (this.inner?.view ?? this).apart?.where() ?? null;
  }
  /** 3D 보기의 번호를 눌렀으면 그 줄로 간다 */
  tap(x: number, y: number, touch: boolean): boolean {
    if (this.inner) return this.inner.view.tap(x, y, touch);
    const k = this.apart?.tap(x, y, touch ? 12 : 3) ?? -1;
    if (k < 0) return false;
    this.shown = Math.max(this.shown, Math.ceil((k + 1) / ROWS) * ROWS);
    this.host.show(true);
    this.go(k);
    this.body?.querySelector(`.plate-row[data-row="${k}"]`)?.scrollIntoView?.({ block: 'center' });
    return true;
  }
  /** 592차: 가구 나누기의 조각을 받는다. again: 받지 못했을 때 다시 할 일. 받지 못했거나 그사이 다른 문서를 열었으면 null */
  private async getFurn(again: () => void): Promise<FurnView | null> {
    const { d, host } = this;
    if (this.furn) return this.furn;
    let m: typeof import('./furnview');
    try {
      m = await import('./furnview');
    } catch (e) {
      host.failed('가구 나누기', again, e);
      return null;
    }
    host.loaded('가구 나누기');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.furn) {
      this.furn = new m.FurnView({
        changed: () => [this.sizes, this.apart, this.goods, this.pack, this.labels, this.nest, this.bars, this.cost, this.quote, this.lead, this.orders, this.steps, this.loads, this.installs, this.shop, this.checks, this.match, this.resizer, this.lineup, this.facing, this.doors, this.inside, this.finish, this.paints, this.hinges, this.rails, this.holes, this.drops, this.lights, this.tops, this.fit, this.niches, this.hangs, this.runs, this.survey].forEach((x) => x?.regroup()),
        show: () => host.show(),
        light: (x) => this.goFurn(x),
        // 612차: 앞을 쓰는 것은 모두. 전에는 이미 연 점검 · 설명서 · 견적서 · 출고 · 설치도가 고치기 전의 앞에 남았다
        faced: () => [this.steps, this.loads, this.installs, this.checks, this.hinges, this.rails, this.quote, this.match, this.resizer, this.lineup, this.facing, this.doors, this.inside, this.finish, this.holes, this.drops, this.lights, this.tops, this.fit, this.niches, this.hangs, this.runs, this.survey].forEach((x) => x?.regroup()),
        apply: (kept, exact) => {
          this.deeds_ = null;
          this.pack?.apply(kept?.pack ?? null);
          this.goods?.apply(kept?.goods ?? null, kept?.aside ?? null);
          this.cost?.apply(kept?.costs ?? null);
          this.checks?.regroup();
          this.match?.regroup();
          this.quote?.apply();
          this.finish?.apply();
          this.loads?.apply();
          const lost = this.nest.revive(kept?.turns ?? null, exact);
          if (!kept || kept.pack || kept.turns) host.show();
          return lost;
        },
        turns: () => this.nest.keptTurns(),
        number: (nos) => this.number(nos),
        redo: () => this.recut.numbers(this.furn!.redo()),
        trim: (kept) => this.trim(kept),
        wood: () => !!this.file?.goods && !this.picks.bare,
        shop: (cut) => {
          this.recut.begun(cut);
          // 602차: 자르기 시작한 배치는 셈 없이 바로 보인다. 고친 파일이라 맞지 않으면 「배치하기」를 누를 때까지 둔다
          this.restore();
          if (this.shop) this.shop.regroup();
          else void this.getShop(() => host.show()).then((x) => x && host.show());
        },
        ...(host.step ? { past: host.step.before } : {}),
      }, d, (this.keep = new m.Keep(host.print?.() ?? null, d)));
      if (host.seed) this.keep.put(host.seed);
      this.furn.set(this.list, this.prints, this.picked, this.cut);
      // 594차: 저장하거나 인쇄한 때 처음 받았으면 번호를 기억한 것을 바로 말한다
      if (this.keptAt?.isConnected) this.furn.renderKept(this.keptAt);
    }
    return this.furn;
  }
  /** 593차: 가구를 나눠 둔다. 이름표와 원판 배치가 부품마다의 가구를 적고, 이 파일에서 고친 것을 되살린다 */
  private wake(): Promise<void> {
    if (!this.found?.rows.length) return Promise.resolve();
    const furn = this.getFurn(() => void this.wake());
    if (!this.soon) {
      // 611차: 무늬를 이을 묶음을 기억한 파일이면 그것까지 찾은 다음에 앉힌다
      const soon = (this.soon = furn.then(async (f) => { if (!(await f?.ready())) return; if (f!.kept?.match?.length) await (await this.getMatch(() => {}))?.ready(); }).finally(() => { if (this.soon === soon) this.soon = null; }));
    }
    // 594차: 부품 번호를 정할 때까지
    return furn.then((f) => f?.numbered());
  }
  /** 가구 나누기를 펴고 접는다 */
  private async toggleFurn(): Promise<void> {
    const { host } = this;
    if (this.furning) {
      this.furning = false;
      // 접으면 다시 눌러 풀 줄이 없어진다
      if (this.furn!.now()) {
        this.furn!.clear();
        this.goFurn(null);
      }
    } else {
      const furn = await this.getFurn(() => void this.toggleFurn());
      if (!furn) return;
      await furn.ready();
      if (host.doc() !== this.d || this.d.plates !== this) return;
      this.furning = true;
    }
    host.show();
    const at = this.body?.querySelector<HTMLElement>(this.furning ? '.furn-no' : '.plate-furn') ?? this.body?.querySelector<HTMLElement>('.plate-furn');
    at?.focus({ preventScroll: true });
    if (this.furning) this.body?.querySelector('.furn')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 596차: 철물 목록의 조각을 받는다(아래와 같다) */
  private async getGoods(again: () => void): Promise<GoodsView | null> {
    const { d, host } = this;
    if (this.goods) return this.goods;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./goodsview');
    try {
      m = await import('./goodsview');
    } catch (e) {
      host.failed('철물 목록', again, e);
      return null;
    }
    host.loaded('철물 목록');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.goods) {
      this.goods = new m.GoodsView({ track: (f) => host.track(f), light: (x) => this.goFurn(x, true), picked: (first) => [this.pack, this.cost, this.quote, this.steps, this.loads, this.shop, this.checks, this.sets, ...(first ? [] : [this.hinges, this.rails, this.fit, this.lineup, this.facing, this.doors, this.inside, this.drops, this.lights, this.tops, this.niches, this.hangs, this.survey])].forEach((x) => x?.regroup()), recut: (part) => void this.repick(part), bought: () => (host.step?.root.furn ?? furn).kept?.hang?.buy ?? [], lamps: () => (host.step?.root.furn ?? furn).kept?.light?.buy ?? [], drops: () => (host.step?.root.furn ?? furn).kept?.drop?.buy ?? [] }, d, furn);
      this.goods.set(this.list, this.file?.goods);
    }
    return this.goods;
  }
  /** 철물 목록을 펴고 접는다 */
  private async toggleGoods(): Promise<void> {
    if (this.counting) {
      this.counting = false;
      // 접으면 다시 눌러 풀 줄이 없어진다
      if (this.goods!.now()) {
        this.goods!.clear();
        this.goFurn(null, true);
      }
    } else {
      if (!(await this.getGoods(() => void this.toggleGoods()))) return;
      this.counting = true;
    }
    this.host.show();
    const at = this.body?.querySelector<HTMLElement>('.plate-goods');
    at?.focus({ preventScroll: true });
    if (this.counting) this.body?.querySelector('.goods')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 598차: 재료비 셈의 조각을 받는다(위와 같다) */
  private async getCost(again: () => void): Promise<CostView | null> {
    const { d, host } = this;
    if (this.cost) return this.cost;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./costview');
    try {
      m = await import('./costview');
    } catch (e) {
      host.failed('재료비 셈', again, e);
      return null;
    }
    host.loaded('재료비 셈');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.cost) {
      this.cost = new m.CostView({ nest: this.nest, bars: this.bars, goods: () => this.getGoods(() => host.show()), paint: async () => { if (!furn.kept?.paint) return null; const x = await this.getPaint(() => host.show()); await x?.ready(); return x?.bought() ?? null; }, lamps: () => { const kept = (host.step?.root.furn ?? furn).kept; return [...(kept?.light?.buy ?? []), ...(kept?.drop?.buy ?? [])]; }, track: (f) => host.track(f), changed: () => { this.pack?.regroup(); this.quote?.recost(); } }, d, this.edges, this.recut, furn);
      this.cost.set(this.list);
    }
    return this.cost;
  }
  /** 재료비 셈을 펴고 접는다 */
  private async toggleCost(): Promise<void> {
    if (this.costing) this.costing = false;
    else {
      if (!(await this.getCost(() => void this.toggleCost()))) return;
      this.costing = true;
    }
    this.host.show();
    this.body?.querySelector<HTMLElement>('.plate-cost')?.focus({ preventScroll: true });
    if (this.costing) this.body?.querySelector('.cost')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 610차: 가진 재료와 발주의 조각을 받는다(위와 같다) */
  private async getStock(again: () => void): Promise<StockView | null> {
    const { d, host } = this;
    if (this.stock) return this.stock;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: [typeof import('./stockview'), typeof import('./stockneeds'), typeof import('./guidestore'), typeof import('./stock')];
    try {
      m = await Promise.all([import('./stockview'), import('./stockneeds'), import('./guidestore'), import('./stock')]);
    } catch (e) {
      host.failed('가진 재료와 발주', again, e);
      return null;
    }
    host.loaded('가진 재료와 발주');
    const print = await Promise.resolve(host.print?.() ?? null).catch(() => null);
    const goods = await this.getGoods(() => host.show());
    if (!(await furn.ready()) || host.doc() !== d || d.plates !== this) return null;
    await goods?.ready();
    const [{ StockView }, { fileNeeds }, { digestHex }, { renameSite, siteFor }] = m;
    if (!this.stock) {
      const key = print ? digestHex(new Uint8Array(print)) : '';
      const stem = d.name.replace(/\.[^./\\]+$/, '');
      const site: ConstructorParameters<typeof StockView>[0]['site'] = (book) => { const name = siteFor(book, key, stem); return { name, mine: [name], key }; };
      this.stock = new StockView({
        id: 'stock', show: () => host.show(), track: (f) => host.track(f), site, rename: (name, book) => { renameSite(book, site(book).name, name, key); return null; },
        gather: (name) => fileNeeds({ site: name, list: this.list!, edges: this.edges, picks: this.recut.picks(), nest: this.nest, bars: this.bars, goods: this.goods, run: ['in', 'ft', 'yd'].includes(plainUnit(d.units).name) ? 'ft' : 'm', laid: furn.marked()?.laid, redo: { l: furn.marked()?.redo, pieces: furn.pieces() }, rails: furn.kept?.rails?.buy, fixes: this.drawless((host.step?.root.furn ?? furn).kept) }),
        lend: (of) => this.nest.lend(of),
        warn: () => ((this.pool ? this.pool.has(key) : this.listed) ? ['이 파일은 「여러 현장 함께 재단」에 모은 현장입니다. 두 곳에서 세면 같은 것을 두 번 사게 되니 한 곳에서만 세세요.'] : null),
      }, d);
    }
    return this.stock;
  }
  /** 모형에 그리지 않고 발주에 넣은 것들: 벽 고정(631차)과 조명(632차), 위에서 놓는 기구(633차) */
  private drawless(kept: Partial<Record<'hang' | 'light' | 'drop', { buy: [string, number][] }>> | null | undefined): [string, number][] | undefined {
    const l = [...(kept?.hang?.buy ?? []), ...(kept?.light?.buy ?? []), ...(kept?.drop?.buy ?? [])];
    return l.length ? l : undefined;
  }
  /** 가진 재료와 발주를 펴고 접는다 */
  private async toggleStock(): Promise<void> {
    if (this.stocking) this.stocking = false;
    else {
      if (!(await this.getStock(() => void this.toggleStock()))) return;
      const [{ loadPool }, { digestHex }, print] = await Promise.all([import('./poolstore'), import('./guidestore'), Promise.resolve(this.host.print?.() ?? null).catch(() => null)]);
      this.listed = !!print && !!(await loadPool())?.includes(`"key":"${digestHex(new Uint8Array(print))}"`);
      if (this.host.doc() !== this.d || this.d.plates !== this) return;
      this.stocking = true;
    }
    this.host.show();
    this.body?.querySelector<HTMLElement>('.plate-stock')?.focus({ preventScroll: true });
    if (this.stocking) this.body?.querySelector('.stock')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 620차: 공정 시간과 납기의 조각을 받는다(위와 같다) */
  private async getLead(again: () => void): Promise<LeadView | null> {
    const { d, host } = this;
    if (this.lead) return this.lead;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: [typeof import('./leadview'), typeof import('./leadneeds'), typeof import('./leadstore')];
    try {
      m = await Promise.all([import('./leadview'), import('./leadneeds'), import('./leadstore')]);
    } catch (e) {
      host.failed('공정 시간과 납기', again, e);
      return null;
    }
    host.loaded('공정 시간과 납기');
    if (host.doc() !== d || d.plates !== this) return null;
    const [{ LeadView }, { fileNeeds }, { loadLead }] = m;
    const keep = (part: NonNullable<typeof furn.kept>['lead']): void => void furn.remember(() => { const lead = { ...furn.kept?.lead, ...part }; return { lead: Object.values(lead).some((v) => v !== undefined) ? lead : undefined }; });
    this.lead ??= new LeadView({
      many: false, rows: () => this.list!.rows, title: () => d.name, track: (f) => host.track(f), changed: () => {},
      needs: async () => { const { added } = loadLead(safeStorage()).shop; const paint = await this.toPaint(added, furn); return this.list && (await furn.ready()) && this.list ? fileNeeds({ added, paint, name: [F(d.name)], list: this.edges.seen(this.list), edges: this.edges, picks: this.recut.picks(), furn, boards: this.nest.boardsOf()?.sheets ?? null, dates: {} }) : null; },
      plan: () => ({ from: furn.kept?.lead?.from }), setPlan: ({ from }) => keep({ from }),
      dates: () => ({ due: furn.kept?.lead?.due, ready: furn.kept?.lead?.ready }), setDates: (_, { due, ready }) => keep({ due, ready }),
    }, d);
    return this.lead;
  }
  /** 622차: 칠하는 공정이 있고 칠할 것을 골랐으면 부품마다의 넓이 */
  private async toPaint(added: readonly Added[] | undefined, furn: FurnView): Promise<ReturnType<PaintView['areas']> | null> {
    if (!added?.some((x) => x.paint && x.on) || !(await furn.ready()) || !furn.kept?.paint) return null;
    const x = await this.getPaint(() => this.host.show());
    await x?.ready();
    return x?.areas() ?? null;
  }
  /** 622차: 칠하기의 조각을 받는다(위와 같다) */
  private async getPaint(again: () => void): Promise<PaintView | null> {
    const { d, host } = this;
    if (this.paints) return this.paints;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./paintview');
    try {
      m = await import('./paintview');
    } catch (e) {
      host.failed('칠하기', again, e);
      return null;
    }
    host.loaded('칠하기');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.paints) {
      this.paints = new m.PaintView({
        viewer: () => host.viewer(), made: !!host.sized, refresh: () => host.refresh(), reveal: () => host.reveal?.(), goods: () => this.getGoods(() => host.show()), layAt: (row, nth) => this.layAt(row, nth), picks: () => this.recut.picks(), light: (own) => this.goOwn(own), track: (f) => host.track(f),
        changed: (x) => { this.cost?.painted(x); this.lead?.regroup(); this.quote?.repaint(); },
      }, d, furn);
      this.paints.set(this.list);
    }
    return this.paints;
  }
  /** 칠하기를 펴고 접는다 */
  private async togglePaint(): Promise<void> {
    if (this.painting) {
      this.painting = false;
      this.paints!.close();
    } else {
      if (!(await this.getPaint(() => void this.togglePaint())) || !(await this.furn!.ready())) return;
      this.painting = true;
    }
    this.host.show();
    this.body?.querySelector<HTMLElement>('.plate-paint')?.focus({ preventScroll: true });
    if (this.painting) this.body?.querySelector('.paint')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 623차: 문의 경첩과 쇼바의 조각을 받는다(위와 같다) */
  private async getHinges(again: () => void): Promise<HingeView | null> {
    const { d, host } = this;
    if (this.hinges) return this.hinges;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./hingeview');
    try {
      m = await import('./hingeview');
    } catch (e) {
      host.failed('문의 경첩과 쇼바', again, e);
      return null;
    }
    host.loaded('문의 경첩과 쇼바');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.hinges) {
      this.hinges = new m.HingeView({ goods: () => this.getGoods(() => host.show()), overlay: () => host.overlay(), light: (own) => this.goOwn(own), reveal: () => host.reveal?.(), sets: (row) => void this.openSets(row), track: (f) => host.track(f), fresh: () => this.fresh() }, d, furn);
      this.hinges.set(this.list);
    }
    return this.hinges;
  }
  private async toggleHinges(): Promise<void> {
    if (this.hinging) {
      this.hinging = false;
      this.hinges!.close();
    } else {
      const view = await this.getHinges(() => void this.toggleHinges());
      if (!view || !(await this.furn!.ready())) return;
      this.hinging = true;
      view.open();
    }
    this.host.show();
    this.body?.querySelector<HTMLElement>('.plate-hinges')?.focus({ preventScroll: true });
    if (this.hinging) this.body?.querySelector('.hinges')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 625차: 서랍과 레일의 조각을 받는다(위와 같다) */
  private async getRails(again: () => void): Promise<RailView | null> {
    const { d, host } = this;
    if (this.rails) return this.rails;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./railview');
    try {
      m = await import('./railview');
    } catch (e) {
      host.failed('서랍과 레일', again, e);
      return null;
    }
    host.loaded('서랍과 레일');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.rails) {
      this.rails = new m.RailView({ goods: () => this.getGoods(() => host.show()), light: (own) => this.goOwn(own), reveal: () => host.reveal?.(), crossed: (row) => this.nest.grainOf(row) === 'cross', bought: () => this.redraw(), track: (f) => host.track(f), fresh: () => this.fresh() }, d, furn);
      this.rails.set(this.list);
    }
    return this.rails;
  }
  private async toggleRails(): Promise<void> {
    if (this.railing) {
      this.railing = false;
      this.rails!.close();
    } else {
      const view = await this.getRails(() => void this.toggleRails());
      if (!view || !(await this.furn!.ready())) return;
      this.railing = true;
      view.open();
    }
    this.host.show();
    this.body?.querySelector<HTMLElement>('.plate-rails')?.focus({ preventScroll: true });
    if (this.railing) this.body?.querySelector('.rails')?.scrollIntoView?.({ block: 'nearest' });
  }
  // ───────────────────────── 630차: 가전이 들어갈 자리 ─────────────────────────

  /** 조각을 받는다(위와 같다) */
  private async getNiches(again: () => void): Promise<NicheView | null> {
    const { d, host } = this;
    if (this.niches) return this.niches;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./nicheview');
    try {
      m = await import('./nicheview');
    } catch (e) {
      host.failed('가전이 들어갈 자리', again, e);
      return null;
    }
    host.loaded('가전이 들어갈 자리');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.niches) {
      this.niches = new m.NicheView({
        goods: () => this.getGoods(() => host.show()), walls: (alive) => this.wallsAround(alive), picked: () => this.pickedParts(), overlay: () => host.overlay(), light: (own) => this.goOwn(own), reveal: () => host.reveal?.(), crossed: (row) => this.nest.grainOf(row) === 'cross', track: (f) => host.track(f), fresh: () => this.survey?.poke(),
      }, d, furn, host.step?.root.furn ?? furn);
      this.niches.set(this.list);
    }
    return this.niches;
  }
  private async toggleNiches(): Promise<void> {
    if (this.seating) {
      this.seating = false;
      this.niches!.close();
    } else {
      const view = await this.getNiches(() => void this.toggleNiches());
      if (!view || !(await this.furn!.ready())) return;
      this.seating = true;
      view.open();
    }
    this.host.show();
    this.body?.querySelector<HTMLElement>('.plate-niche')?.focus({ preventScroll: true });
    if (this.seating) this.body?.querySelector('.niches')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 설치도와 제안서에 넣을 표. 넣을 가전을 정하지 않았으면 조각도 받지 않는다 */
  private async nicheBrief(cls: string): Promise<HTMLElement | null> {
    const furn = this.host.step?.root.furn ?? this.furn;
    return furn?.kept?.niches?.length ? ((await (await this.getNiches(() => this.host.show()))?.brief(cls)) ?? null) : null;
  }
  // ───────────────────────── 631차: 벽에 다는 장의 고정 ─────────────────────────

  /** 조각을 받는다(위와 같다) */
  private async getHangs(again: () => void): Promise<HangView | null> {
    const { d, host } = this;
    if (this.hangs) return this.hangs;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./hangview');
    try {
      m = await import('./hangview');
    } catch (e) {
      host.failed('벽에 다는 장의 고정', again, e);
      return null;
    }
    host.loaded('벽에 다는 장의 고정');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.hangs) {
      this.hangs = new m.HangView({
        goods: () => this.getGoods(() => host.show()), installs: () => this.getInstalls(() => host.show()), walls: (alive) => this.wallsAround(alive), light: (own) => this.goOwn(own), reveal: () => host.reveal?.(), track: (f) => host.track(f), bought: () => this.redraw(), fresh: () => this.survey?.poke(),
      }, d, furn, host.step?.root.furn ?? furn);
      this.hangs.set(this.list);
    }
    return this.hangs;
  }
  private async toggleHangs(): Promise<void> {
    if (this.hanging) {
      this.hanging = false;
      this.hangs!.close();
    } else {
      const view = await this.getHangs(() => void this.toggleHangs());
      if (!view || !(await this.furn!.ready())) return;
      this.hanging = true;
      view.open();
    }
    this.host.show();
    this.body?.querySelector<HTMLElement>('.plate-hang')?.focus({ preventScroll: true });
    if (this.hanging) this.body?.querySelector('.hangs')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 설치도에 넣을 표. 넣은 것이 없으면 조각도 받지 않는다 */
  private async hangBrief(cls: string): Promise<HTMLElement | null> {
    const furn = this.host.step?.root.furn ?? this.furn;
    return furn?.kept?.hang ? ((await (await this.getHangs(() => this.host.show()))?.brief(cls)) ?? null) : null;
  }
  /** 「현장 벽에 맞추기」에 넣은 벽들을 이 모형의 자리로. 벽은 벽에 맞추기 전의 가구에서 잰 것이다 */
  private async wallsAround(alive: () => boolean): Promise<Rounded | null> {
    const { step } = this.host;
    const early = (k: Deed): boolean => rank(k) < rank('fit');
    const from = !step || early(step.kind) ? this : (step.root.chain.filter((x) => early(x.kind)).at(-1)?.view ?? step.root);
    const fit = await from.makeFit(() => this.host.show());
    if (!fit || !alive()) return null;
    fit.set(from.list);
    const got = await fit.around(alive);
    if (!got || from === this) return got;
    const base = (v: PlatesView): readonly number[] => { const a = v.furn?.aparts[0]; return a ? boxOf(v.d, a).min : [0, 0, 0]; };
    const [p, q, mm] = [base(from), base(this), mmPerSceneUnit(this.d.scene.units)];
    const by = [0, 1, 2].map((c) => (p[c]! - q[c]!) * mm);
    return { names: got.names, solids: got.solids.map((s) => ({ ...s, tris: s.tris.map((v, k) => v + by[k % 3]!) })), outlets: got.outlets.map((o) => o.map((v, c) => v + by[c]!) as [number, number, number]), things: got.things.map((t) => ({ ...t, ring: t.ring.map((o) => o.map((v, c) => v + by[c]!) as [number, number, number]) })) };
  }
  /** 3D 보기나 구성 탭에서 고른 것에 든 부품들 */
  private pickedParts(): number[] {
    const node = selectedNode(this.d, this.d.selection);
    return node === null || node < 0 ? [] : (this.furn?.aparts ?? []).flatMap((a, i) => (a.node === node || a.path.includes(node) ? [i] : []));
  }
  // ───────────────────────── 626차: 가구마다 확인 ─────────────────────────

  /** 화면 하나가 답을 새로 냈거나 함께 쓰는 값을 고쳤다: 그 값을 쓰는 펴 놓은 화면만 다시 셈한다 */
  private fresh(): void {
    this.checks?.recheck();
    this.hinges?.recheck();
    this.rails?.recheck();
    this.niches?.recheck();
    this.hangs?.recheck();
    this.drops?.recheck();
    this.tops?.recheck();
    this.survey?.poke();
  }
  private async getSurvey(again: () => void): Promise<SurveyView | null> {
    const { d, host } = this;
    if (this.survey) return this.survey;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./surveyview');
    try {
      m = await import('./surveyview');
    } catch (e) {
      host.failed('가구마다 확인', again, e);
      return null;
    }
    host.loaded('가구마다 확인');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.survey) {
      const show = (): void => host.show();
      this.survey = new m.SurveyView({
        checks: () => this.getChecks(show), hinges: () => this.getHinges(show), rails: () => this.getRails(show), niches: () => this.getNiches(show), hangs: () => this.getHangs(show), lights: () => this.ownerOf('light').getLights(show), drops: () => this.ownerOf('drop').getDrops(show), walls: host.sized && !host.base ? null : () => this.makeFit(show), goods: () => this.getGoods(show),
        go: (to) => void this.goTo(to), light: (own) => this.goOwn(own), reveal: () => host.reveal?.(), out: () => this.out(), track: (f) => host.track(f),
      }, d, furn, this.edges, host.step?.root.furn ?? furn);
      this.survey.set(this.list);
    }
    return this.survey;
  }
  private async toggleSurvey(): Promise<void> {
    if (this.surveying) {
      this.surveying = false;
      this.survey!.close();
    } else {
      const view = await this.getSurvey(() => void this.toggleSurvey());
      if (!view || !(await this.furn!.ready())) return;
      this.surveying = true;
      view.open();
    }
    this.host.show();
    this.body?.querySelector<HTMLElement>('.plate-survey')?.focus({ preventScroll: true });
    if (this.surveying) this.body?.querySelector('.survey')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 그 화면을 펴고 그 줄이나 칸으로 */
  private async goTo(to: Goto): Promise<void> {
    const { view, key = '' } = to;
    // 633차: 홈이나 구멍을 낸 가구에서는 그것을 고치는 절로 돌아간다
    if ((view === 'light' || view === 'drop') && this.ownerOf(view) !== this) { (this.host.step?.root ?? this).editDeed(view); return; }
    if (view === 'edges') { if (key) this.go(Number(key)); return; }
    const [on, toggle] = ({
      check: [this.checking, () => this.toggleChecks()], hinge: [this.hinging, () => this.toggleHinges()], rail: [this.railing, () => this.toggleRails()], niche: [this.seating, () => this.toggleNiches()], hang: [this.hanging, () => this.toggleHangs()], light: [this.lighting, () => this.toggleLights()], drop: [this.dropping, () => this.toggleDrops()], fit: [this.fitting, () => this.toggleFit()],
      furn: [this.furning, () => this.toggleFurn()], goods: [this.counting, () => this.toggleGoods()], nest: [this.nesting, async () => this.toggleNest()], bars: [this.barring, async () => this.toggleBars()],
    } as const satisfies Record<Exclude<Goto['view'], 'edges'>, readonly [boolean, () => Promise<void>]>)[view];
    if (!on) await toggle();
    if (view === 'check') { await this.checks?.ready(); this.checks?.goTo(to); }
    else if (view === 'hinge') { await this.hinges?.ready(); if (key) this.hinges?.goTo(key); }
    else if (view === 'rail') { await this.rails?.ready(); if (key) this.rails?.goTo(key); }
    else if (view === 'niche') { await this.niches?.ready(); if (key) this.niches?.goTo(key); }
    else if (view === 'hang') { await this.hangs?.ready(); if (key) this.hangs?.goTo(key); }
    else if (view === 'light') { await this.lights?.ready(); if (key) this.lights?.goTo(key); }
    else if (view === 'drop') { await this.drops?.ready(); if (key) this.drops?.goTo(key); }
    else if (view === 'fit') this.fit?.goTo(key);
    else if (on) this.body?.querySelector<HTMLElement>(`.plate-${view}`)?.focus({ preventScroll: true });
  }
  /** 철물 구멍의 틀을 그 줄의 부품을 본보기로 연다 */
  private async openSets(row: number): Promise<void> {
    const sets = await this.getSets(() => void this.openSets(row));
    if (!sets) return;
    sets.look(row);
    this.setting = true;
    this.host.show();
    const at = this.body?.querySelector<HTMLElement>('.sets');
    at?.scrollIntoView?.({ block: 'nearest' });
    (at?.querySelector<HTMLElement>('select, button, input') ?? this.body?.querySelector<HTMLElement>('.plate-sets'))?.focus({ preventScroll: true });
  }
  /** 공정 시간과 납기를 펴고 접는다 */
  private async toggleLead(): Promise<void> {
    if (this.leading) this.leading = false;
    else {
      if (!(await this.getLead(() => void this.toggleLead())) || !(await this.furn!.ready())) return;
      this.leading = true;
    }
    this.host.show();
    this.body?.querySelector<HTMLElement>('.plate-lead')?.focus({ preventScroll: true });
    if (this.leading) this.body?.querySelector('.lead')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 견적서의 조각을 받는다(위와 같다) */
  private async getQuote(again: () => void): Promise<QuoteView | null> {
    const { d, host } = this;
    if (this.quote) return this.quote;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./quoteview');
    try {
      m = await import('./quoteview');
    } catch (e) {
      host.failed('견적서', again, e);
      return null;
    }
    host.loaded('견적서');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.quote) {
      this.quote = new m.QuoteView({ cost: () => this.getCost(() => host.show()), goods: () => this.getGoods(() => host.show()), camera: () => host.viewer()?.getCamera() ?? null, cuts: () => host.cuts?.() ?? [], track: (f) => host.track(f), finish: () => this.getLead(() => host.show()).then((x) => x?.finish() ?? null), paint: (own) => this.paints?.finishOf(own) ?? null }, d, furn);
      this.quote.set(this.list);
    }
    return this.quote;
  }
  /** 605차: 견적서를 펴고 접는다. 처음이면 조각을 받는다(위와 같다) */
  private async toggleQuote(): Promise<void> {
    const { host } = this;
    if (this.quoting) {
      this.quoting = false;
      this.quote!.close();
    } else {
      if (!(await this.getQuote(() => void this.toggleQuote()))) return;
      this.quoting = true;
      if (this.list) this.quote!.open();
    }
    host.show();
    this.body?.querySelector<HTMLElement>('.plate-quote')?.focus({ preventScroll: true });
    if (this.quoting) this.body?.querySelector('.quote')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 599차: 재단 의뢰표를 펴고 접는다. 처음이면 조각을 받는다(위와 같다) */
  private async toggleOrders(): Promise<void> {
    const { d, host } = this;
    if (this.ordering) this.ordering = false;
    else {
      const furn = await this.getFurn(() => void this.toggleOrders());
      if (!furn) return;
      if (!this.orders) {
        let m: typeof import('./orderview');
        try {
          m = await import('./orderview');
        } catch (e) {
          return host.failed('재단 의뢰표', () => void this.toggleOrders(), e);
        }
        host.loaded('재단 의뢰표');
        if (host.doc() !== d || d.plates !== this) return;
        if (!this.orders) {
          this.orders = new m.OrderView({ nest: this.nest, out: () => this.out(), track: (f) => host.track(f) }, d, this.edges, this.recut, furn);
          this.orders.set(this.list, this.shapes);
        }
      }
      this.ordering = true;
    }
    host.show();
    this.body?.querySelector<HTMLElement>('.plate-order')?.focus({ preventScroll: true });
    if (this.ordering) this.body?.querySelector('.order')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 606차: 포장과 출고의 조각을 받는다(위와 같다) */
  private async getLoads(again: () => void): Promise<LoadView | null> {
    const { d, host } = this;
    if (this.loads) return this.loads;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./loadview');
    try {
      m = await import('./loadview');
    } catch (e) {
      host.failed('포장과 출고', again, e);
      return null;
    }
    host.loaded('포장과 출고');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.loads) {
      this.loads = new m.LoadView({ goods: () => this.getGoods(() => host.show()), changed: () => this.shop?.repack(), track: (f) => host.track(f) }, d, furn);
      this.loads.set(this.list, this.shapes);
    }
    return this.loads;
  }
  /** 포장과 출고를 펴고 접는다 */
  private async toggleLoads(): Promise<void> {
    if (this.loading) {
      this.loading = false;
      this.loads!.close();
    } else {
      const loads = await this.getLoads(() => void this.toggleLoads());
      if (!loads) return;
      this.loading = true;
      loads.open();
    }
    this.host.show();
    this.body?.querySelector<HTMLElement>('.plate-loads')?.focus({ preventScroll: true });
    if (this.loading) this.body?.querySelector('.loads')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 608차: 설치도의 조각을 받는다(위와 같다) */
  private async getInstalls(again: () => void): Promise<InstallView | null> {
    const { d, host } = this;
    if (this.installs) return this.installs;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./installview');
    try {
      m = await import('./installview');
    } catch (e) {
      host.failed('설치도', again, e);
      return null;
    }
    host.loaded('설치도');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.installs) {
      this.installs = new m.InstallView({ changed: () => { this.shop?.reput(); this.fit?.sync(this.installs?.placed?.lay ?? null); this.lineup?.sync(this.installs?.placed?.lay ?? null); }, out: () => this.out(), track: (f) => host.track(f), niches: (cls) => this.nicheBrief(cls), hangs: (cls) => this.hangBrief(cls), drops: (cls) => this.dropBrief(cls) }, d, furn);
      this.installs.set(this.list);
    }
    return this.installs;
  }
  /** 설치도를 펴고 접는다 */
  private async toggleInstalls(): Promise<void> {
    if (this.putting) {
      this.putting = false;
      this.installs!.close();
    } else {
      const installs = await this.getInstalls(() => void this.toggleInstalls());
      if (!installs) return;
      this.putting = true;
      installs.open();
    }
    this.host.show();
    this.body?.querySelector<HTMLElement>('.plate-puts')?.focus({ preventScroll: true });
    if (this.putting) this.body?.querySelector('.puts')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 609차: 여러 현장 함께 재단을 펴고 접는다. 처음이면 조각을 받는다(위와 같다) */
  private async getPool(again: () => void): Promise<PoolView | null> {
    const { d, host } = this;
    if (!this.pool) {
      let m: typeof import('./poolview');
      try {
        m = await import('./poolview');
      } catch (e) {
        host.failed('여러 현장 함께 재단', again, e);
        return null;
      }
      host.loaded('여러 현장 함께 재단');
      if (host.doc() !== d || d.plates !== this) return null;
      this.pool ??= new m.PoolView({
        show: () => host.show(), track: (f) => host.track(f), modal: (back) => host.modal?.(back), mine: () => this.job(), read: (file, step) => this.readJob(file, step),
        marked: () => this.shop?.regroup(),
        matched: () => { if (this.match || this.furn?.kept?.match?.length) void this.getMatch(() => {}).then((x) => x?.regroup()); },
      }, d);
    }
    await this.pool.open();
    return host.doc() === d && d.plates === this ? this.pool : null;
  }
  private async togglePool(): Promise<void> {
    const { host } = this;
    if (this.pooling) {
      this.pooling = false;
      this.pool!.close();
    } else {
      if (!(await this.getPool(() => void this.togglePool()))) return;
      this.pooling = true;
    }
    host.show();
    this.body?.querySelector<HTMLElement>('.plate-pool')?.focus({ preventScroll: true });
    if (this.pooling) this.body?.querySelector('.pool')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 609차: 이 파일의 부품을 모을 꼴로. 모으면 그 번호를 이름표에 쓰므로 뽑은 것처럼 기억한다. 부품이 없거나 그사이 목록이 바뀌었으면 null */
  async job(): Promise<Job | null> {
    const furn = await this.getFurn(() => void this.job());
    if (!furn || !(await furn.ready())) return null;
    const { list, shapes, edges, d } = this;
    if (!list?.rows.length) return null;
    furn.pinParts();
    const [{ jobOf }, { packKept }, { digestHex }, { workItems }, { longWork, workOf }, goods, print] = await Promise.all([import('./pool'), import('./keep'), import('./guidestore'), import('./worksum'), import('./costs'), this.getGoods(() => void this.job()), Promise.resolve(this.host.print?.() ?? null).catch(() => null)]);
    // 610차: 철물도 함께. 세지 못하면 없이 모으고, 모은 쪽에서 그렇다고 말한다
    const counted = await goods?.ready();
    if (this.list !== list) return null;
    const { kept } = furn;
    // 611차: 무늬를 이을 묶음도 함께
    // 616차: 묶은 것이 없어도 앞을 보는 판들은 담는다: 모은 채 묶을 수 있게
    const match = list.rows.some((r) => !r.bar) ? await this.getMatch(() => void this.job()) : null;
    const faces = (await match?.given()) ?? null;
    if (this.list !== list) return null;
    // 614차: 철물 구멍의 묶음도
    const sets = this.sets || anySets(safeStorage()) ? await (await this.getSets(() => void this.job()))?.given() : null;
    if (this.list !== list) return null;
    // 623차: 칠할 부품을 골랐으면 부품마다의 넓이도
    const paint = kept?.paint ? await this.getPaint(() => void this.job()) : null;
    await paint?.ready();
    if (this.list !== list) return null;
    // 627차: 「가구마다 확인」을 펴 본 파일이면 그 답도. 펴지 않은 것을 여기서 셈하지는 않는다
    const survey = (await this.survey?.brief()) ?? null;
    if (this.list !== list) return null;
    const sums = new Map<number, Map<WorkKind, number>>();
    for (const x of workItems(edges.seen(list), edges, null).items) {
      const kind = workOf(x);
      if (!kind) continue;
      const by = sums.get(x.row) ?? new Map<WorkKind, number>();
      sums.set(x.row, by.set(kind, (by.get(kind) ?? 0) + (longWork(kind) ? (x.len ?? 0) : x.count) / list.rows[x.row]!.count));
    }
    return jobOf({
      key: print ? digestHex(new Uint8Array(print)) : '', file: d.name, list: edges.seen(list), shapes, edges, pieces: furn.pieces(), done: furn.marked(), works: (row) => this.draws.works(row), rips: (row) => this.rips(row), turn: (row) => this.nest.turnOf(row),
      owner: (row, nth) => furn.owner(row, nth), units: furn.units.map((u) => ({ no: u.no, name: mixText(u.name) })),
      match: match?.asks() ?? [], fronts: faces?.boards ?? null, groups: faces?.groups, sets: sets ?? null, coats: paint?.areas(true) ?? null, rails: kept?.rails?.buy, fixes: this.drawless(this.host.step?.root.furn?.kept ?? kept), survey,
      sums: (row) => [...(sums.get(row) ?? [])], goods: counted ? goods!.usage().map(({ key, title, size, mats, n, flip }) => ({ mark: key, name: title, size: [...size], mats: [...mats], n, ...(flip ? { flip } : {}) })) : null,
      ...(kept ? { rec: packKept({ marks: kept.marks, ...(kept.no ? { no: kept.no } : {}), ...(kept.open ? { open: kept.open } : {}), ...(kept.sides ? { sides: kept.sides } : {}), ...(kept.parts ? { parts: kept.parts } : {}) }) } : {}),
    });
  }
  /** 609차: 다른 SKP를 화면에 띄우지 않고 읽어 부품을 찾는다. 이 탭과 같은 길이라 뺀 철물과 뽑은 번호, 엣지의 두께가 그 파일을 열었을 때와 같다 */
  private async readJob(file: File, step: (f: number) => void): Promise<Job | { why: Mixed }> {
    const { ParseClient } = await import('./client');
    const client = new ParseClient();
    let view: PlatesView | null = null;
    try {
      const res = await client.open(baseName(file.name), file, (f) => step(f / 2));
      const no = res.unsupported ?? (res.empty?.kind === 'info' ? undefined : res.empty);
      if (no) return { why: joinMixed([no.title, no.text]) };
      const d = createDoc(baseName(file.name), file.size, res);
      d.source = file;
      let why: Mixed = ['판 부품을 찾지 못했습니다.'];
      const none = (): null => null;
      const off = (): void => undefined;
      view = d.plates = new PlatesView({ viewer: none, overlay: none, doc: () => d, select: off, show: off, notify: (kind, _, text) => { if (kind === 'error') why = text; }, track: off, refresh: off, fly: off, camera: none, theme: off, measuring: () => false, print: () => res.print ?? null, loaded: (name) => this.host.loaded(name), failed: (name, _, e) => { console.error(e); why = loadFailText(name); } }, d);
      await view.start();
      step(0.9);
      return (await view.job()) ?? { why };
    } catch (e) {
      return { why: errorParts(e) };
    } finally {
      view?.drop();
      client.dispose();
    }
  }
  /** 611차: 무늬를 이을 묶음의 조각을 받는다(위와 같다) */
  private async getMatch(again: () => void): Promise<MatchView | null> {
    const { d, host } = this;
    if (this.match) return this.match;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./matchview');
    try {
      m = await import('./matchview');
    } catch (e) {
      host.failed('무늬 잇기', again, e);
      return null;
    }
    host.loaded('무늬 잇기');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.match) {
      this.match = new m.MatchView({ show: () => this.redraw(), goods: () => this.getGoods(() => host.show()), changed: () => this.labels.regroup(), layAt: (row, nth) => this.layAt(row, nth) }, d, furn, this.nest);
      this.match.set(this.list);
    }
    return this.match;
  }
  /** 놓인 판의 자세. 철물의 조각을 뺀 목록이면 남은 자리로 옮긴 것이다 */
  private layAt(row: number, nth: number): PlateLay | null {
    const { cut } = this;
    if (!this.lays || this.lays.of !== cut) {
      const at = new Map<string, PlateLay>();
      this.file?.lays?.forEach((l, row) => l.forEach((lay, nth) => { const to = cut ? cut.seat(row, nth) : [row, nth]; if (to) at.set(keyOf(to[0]!, to[1]!), lay); }));
      this.lays = { of: cut, at };
    }
    return this.lays.at.get(keyOf(row, nth)) ?? null;
  }
  /** 601차: 작업장의 조각을 받는다(위와 같다) */
  private async getShop(again: () => void): Promise<ShopView | null> {
    const { d, host } = this;
    if (this.shop) return this.shop;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./shopview');
    try {
      m = await import('./shopview');
    } catch (e) {
      host.failed('작업장', again, e);
      return null;
    }
    host.loaded('작업장');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.shop) {
      this.shop = new m.ShopView({ show: () => host.show(), refresh: () => host.refresh(), light: (row, nth) => (nth === undefined ? this.go(row) : this.goOwn([furn.aparts.findIndex((a) => a.row === row && a.nth === nth)])), reveal: () => host.reveal?.(), stage: () => host.stage?.() ?? null, modal: (back) => host.modal?.(back), toNest: (kind) => (kind === 'bar' ? this.toBars() : this.toNest()), steps: () => this.getSteps(() => void this.openShop()), loads: () => this.getLoads(() => void this.openShop()), installs: () => this.getInstalls(() => void this.openShop()), remake: () => this.getRemake(() => void this.openShop()), picked: () => this.pickedPart() }, d, furn, this.nest, this.draws, this.edges, this.bars);
      this.shop.set(this.list);
    }
    return this.shop;
  }
  /** 621차: 다시 만들기의 조각을 받는다(위와 같다). 장부는 고를 때마다 다시 읽는다 */
  private async getRemake(again: () => void): Promise<RemakeView | null> {
    const { d, host, furn } = this;
    if (this.remake) return this.remake;
    let m: [typeof import('./remakeview'), typeof import('./stockneeds'), typeof import('./guidestore'), typeof import('./stock'), typeof import('./stockstore')];
    try {
      m = await Promise.all([import('./remakeview'), import('./stockneeds'), import('./guidestore'), import('./stock'), import('./stockstore')]);
    } catch (e) {
      host.failed('다시 만들기', again, e);
      return null;
    }
    host.loaded('다시 만들기');
    const print = await Promise.resolve(host.print?.() ?? null).catch(() => null);
    if (host.doc() !== d || d.plates !== this || !furn) return null;
    const [{ RemakeView }, { barNeed, boardNeed }, { digestHex }, { siteFor }, { loadStock }] = m;
    if (!this.remake) {
      const key = print ? digestHex(new Uint8Array(print)) : '';
      const stem = d.name.replace(/\.[^./\\]+$/, '');
      this.remake = new RemakeView({ goods: () => this.getGoods(() => host.show()), stock: () => Promise.resolve({ book: () => loadStock(safeStorage()).book, site: (book) => siteFor(book, key, stem), need: boardNeed, bar: barNeed }) }, d, furn, this.nest, this.draws, this.edges, this.bars);
      this.remake.set(this.list, this.shapes);
    }
    return this.remake;
  }
  /** 621차: 3D에서 고른 것이 부품 한 장이면 그것 */
  private pickedPart(): { row: number; nth: number } | null {
    const node = selectedNode(this.d, this.d.selection);
    if (node === null || node < 0) return null;
    const own = this.furn!.aparts.filter((a) => a.row >= 0 && (a.node === node || a.path.includes(node)));
    return own.length === 1 ? { row: own[0]!.row, nth: own[0]!.nth } : null;
  }
  /** 작업장 화면을 연다. 처음이면 조각을 받는다 */
  private async openShop(): Promise<void> {
    const shop = await this.getShop(() => void this.openShop());
    if (!shop || !(await this.furn!.ready())) return;
    if (this.host.doc() !== this.d || this.d.plates !== this) return;
    this.shopping = true;
    this.host.show();
    this.body?.querySelector<HTMLElement>('.plate-shop')?.focus({ preventScroll: true });
    await shop.open();
  }
  /** 조립 그림의 조각을 받는다. again: 받지 못했을 때 다시 할 일. 받지 못했거나 그사이 다른 문서를 열었으면 null */
  private async getApart(again: () => void): Promise<ApartView | null> {
    const { d, host } = this;
    if (this.apart) return this.apart;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./apartview');
    try {
      m = await import('./apartview');
    } catch (e) {
      host.failed('조립 그림', again, e);
      return null;
    }
    host.loaded('조립 그림');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.apart) {
      this.apart = new m.ApartView({ ...(host.apart ?? this.apartHost()), out: () => this.out() }, d, furn);
      this.apart.set(this.list);
    }
    return this.apart;
  }
  private apartHost(): Omit<ApartHost, 'out'> {
    const { d, host } = this;
    return {
      viewer: () => host.viewer(),
      overlay: () => host.overlay(),
      refresh: () => host.refresh(),
      relight: () => this.relight(),
      fly: (to) => host.fly(to),
      camera: (box) => host.camera(box),
      theme: () => host.theme(),
      why: () => (host.measuring() ? '재는 동안에는 제자리에 둡니다. 재기를 끄면 다시 떨어뜨립니다.' : d.compare ? '앞 판과 견주는 동안에는 제자리에 둡니다. 견주기를 끄면 다시 떨어뜨립니다.' : null),
    };
  }
  /** 조립 그림을 펴고 접는다. 처음이면 조각을 받는다 */
  private async toggleApart(): Promise<void> {
    const { host } = this;
    if (this.aparting) {
      this.aparting = false;
      this.apart!.close();
    } else {
      const apart = await this.getApart(() => void this.toggleApart());
      if (!apart) return;
      // 두 가지를 함께 겹치지 않는다
      this.finish?.bare();
      this.paints?.close();
      this.hinges?.close();
      this.rails?.close();
      this.niches?.close();
    this.hangs?.close();
      this.aparting = true;
      apart.open();
      apart.mark(this.at);
    }
    host.show();
    const at = this.body?.querySelector<HTMLElement>(this.aparting ? '.apart-range' : '.plate-apart');
    at?.focus({ preventScroll: true });
    if (this.aparting) at?.closest('.apart')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 590차: 치수 도면의 조각을 받는다(위와 같다) */
  private async getSizes(again: () => void): Promise<SizeView | null> {
    const { d, host } = this;
    if (this.sizes) return this.sizes;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./sizeview');
    try {
      m = await import('./sizeview');
    } catch (e) {
      host.failed('치수 도면', again, e);
      return null;
    }
    host.loaded('치수 도면');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.sizes) {
      this.sizes = new m.SizeView(d, () => host.track('dxf'), furn, () => this.out());
      this.sizes.set(this.list);
    }
    return this.sizes;
  }
  /** 치수 도면을 펴고 접는다. 처음이면 조각을 받는다 */
  private async toggleSizes(): Promise<void> {
    const { host } = this;
    if (this.sizing) {
      this.sizing = false;
      this.sizes!.close();
    } else {
      const sizes = await this.getSizes(() => void this.toggleSizes());
      if (!sizes) return;
      this.sizing = true;
      if (this.list) sizes.open();
    }
    host.show();
    const at = this.body?.querySelector<HTMLElement>(this.sizing ? '.sizes .nest-input' : '.plate-sizes');
    at?.focus({ preventScroll: true });
    if (this.sizing) at?.closest('.sizes')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 603차: 조립 설명서의 조각을 받는다(위와 같다) */
  private async getSteps(again: () => void): Promise<StepView | null> {
    const { d, host } = this;
    if (this.steps) return this.steps;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./stepview');
    try {
      m = await import('./stepview');
    } catch (e) {
      host.failed('조립 설명서', again, e);
      return null;
    }
    host.loaded('조립 설명서');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.steps) {
      this.steps = new m.StepView({ goods: () => this.getGoods(() => host.show()), out: () => this.out(), changed: () => this.shop?.reorder(), threads: () => this.threads() }, d, furn, this.edges);
      this.steps.set(this.list);
    }
    return this.steps;
  }
  /** 조립 설명서를 펴고 접는다. 처음이면 조각을 받는다 */
  private async toggleSteps(): Promise<void> {
    const { host } = this;
    if (this.stepping) {
      this.stepping = false;
      this.steps!.close();
    } else {
      const steps = await this.getSteps(() => void this.toggleSteps());
      if (!steps) return;
      this.stepping = true;
      if (this.list) steps.open();
    }
    host.show();
    const at = this.body?.querySelector<HTMLElement>(this.stepping ? '.steps .nest-input[data-step="paper"]' : '.plate-steps');
    at?.focus({ preventScroll: true });
    if (this.stepping) at?.closest('.steps')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 604차: 만들기 전 점검의 조각을 받는다(위와 같다) */
  private async getChecks(again: () => void): Promise<CheckView | null> {
    const { d, host } = this;
    if (this.checks) return this.checks;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./checkview');
    try {
      m = await import('./checkview');
    } catch (e) {
      host.failed('만들기 전 점검', again, e);
      return null;
    }
    host.loaded('만들기 전 점검');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.checks) {
      this.checks = new m.CheckView({ goods: () => this.getGoods(() => host.show()), overlay: () => host.overlay(), stage: () => host.stage?.() ?? null, refresh: () => host.refresh(), fly: (to) => host.fly(to), camera: (box) => host.camera(box), reveal: () => host.reveal?.(), show: () => host.show(true), unlight: () => { if (this.lit()) host.select(null); }, track: (f) => host.track(f), out: () => this.out(), notify: (text) => { if (host.doc() === d) host.notify('info', ['만들기 전 점검'], [text]); }, rehung: () => { this.hinges?.rehung(); this.rails?.rehung(); this.steps?.regroup(); this.shop?.reorder(); }, fresh: () => this.fresh(), sets: async () => (this.sets || anySets(safeStorage()) ? ((await this.getSets(() => this.checks?.again()))?.finds() ?? null) : null), setsSign: () => this.sets?.sign() ?? '', layAt: (row, nth) => this.layAt(row, nth), ...(host.sized ? {} : { widen: (no: number, mm: number, board?: number) => void this.widen(no, mm, board) }) }, d, furn, this.nest, this.bars);
      this.checks.set(this.list, this.shapes);
    }
    return this.checks;
  }
  /** 613차: 철물 구멍의 틀의 조각을 받는다(위와 같다) */
  private async getSets(again: () => void): Promise<SetsView | null> {
    const { d, host } = this;
    if (this.sets) return this.sets;
    const furn = await this.getFurn(again);
    if (!furn) return null;
    let m: typeof import('./setsview');
    try {
      m = await import('./setsview');
    } catch (e) {
      host.failed('철물 구멍의 틀', again, e);
      return null;
    }
    host.loaded('철물 구멍의 틀');
    if (host.doc() !== d || d.plates !== this) return null;
    if (!this.sets) {
      this.sets = new m.SetsView({ goods: () => this.getGoods(() => host.show()), layAt: (row, nth) => this.layAt(row, nth), show: () => host.show(), light: (row) => { if (row >= 0) this.go(row); }, changed: () => this.resum() }, d, furn);
      if (this.published) this.sets.set(this.list, this.shapes);
    }
    return this.sets;
  }
  /** 613차: 철물 구멍을 견준 답이 달라졌다. 다른 칸에 치던 것을 잃지 않게 그 답을 적는 데만 다시 그린다 */
  private resum(): void {
    const el = this.sumsAt;
    if (el?.isConnected && this.summing) {
      this.settle();
      el.replaceChildren();
      this.works.render(el);
    }
    this.checks?.again();
    this.shop?.regroup();
  }
  /** 철물 구멍의 틀을 펴고 접는다. 처음이면 조각을 받는다 */
  private async toggleSets(): Promise<void> {
    if (this.setting) this.setting = false;
    else {
      if (!(await this.getSets(() => void this.toggleSets()))) return;
      this.setting = true;
    }
    this.host.show();
    this.body?.querySelector<HTMLElement>('.plate-sets')?.focus({ preventScroll: true });
    if (this.setting) this.body?.querySelector('.sets')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 만들기 전 점검을 펴고 접는다. 처음이면 조각을 받는다 */
  private async toggleChecks(): Promise<void> {
    const { host } = this;
    if (this.checking) {
      this.checking = false;
      this.checks!.close();
    } else {
      const checks = await this.getChecks(() => void this.toggleChecks());
      if (!checks) return;
      this.checking = true;
      if (this.list) checks.open();
    }
    host.show();
    const at = this.body?.querySelector<HTMLElement>('.plate-checks');
    at?.focus({ preventScroll: true });
    if (this.checking) this.body?.querySelector('.checks')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 591차: 작업 묶음을 펴고 접는다. 처음이면 조각을 받는다 */
  private async togglePack(): Promise<void> {
    const { d, host } = this;
    if (this.packing) {
      this.packing = false;
      this.pack!.stop();
    } else {
      if (!this.pack) {
        const furn = await this.getFurn(() => void this.togglePack());
        if (!furn) return;
        let m: typeof import('./packview');
        try {
          m = await import('./packview');
        } catch (e) {
          return host.failed('작업 묶음 인쇄', () => void this.togglePack(), e);
        }
        host.loaded('작업 묶음 인쇄');
        if (host.doc() !== d || d.plates !== this) return;
        const { draws, nest, bars, works } = this;
        const again = (): void => this.pack!.start();
        this.pack ??= new m.PackView({ sizes: () => this.getSizes(again), apart: () => this.getApart(again), goods: () => this.getGoods(again), cost: () => this.getCost(again), checks: () => this.getChecks(again), steps: () => this.getSteps(again), installs: () => this.getInstalls(again), hinges: () => this.getHinges(again), rails: () => this.getRails(again), niches: () => this.getNiches(again), hangs: () => this.getHangs(again), lights: () => this.ownerOf('light').getLights(again), drops: () => this.ownerOf('drop').getDrops(again), survey: () => this.getSurvey(again), out: () => this.out(), draws, nest, bars, works }, d, this.edges, this.recut, furn, () => this.goods, () => this.cost, () => this.checks, () => this.installs, () => this.hinges, () => this.rails, () => this.survey, () => this.niches, () => this.hangs, host.step?.root.furn ?? furn);
        this.pack.set(this.list);
      }
      this.packing = true;
    }
    host.show();
    const at = this.body?.querySelector<HTMLElement>(this.packing ? '.pack input' : '.plate-pack');
    at?.focus({ preventScroll: true });
    if (this.packing) at?.closest('.pack')?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 강조를 다시 칠한다(사본으로 바꾸거나 되돌린 뒤) */
  private relight(): void {
    const { d, host } = this;
    const mine = this.lit() && (this.at < 0 || this.sel === d.selection);
    this.going = mine;
    host.select(d.selection);
    this.going = false;
  }

  /** 597차: 철물이나 소품이라 뺀 부품의 셈 */
  private less(): Mixed[] {
    const { goods: [kinds, count] = NOTHING, props: [other, props] = NOTHING } = this.cut ?? {};
    return [...(count ? [[`철물로 세어 뺀 부품 ${fmtCount(kinds)}종, ${fmtCount(count)}개`]] : []), ...(props ? [[`소품이라 뺀 부품 ${fmtCount(other)}종, ${fmtCount(props)}개`]] : [])];
  }
  /** 597차: 뺀 것을 말하고 되돌리거나, 빼지 않기로 한 것을 다시 뺀다 */
  private lessActs(): HTMLElement[] {
    const { cut, file, picks } = this;
    const bare = !!picks.bare && !!file?.goods && asideOf(file.goods, { ...picks, bare: undefined }).some(Boolean);
    if (!cut && !bare) return [];
    const go = h('button', { class: 'mini-btn plate-bare', type: 'button' }, cut ? '부품 목록에 다시 넣기' : '부품 목록에서 빼기');
    go.addEventListener('click', () => {
      const { goods, bare: _, ...rest } = this.picks;
      void _;
      const aside: KeptAside = { ...rest, ...(cut ? { bare: true as const } : {}) };
      void this.repick({ goods: goods && [...goods], aside }).then(() => this.body?.querySelector<HTMLElement>('.plate-bare')?.focus({ preventScroll: true }));
    });
    return [hint(cut ? '경첩이나 손잡이, 레일처럼 판이나 각재로도 읽히는 철물의 조각은 자를 부품이 아니라서 「부품」 목록과 이름표, 배치, 가공 도면에서 뺐습니다. 가구를 통째로 그리는 도면에는 번호 없이 나옵니다. 무엇을 철물로 셀지는 「철물 목록」에서 고칩니다.' : '철물로 센 것의 조각도 「부품」 목록에 두고 있습니다.'), h('div', { class: 'file-acts' }, go)];
  }

  private summary(): Mixed {
    const { rows } = this.list!;
    const all = (l: PlateRow[]): number => l.reduce((n, r) => n + r.count, 0);
    const [flat, bars] = [rows.filter((r) => !r.bar), rows.filter((r) => r.bar)];
    return rows.length ? joinMixed([...(flat.length ? [[`판 부품 ${fmtCount(flat.length)}종, 모두 ${fmtCount(all(flat))}개`]] : []), ...(bars.length ? [[`각재 ${fmtCount(bars.length)}종, 모두 ${fmtCount(all(bars))}개`]] : []), ...this.less()]) : joinMixed([['판으로 볼 수 있는 부품이 없습니다.'], ...this.less()]);
  }

  // ───────────────────────── 탭 ─────────────────────────

  render(body: HTMLElement): void {
    this.body = body;
    const { inner } = this;
    if (inner) {
      const back = h('button', { class: 'mini-btn plate-back', type: 'button' }, '처음 모형으로 돌아가기');
      const { chain } = this;
      back.addEventListener('click', () => { this.leave(); this.rest(); this.host.select(null); this.host.show(); (this.body?.querySelector<HTMLElement>(INNER[chain[0]?.kind ?? inner.kind].back) ?? this.body?.querySelector<HTMLElement>('.deeds button'))?.focus({ preventScroll: true }); });
      const many = chain.length > 1;
      const on = this.back?.at === inner.view;
      const dae = h('button', { class: 'mini-btn plate-dae', type: 'button', 'aria-expanded': String(on) }, 'SketchUp으로 되돌리기');
      dae.addEventListener('click', () => void this.toggleBack());
      const slot = h('div', {});
      body.append(section(many ? '차례로 고친 가구를 보는 중' : INNER[inner.kind].title, h('p', { class: 'cmp-status', 'data-i18n-skip': '' }, ...mixNodes(inner.title)), hint(many ? '부품과 도면, 재단, 셈은 모두 「함께 고치는 것」을 차례로 한 가구의 것입니다. 3D 보기에는 처음 모형이 그대로 있고, 고친 모양은 「조립 그림」을 펴면 보입니다.' : INNER[inner.kind].about), chain.length ? this.deedList() : null, h('div', { class: 'file-acts' }, back, dae), slot));
      if (on) this.back!.view.render(slot);
      return inner.view.render(body);
    }
    // 583차: 고른 엣지에 따라 견준 줄의 갈래가 바뀐다. 배치가 그 줄에서 고른 부품을 쓰므로 먼저
    this.versus.sync();
    this.settle();
    const { failed } = this;
    // 594차: 번호를 정하는 동안은 아직 찾는 중이다
    const list = this.naming ? null : this.list;
    const busy = !!this.maker || this.naming;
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
    const sums = list?.rows.length ? btn('가공 합계', () => this.toggleSums(), 'plate-sums') : null;
    sums?.setAttribute('aria-expanded', String(this.summing));
    // 617차: 지은 부엌은 다시 지어 마감도 바꾸고 벽에도 맞춘다
    const sized = this.host.sized && !this.host.base;
    /** 628차: 고친 가구에서는 그 뒤에 할 고침만 */
    const more = (k: Deed): boolean => !sized || (!!this.host.step && rank(k) > rank(this.host.step.kind));
    const apart = list?.rows.length && (!sized || this.host.apart) ? btn('조립 그림', () => void this.toggleApart(), 'plate-apart') : null;
    apart?.setAttribute('aria-expanded', String(this.aparting));
    // 판이 하나도 없어도 가구의 크기는 잰다
    const sizes = list && list.rows.length + list.other.length ? btn('치수 도면', () => void this.toggleSizes(), 'plate-sizes') : null;
    sizes?.setAttribute('aria-expanded', String(this.sizing));
    const steps = list?.rows.length ? btn('조립 설명서', () => void this.toggleSteps(), 'plate-steps') : null;
    steps?.setAttribute('aria-expanded', String(this.stepping));
    const nest = list?.rows.some((r) => !r.bar) ? btn('원판에 앉히기', () => this.toggleNest(), 'plate-nest') : null;
    nest?.setAttribute('aria-expanded', String(this.nesting));
    const cut = list?.rows.some((r) => r.bar) ? btn('각재 자르기', () => this.toggleBars(), 'plate-bars') : null;
    cut?.setAttribute('aria-expanded', String(this.barring));
    const tags = list?.rows.length ? btn('이름표 인쇄', () => this.toggleLabels(), 'plate-labels') : null;
    tags?.setAttribute('aria-expanded', String(this.labeling));
    const draws = list?.rows.length ? btn('가공 도면 인쇄', () => this.toggleDraws(), 'plate-draws') : null;
    draws?.setAttribute('aria-expanded', String(this.drawing));
    const pack = list?.rows.length ? btn('작업 묶음 인쇄', () => void this.togglePack(), 'plate-pack') : null;
    pack?.setAttribute('aria-expanded', String(this.packing));
    const furn = list?.rows.length ? btn('가구 나누기', () => void this.toggleFurn(), 'plate-furn') : null;
    furn?.setAttribute('aria-expanded', String(this.furning));
    const goods = list?.rows.length || list?.other.some((x) => x.why !== 'void') ? btn('철물 목록', () => void this.toggleGoods(), 'plate-goods') : null;
    goods?.setAttribute('aria-expanded', String(this.counting));
    const sets = list?.rows.length ? btn('철물 구멍의 틀', () => void this.toggleSets(), 'plate-sets') : null;
    sets?.setAttribute('aria-expanded', String(this.setting));
    const pool = list?.rows.length ? btn('여러 현장 함께 재단', () => void this.togglePool(), 'plate-pool') : null;
    pool?.setAttribute('aria-expanded', String(this.pooling));
    const cost = goods ? btn('재료비 셈', () => void this.toggleCost(), 'plate-cost') : null;
    cost?.setAttribute('aria-expanded', String(this.costing));
    const stock = goods ? btn('가진 재료와 발주', () => void this.toggleStock(), 'plate-stock') : null;
    stock?.setAttribute('aria-expanded', String(this.stocking));
    const quote = list?.rows.length ? btn('견적서', () => void this.toggleQuote(), 'plate-quote') : null;
    quote?.setAttribute('aria-expanded', String(this.quoting));
    const lead = list?.rows.length ? btn('공정 시간과 납기', () => void this.toggleLead(), 'plate-lead') : null;
    lead?.setAttribute('aria-expanded', String(this.leading));
    const paint = list?.rows.length ? btn('칠하기', () => void this.togglePaint(), 'plate-paint') : null;
    paint?.setAttribute('aria-expanded', String(this.painting));
    const hinge = list?.rows.length ? btn('문의 경첩과 쇼바', () => void this.toggleHinges(), 'plate-hinges') : null;
    hinge?.setAttribute('aria-expanded', String(this.hinging));
    const rail = list?.rows.length ? btn('서랍과 레일', () => void this.toggleRails(), 'plate-rails') : null;
    rail?.setAttribute('aria-expanded', String(this.railing));
    const niche = list?.rows.length ? btn('가전이 들어갈 자리', () => void this.toggleNiches(), 'plate-niche') : null;
    niche?.setAttribute('aria-expanded', String(this.seating));
    const hang = list?.rows.length ? btn('벽에 다는 장의 고정', () => void this.toggleHangs(), 'plate-hang') : null;
    hang?.setAttribute('aria-expanded', String(this.hanging));
    const finish = list?.rows.length && !sized ? btn('마감 바꿔 보기', () => void this.toggleFinish(), 'plate-finish') : null;
    finish?.setAttribute('aria-expanded', String(this.finishing));
    const loads = list?.rows.length ? btn('포장과 출고', () => void this.toggleLoads(), 'plate-loads') : null;
    loads?.setAttribute('aria-expanded', String(this.loading));
    const puts = list?.rows.length ? btn('설치도', () => void this.toggleInstalls(), 'plate-puts') : null;
    puts?.setAttribute('aria-expanded', String(this.putting));
    const orders = list?.rows.length ? btn('재단 의뢰표', () => void this.toggleOrders(), 'plate-order') : null;
    orders?.setAttribute('aria-expanded', String(this.ordering));
    const shop = list?.rows.length ? btn('작업장', () => void this.openShop(), 'plate-shop') : null;
    shop?.setAttribute('aria-haspopup', 'dialog');
    const checks = list?.rows.length ? btn('만들기 전 점검', () => void this.toggleChecks(), 'plate-checks') : null;
    checks?.setAttribute('aria-expanded', String(this.checking));
    const survey = list?.rows.length ? btn('가구마다 확인', () => void this.toggleSurvey(), 'plate-survey') : null;
    survey?.setAttribute('aria-expanded', String(this.surveying));
    /** 하는 일이 같은 단추끼리 */
    const acts = (name: string, ...l: (HTMLElement | null)[]): HTMLElement | null => (l.some(Boolean) ? h('div', { class: 'file-acts plate-acts', role: 'group', 'aria-label': name }, h('span', { class: 'plate-acts-name', 'aria-hidden': 'true' }, name), ...l) : null);
    const resize = list?.rows.length && !sized ? btn('크기를 바꾼 가구', () => void this.toggleResize(), 'plate-resize') : null;
    resize?.setAttribute('aria-expanded', String(this.resizing));
    const lineup = list?.rows.some((x) => !x.bar) && more('row') ? btn('이어진 장의 폭 나누기', () => void this.toggleLineup(), 'plate-lineup') : null;
    lineup?.setAttribute('aria-expanded', String(this.lining));
    const facing = list?.rows.some((x) => !x.bar) && more('front') ? btn('앞판의 줄과 틈 맞추기', () => void this.toggleFacing(), 'plate-front') : null;
    facing?.setAttribute('aria-expanded', String(this.fronting));
    const doors = list?.rows.some((x) => !x.bar) && more('door') ? btn('짠 문의 홈과 장부', () => void this.toggleDoors(), 'plate-door') : null;
    doors?.setAttribute('aria-expanded', String(this.dooring));
    const within = list?.rows.some((x) => !x.bar) && more('inside') ? btn('장 안의 선반 · 서랍 · 칸막이', () => void this.toggleInside(), 'plate-inside') : null;
    within?.setAttribute('aria-expanded', String(this.insiding));
    const fit = list?.rows.some((x) => !x.bar) && more('fit') ? btn('현장 벽에 맞추기', () => void this.toggleFit(), 'plate-fit') : null;
    fit?.setAttribute('aria-expanded', String(this.fitting));
    const hole = list?.rows.some((x) => !x.bar) && more('hole') ? btn('콘센트와 전선 구멍', () => void this.toggleHoles(), 'plate-hole') : null;
    hole?.setAttribute('aria-expanded', String(this.holing));
    const drop = list?.rows.some((x) => !x.bar) && more('drop') ? btn('위에서 놓는 인덕션과 개수대', () => void this.toggleDrops(), 'plate-drop') : null;
    drop?.setAttribute('aria-expanded', String(this.dropping));
    const lamps = list?.rows.some((x) => !x.bar) && more('light') ? btn('가구 속의 조명', () => void this.toggleLights(), 'plate-light') : null;
    lamps?.setAttribute('aria-expanded', String(this.lighting));
    const tops = list?.rows.some((x) => !x.bar) && more('top') ? btn('상판을 나누고 잇기', () => void this.toggleTops(), 'plate-top') : null;
    tops?.setAttribute('aria-expanded', String(this.topping));
    const runs = list?.rows.length && !this.host.sized ? btn('우리 장으로 벽 채우기', () => void this.toggleRuns(), 'plate-run') : null;
    runs?.setAttribute('aria-expanded', String(this.filling));
    const old = list && !this.host.sized && btn('앞 판의 부품과 견주기…', () => pickSkp(old as HTMLElement, (file) => void this.versus.start(file, this.picked ? null : this.scope, this.guess)), 'plate-versus');
    body.append(
      section(
        '판 부품',
        this.host.sized ? null : h(
          'div',
          { class: 'plate-scope', role: 'radiogroup', 'aria-label': '담을 것' },
          opt('radio', '화면에 보이는 것만', !this.picked, () => this.pick(false)),
          opt('radio', '고른 것만', this.picked, () => this.pick(true)),
        ),
        this.host.sized ? null : opt('checkbox', '원처럼 그려진 다각형을 원·호로', this.guess, (on) => {
          this.guess = on;
          void this.start(true);
        }),
        status,
        busy ? h('progress', { max: 1, 'aria-label': '판 부품 찾는 중…', style: 'width:100%' }) : null,
        ...(list ? this.lessActs() : []),
        ...notes.map((x) => hint(x)),
        ...[...(notice ? [notice.title, notice.text] : []), ...warnings].map((m) => h('p', { class: 'hint', 'data-i18n-skip': '' }, ...mixNodes(m))),
        acts('저장', list?.rows.length ? btn('DXF 저장', () => void this.saveDxf(), 'plate-dxf') : null, list?.rows.length ? btn('CSV 받기', () => this.saveCsv(), 'plate-csv') : null, orders),
        acts('작업', survey, checks, niche, hang, sets, resize, lineup, within, facing, doors, fit, hole, drop, lamps, tops, runs, shop, loads),
        acts('인쇄', pack, sizes, steps, apart, draws, tags, puts, furn),
        acts('셈', sums, goods, nest, pool, cut, paint, hinge, rail, cost, stock, quote, lead, finish),
        sized ? null : acts('목록', old || null, busy ? null : btn('다시 찾기', () => void this.start(), 'plate-again'), btn(busy ? '취소' : '목록 닫기', () => this.stop(), 'plate-off')),
        this.host.step || !list ? null : this.deedList(),
        h('div', { class: 'plate-said', role: 'status', 'data-i18n-skip': '' }),
      ),
    );
    this.say();
    body.append((this.keptAt = h('div', { class: 'plate-piece' })));
    this.furn?.renderKept(this.keptAt);
    // 595차: 이미 뽑은 번호와 견줘 새로 자를 것
    if (list) this.recut.renderNumbers(body.appendChild(h('div', { class: 'plate-piece' })));
    // 575차: 테이프의 두께에 따라 바뀌는 묶음은 저마다 다시 그린다(두께를 치는 칸의 초점을 잃지 않게)
    const again: (() => void)[] = [];
    this.redraw = () => {
      this.settle();
      this.checks?.again();
      again.forEach((f) => f());
      this.survey?.poke();
    };
    const piece = (draw: (el: HTMLElement) => void): void => {
      const el = h('div', { class: 'plate-piece' });
      body.append(el);
      draw(el);
      again.push(() => {
        el.replaceChildren();
        draw(el);
      });
    };
    // 601차: 표시한 적이 있는 파일이면 남은 수부터 보인다
    if (shop && this.shop && (this.shopping || this.shop.any)) {
      const el = h('div', { class: 'plate-piece' });
      body.append(el);
      this.shop.render(el);
    }
    // 610차: 장부를 쓰고 있으면, 펴지 않았어도 다 자른 원판을 장부에서 뺄지 묻는다
    if (shop && this.shop?.any && !this.stocking && anyStock(safeStorage())) {
      if (this.stock) piece((el) => this.stock!.renderAsk(el));
      else if (!this.stockAsked) {
        this.stockAsked = true;
        void this.getStock(() => this.host.show()).then((x) => x && this.host.show());
      }
    }
    if (survey && this.surveying) piece((el) => this.survey!.render(el));
    if (checks && this.checking) {
      const el = h('div', { class: 'plate-piece' });
      body.append(el);
      this.checks!.render(el);
    }
    if (furn && this.furning) {
      const el = h('div', { class: 'plate-piece' });
      body.append(el);
      this.furn!.render(el);
    }
    if (orders && this.ordering) piece((el) => this.orders!.render(el));
    if (pack && this.packing) piece((el) => this.pack!.render(el));
    if (apart && this.aparting) {
      const el = h('div', { class: 'plate-piece' });
      body.append(el);
      this.apart!.render(el);
    }
    if (sizes && this.sizing) {
      const el = h('div', { class: 'plate-piece' });
      body.append(el);
      this.sizes!.render(el);
    }
    if (steps && this.stepping) {
      const el = h('div', { class: 'plate-piece' });
      body.append(el);
      this.steps!.render(el);
    }
    if (sets && this.setting) {
      const el = h('div', { class: 'plate-piece' });
      body.append(el);
      this.sets!.render(el);
    }
    if (resize && this.resizing) {
      const el = h('div', { class: 'plate-piece' });
      body.append(el);
      this.resizer!.render(el);
    }
    if (sums && this.summing) piece((el) => { this.sumsAt = el; this.works.render(el); });
    if (goods && this.counting) {
      const el = h('div', { class: 'plate-piece' });
      body.append(el);
      this.goods!.render(el);
    }
    if (nest && this.nesting) piece((el) => this.nest.render(el));
    if (pool && this.pooling) {
      const el = h('div', { class: 'plate-piece' });
      body.append(el);
      this.pool!.render(el);
    }
    if (cut && this.barring) piece((el) => this.bars.render(el));
    if (paint && this.painting) piece((el) => this.paints!.render(el));
    if (hinge && this.hinging) piece((el) => this.hinges!.render(el));
    if (rail && this.railing) piece((el) => this.rails!.render(el));
    if (niche && this.seating) piece((el) => this.niches!.render(el));
    if (hang && this.hanging) piece((el) => this.hangs!.render(el));
    if (cost && this.costing) piece((el) => this.cost!.render(el));
    if (stock && this.stocking) piece((el) => this.stock!.render(el));
    if (quote && this.quoting) piece((el) => this.quote!.render(el));
    if (lead && this.leading) piece((el) => this.lead!.render(el));
    if (finish && this.finishing) {
      const el = h('div', { class: 'plate-piece' });
      body.append(el);
      this.finish!.render(el);
    }
    if (fit && this.fitting) piece((el) => this.fit!.render(el));
    if (hole && this.holing) piece((el) => this.holes!.render(el));
    if (lineup && this.lining) piece((el) => this.lineup!.render(el));
    if (facing && this.fronting) piece((el) => this.facing!.render(el));
    if (doors && this.dooring) piece((el) => this.doors!.render(el));
    if (within && this.insiding) piece((el) => this.inside!.render(el));
    if (drop && this.dropping) piece((el) => this.drops!.render(el));
    if (lamps && this.lighting) piece((el) => this.lights!.render(el));
    if (tops && this.topping) piece((el) => this.tops!.render(el));
    if (runs && this.filling) piece((el) => this.runs!.render(el));
    if (loads && this.loading) piece((el) => this.loads!.render(el));
    if (puts && this.putting) {
      const el = h('div', { class: 'plate-piece' });
      body.append(el);
      this.installs!.render(el);
    }
    if (draws && this.drawing) piece((el) => this.draws.render(el));
    if (tags && this.labeling) piece((el) => this.labels.render(el));
    piece((el) => this.versus.render(el, (k) => this.goVersus(k)));
    if (list) {
      this.edges.render(
        body,
        (i, what) => {
          this.host.show();
          this.body?.querySelector<HTMLElement>(`[data-${what ?? 'edge'}="${i}"]`)?.focus({ preventScroll: true });
        },
        () => this.redraw(),
      );
      piece((el) => this.renderRows(el, this.edges.seen(list)));
    }
    this.joins.render(body, (k) => this.goJoin(k));
    if (!busy)
      body.append(
        section(
          '찾는 방법',
          hint('나란한 넓은 두 면과 그 사이 옆면으로 닫힌 그룹·컴포넌트를 판으로 봅니다. 안에 다른 그룹이 들었으면 안쪽 것마다 따로 봅니다.'),
          hint('한 그룹 안에 그린 것과 그룹에 넣지 않은 것은 서로 떨어진 덩이마다 따로 봅니다. 맞닿아 변을 함께 쓰는 판은 나눌 수 없어 한 덩이로 봅니다.'),
          hint('돌리거나 뒤집어 포개지고 재질까지 같은 것을 한 줄로 묶습니다. 0.1 mm보다 작은 차이는 같은 것으로 봅니다. 거울로만 맞는 것은 다른 부품입니다.'),
          hint('판이 아닌 것 가운데 단면이 네모이고 곧은 막대는 각재로 보아 판 뒤에 길이 × 단면으로 적습니다. 단면의 긴 변이 300 mm까지이고 길이가 그 1.5배 이상인 것만입니다. 폭이 두께의 1.5배 이상이거나 같은 두께의 판이 있는 것은 판으로 봅니다.'),
          hint('긴 쪽을 길이로 적습니다. 나뭇결 방향은 파일에 없으므로 재단하기 전에 확인하세요.'),
          hint('DXF에는 부품마다 하나씩 실제 크기로 줄지어 놓습니다. 재료를 아끼는 배치는 「원판에 앉히기」에서 합니다.'),
          hint('구멍은 도면층 HOLES에, 홈과 막힌 구멍은 깊이를 붙인 도면층(POCKET, 뒷면은 BACK)에 둡니다. 번호와 이름, 개수, 두께는 도면층 TEXT에 적습니다.'),
        ),
      );
  }

  /** 재단 배치 묶음을 펴고 접는다. 펴면 첫 칸으로 */
  private toggleNest(): void {
    this.nesting = !this.nesting;
    if (this.nesting) void this.wake();
    if (this.nesting) return this.toNest();
    this.nest.stop();
    this.host.show();
  }
  private toNest(): void {
    this.nesting = true;
    // 579차: 고른 부품에 각재가 있으면 자르기도 함께 편다
    if (this.recut.picks() && [...this.recut.picks()!.keys()].some((k) => this.list!.rows[k]!.bar)) this.barring = true;
    this.host.show();
    this.body?.querySelector<HTMLElement>('.nest-input')?.focus();
  }

  /** 595차: 고른 부품의 이름표로 */
  private toLabels(): void {
    this.labeling = true;
    void this.wake();
    this.host.show();
    this.body?.querySelector<HTMLElement>('.label-form .nest-input')?.focus();
  }

  /** 602차: 작업장에서 「각재 자르기」의 칸으로 */
  private toBars(): void {
    this.barring = false;
    this.toggleBars();
  }
  /** 579차: 각재 자르기 묶음을 펴고 접는다 */
  private toggleBars(): void {
    this.barring = !this.barring;
    this.host.show();
    if (this.barring) this.body?.querySelector<HTMLElement>('.bar-form .nest-input')?.focus();
  }

  /** 586차: 가공 합계를 펴고 접는다 */
  private toggleSums(): void {
    this.summing = !this.summing;
    // 접으면 다시 눌러 풀 줄이 없어진다
    if (!this.summing && this.works.now()) this.goWork(null);
    this.host.show();
    this.body?.querySelector<HTMLElement>('.plate-sums')?.focus({ preventScroll: true });
  }

  /** 571차: 이름표 묶음을 펴고 접는다 */
  private toggleLabels(): void {
    this.labeling = !this.labeling;
    if (this.labeling) void this.wake();
    this.host.show();
    if (this.labeling) this.body?.querySelector<HTMLElement>('.label-form .nest-input')?.focus();
  }

  /** 588차: 가공 도면 묶음을 펴고 접는다. 줄을 눌러 둔 채면 그 부품만 */
  private toggleDraws(): void {
    this.drawing = !this.drawing;
    if (this.drawing) this.draws.open(this.at);
    this.host.show();
    if (this.drawing) this.body?.querySelector<HTMLElement>('.draw-form .nest-input')?.focus();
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
        h('span', { class: 'cmp-what' }, `${noOf(l.rows, k)}`),
        h('span', { class: 'cmp-name', 'data-i18n-skip': '' }, ...mixNodes(names(r))),
        h('span', { class: 'count' }, `${fmtCount(r.count)}개`),
        h('small', { 'data-i18n-skip': '' }, ...mixNodes(joinMixed(plateDetails(r, this.d.units, this.edges.chosen, this.edges.cut(k))))),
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
    if (n) body.append(groupSection('부품', h('div', { class: 'cmp-list' }, hint('줄을 누르면 3D 보기에서 그 부품을 모두 강조합니다.'), l.rows.some((r) => r.bar) ? hint('각재의 여섯 면은 긴 쪽을 가로로, 앞쪽 면이 보이게 놓은 모양(DXF)에서 본 쪽입니다. 줄을 누르면 3D 보기의 첫째 각재에 앞쪽 면, 위쪽 면, 왼쪽 끝면이 어디인지 적습니다.') : null, l.rows.some((r) => r.works) ? hint('각재의 가공은 부재의 가장 바깥에서 잰 자리입니다. 구멍은 가운데까지, 홈은 가까운 벽까지이고, 길이 쪽은 왼쪽 끝에서 잽니다.') : null, l.rows.some((r) => !r.bar && r.bores) ? hint('옆면 구멍의 변과 끝은 긴 쪽을 가로로, 앞면이 보이게 놓은 모양(DXF)에서 본 쪽입니다. DXF에는 위에서 본 네모로 도면층 SIDE에 두고, 도면층 이름 끝에 앞면에서 구멍 가운데까지의 거리를 붙입니다.') : null, l.rows.some((r) => r.slots?.some((x) => !x.round)) ? hint('옆면 홈과 네모난 구멍도 긴 쪽을 가로로, 앞면이 보이게 놓은 모양(DXF)에서 본 쪽으로 적습니다. DXF에는 위에서 본 네모로 도면층 SLOT에 두고, 도면층 이름 끝에 앞면에서 홈의 가까운 벽까지의 거리와 폭(W)을 붙입니다.') : null, l.rows.some((r) => r.slots?.some((x) => x.round === true)) ? hint('끝이 둥근 홈(도미노 등)도 긴 쪽을 가로로, 앞면이 보이게 놓은 모양(DXF)에서 본 쪽으로 적고, 길이는 둥근 끝에서 끝까지입니다. DXF에는 위에서 본 네모로 도면층 OBLONG에 두고, 도면층 이름 끝에 앞면에서 홈의 가까운 벽까지의 거리와 폭(W)을 붙입니다.') : null, l.rows.some((r) => r.slots?.some((x) => x.round === 'end' && !x.tip)) ? hint('한쪽 끝만 둥근 홈(판의 끝에서 들어와 멈춘 것)도 긴 쪽을 가로로, 앞면이 보이게 놓은 모양(DXF)에서 본 쪽으로 적고, 길이는 판의 끝에서 둥근 끝까지입니다. DXF에는 위에서 본 네모로 도면층 HALFROUND에 두고, 도면층 이름 끝에 앞면에서 홈의 가까운 벽까지의 거리와 폭(W)을 붙입니다.') : null, l.rows.some((r) => r.slots?.some((x) => x.tip)) ? hint('두 끝이 막히고 한쪽만 둥근 홈의 길이는 곧은 끝에서 둥근 끝까지입니다. DXF에는 위에서 본 네모로 도면층 HALFROUND에 둡니다.') : null, l.rows.some((r) => r.slots?.some((x) => x.round === 'floor')) ? hint('바닥이 둥근 홈은 바닥이 반원이고, 깊이는 가장 깊은 데까지입니다. DXF에는 위에서 본 네모로 도면층 ROUNDBOTTOM에 둡니다.') : null, l.rows.some((r) => tieNote(r)) ? hint('서로 이어진 홈과 구멍(단이 진 홈, 모퉁이를 돌아 이어진 홈 등)은 저마다 옆면에서 곧게 판 것으로 나눠 적고 「이어짐」을 붙입니다. 깊이는 모두 옆면에서 잰 값이라, 적힌 것을 모두 파내면 모형과 같아집니다. DXF에도 저마다 따로 둡니다.') : null, l.rows.some((r) => r.carves?.some((x) => x.kind === 'tip') || r.bores?.some((x) => x.tip)) ? hint('끝이 뾰족한 구멍은 드릴의 곧은 데까지의 깊이와 뾰족한 끝까지의 깊이를 갈라 적습니다. 넓은 면의 것은 DXF 도면층 DRILL에 두고, 도면층 이름에 곧은 데까지의 깊이와 뾰족한 끝까지의 깊이(TIP)를 붙입니다.') : null, l.rows.some((r) => r.carves?.some((x) => x.kind === 'sink')) ? hint('접시 자리는 입구의 원을 DXF 도면층 SINK에 두고, 도면층 이름에 원뿔이 끝나는 깊이와 각도(A)를 붙입니다.') : null, l.rows.some((r) => r.carves?.some((x) => x.shape) || r.slots?.some((x) => x.shape)) ? hint('V홈·주먹장 홈·T홈의 폭은 입구의 폭입니다. 넓은 면의 것은 입구의 네모를 DXF 도면층 VEE·DOVETAIL·TSLOT에, 옆면의 것은 위에서 본 네모를 SLOTVEE·SLOTDOVETAIL·SLOTT에 둡니다.') : null, l.rows.some((r) => r.carves?.some(({ shape: x }) => x?.round || x?.met)) ? hint('끝이 둥글거나 서로 만난 V홈은 저마다 하나로 세고, 입구의 중심선에서 길이를 잽니다. 둥근 끝은 그 끝까지, 다른 홈과 만난 끝은 두 중심선이 만나는 점까지입니다. DXF에는 입구의 모양 그대로 도면층 VEE에 둡니다.') : null, l.rows.some((r) => r.carves?.some((x) => x.shape?.fold !== undefined)) ? hint('판을 끝에서 끝까지 가로지르고 남은 두께가 2 mm 이하인 V홈은 접는 선으로 봅니다. 중심선을 DXF 도면층 FOLD에도 둡니다. 자르는 선이 아니라 재단하고 홈을 판 뒤에 접는 자리입니다.') : null, ul, more)));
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

  private async saveDxf(): Promise<void> {
    const list = this.list!;
    const { unit } = list;
    let [{ blob }, size]: [Pick<MeshFile, 'blob'>, readonly number[]] = [this.file!, list.size];
    // 594차: 이어받은 번호는 워커가 모른다
    if (this.cut || this.edges.layers().length || list.rows.some((_, i) => noOf(list.rows, i) !== i + 1)) {
      if (this.saving) return;
      this.saving = true;
      const made = await this.tapedDxf(list);
      this.saving = false;
      if (!made) return;
      ({ blob, size } = made);
    }
    const name = nameOf(this.d.name, '-panels.dxf');
    downloadBlob(blob, name);
    const [w, t] = size.map((v) => fmtNum(v, unit === 'mm' ? 2 : 4));
    this.said = [[F(name)], [`실제 크기 ${w} × ${t} ${unit === 'in' ? 'in' : 'mm'} · ${formatBytes(blob.size)}`]];
    this.say();
    this.host.track('dxf');
    this.out();
  }

  /** 574차: 엣지로 고른 변을 더한 DXF. 조금씩 나눠 적고, 그사이 목록이 바뀌었으면 null */
  private async tapedDxf(list: PlateList): Promise<{ blob: Blob; size: readonly number[] } | null> {
    try {
      const steps = this.edges.dxf(this.shapes);
      while (this.list === list) {
        const end = performance.now() + SLICE;
        do {
          const r = steps.next();
          if (r.done) return { blob: new Blob([r.value.text], { type: MESH_MIME.dxf }), size: r.value.size };
        } while (performance.now() < end);
        await new Promise<void>((r) => setTimeout(r, 0));
      }
      return null;
    } catch (e) {
      console.error(e);
      this.said = [['DXF를 만들지 못했습니다.']];
      this.say();
      return null;
    }
  }

  private saveCsv(): void {
    const name = nameOf(this.d.name, '-panels.csv');
    save(platesCsv(this.edges.seen(this.list!), this.d.units, document.documentElement.lang, this.edges.chosen, this.edges), name);
    this.said = [[F(name)]];
    this.say();
    this.host.track('csv');
    this.out();
  }
}
