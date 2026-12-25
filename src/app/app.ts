/**
 * OpenCAD SketchUp 뷰어 앱: 제목 막대 → 보기 도구 막대 → 3D 보기 + 오른쪽 패널(좁으면 아래 시트) → 상태 막대.
 *
 * - 파일은 하나만 연다(새로 열면 바꾼다). 해석은 웹 워커(src/worker/parse.worker.ts)에서 하고 진행률을 덮개로 보인다.
 *   새 파일이 실패하면 열려 있던 문서는 그대로 둔다.
 * - 키: 캔버스에 초점이 있으면 뷰어가 F·1~7을 직접 받고, 초점이 단추 등 다른 곳이어도(입력 칸 제외) 창 캡처 단계에서
 *   같은 키를 뷰어로 보낸다. F7 = 격자, Ctrl/⌘+O = 열기, Esc = 취소 → 측정 점 지우기 → 측정 끄기 → 고른 것 지우기.
 * - 3D 고르기: 구성 나무에서 펼친 단계까지 들어가 고른다(Alt+누르기 = 가장 안쪽, 3D에서 두 번 누르기 = 한 단계 들어가기).
 * - 패널 가장자리를 끌어 폭(좁은 화면은 시트 높이)을 바꾼다. 좁은 화면에서 시트를 열고 닫아도 확대해 둔 보기는 지킨다.
 * - 자동 확인용으로 window.opencadApp에 상태를 둔다.
 */
// 코어 입구(Viewer3d — 그리기·고르기)는 문서를 열 때 나눠 받는다(core.ts). 여기서는 타입과 작은 모듈만 가져온다
import type { Pick3d, IndexRange, PickEvent, Projection, RenderMode, SectionAxis, ViewName, Viewer3d } from 'opencad-viewer3d';
import type { CameraState, ViewFrame } from 'opencad-viewer3d/camera';
// 장면 카메라 조각(scenecam.ts — 장면 카메라·세로 화면 맞춤·처음 카메라·장면 적용 계획·맞춰 보기·덧그림 층, 227차)은 코어 입구와 함께 받는다(sceneCamera —
// 뷰어는 코어를 받은 뒤에만 만들므로 뷰어가 있는 자리에서는 늘 있다)
import { FirstUse, annotating, chunkFailText, fileSections, isChunkLoadError, keyPicking, loadMeasure, loadRelease, loadViewerCore, pickListing, sceneCamera, sunLight } from './core';
import type { KeyPick } from './keypick';
import type { PickList } from './picklist';
// 큰 모형 놓기·문맥 잃음과 되찾음(release.ts)도 문서를 열 때 나눠 받는다 — 여기서는 형만
import type { ContextWatch, GraphicsState, RestoreRecord } from './release';
import { ParseClient } from './client';
// 글·치수 라벨은 코어 입구와 함께 받는다(core.ts annotating — 57차) — 여기서는 형만
import type { AnnotationLabels } from './annotations';
import type { ExportDialog, ExportContext } from './exporter';
import type { MeshDialog } from './exportmesh';
import { edgeGeometry } from './faces';
import { copyText } from './clipboard';
import { HISTORY_LIMIT, HISTORY_SETTLE_MS, ViewHistory } from './history';
import { beginOpen, showAnalyticsSettings, trackExport, type OpenAttempt } from 'opencad-site-kit/analytics';
import { isFramed } from 'opencad-site-kit/embed/app';
import type { WeChatLanguage } from 'opencad-site-kit/wechat';
// 측정 도구 자체(measure.ts·snap.ts)는 문서를 열 때 나눠 받는다(core.ts loadMeasure) — 여기서는 형과 작은 글·키 규칙만
import type { LockName, MeasureTool, MeasureToolResult } from './measure';
import { guideKeyFor, type GuideKey, type MeasureMode } from './measurehints';
import {
  activeSections,
  initialSections,
  type PageSection,
  openingPage,
  nextSlide,
  slideDurationMs,
  slideshowOrder,
  renderModeForStyle,
  SHADED_MODES,
  sectionFillOf,
  walkOptionsFor,
  sameSceneFit,
  stepPage,
  type SceneFit,
} from './pages';
import { DEFAULT_UNITS, formatAngle, formatLength, mmPerSceneUnit } from './units';
import type { Overlay } from './overlay';
import { cardName, cardRows, entityInfo } from './entity';
import { h, icon, putLive, reopenMenu } from './dom';
import {
  canHideNode,
  canHideSelection,
  createDoc,
  faceOrEdgeSelection,
  hiddenSelection,
  tagColors,
  partBox,
  partOfPick,
  selectedDefinitionNodes,
  docLabel,
  hiddenNodeRanges,
  isBigScene,
  itemVisible,
  nodeHiddenByUser,
  nodeSelection,
  pickDeepest,
  revealGhostRanges,
  revealHiddenRanges,
  revealNodesFor,
  styleHidden,
  selectedNode,
  selectionForPick,
  selectionIds,
  selectionRanges,
  selectionSegments,
  selectionParts,
  selectionText,
  selectionEntity,
  measureAxes,
  measureLine,
  measureText,
  pushMeasure,
  nodeHiddenForLabels,
  annotationShown,
  folderHidden,
  tagHidden,
  unitSummary,
  type Selection,
  type SkpDoc,
} from './doc';
import { SKP_ACCEPT, baseName, downloadName, fmtCount, formatBytes, formatMs, rgbCss } from './format';
import type { AnnotationMarks } from './dimmarks';
import { HELD_CALM_MS, charKeyOutside, composing, inList, inModal, isEditableTarget, isViewKey, keyAction, latinKeyEvent, loadCharKeysAnywhere, menuKey, onceKey, sceneRowKey, storeCharKeysAnywhere } from './keys';
import { parseLaunch, urlName, type LaunchRequest } from './launch';
import { askOpenAddress, confirmRemoteOpen, remoteFailText } from './openurl';
import { openUrlFinalAllowed, openUrlInit, openUrlLink } from 'opencad-site-kit/open-url';
import {
  PANEL_WIDTH_DEFAULT,
  PANEL_WIDTH_MIN,
  PANEL_WIDTH_STEPS,
  SHEET_DEFAULT,
  SHEET_STEPS,
  clampPanelWidth,
  clampSheetFraction,
  nextSize,
  readLayout,
  storeLayout,
  type StoredLayout,
} from './layout';
import { Panel, loadFailText, offlineText, reloadButton, retryButton, type PanelHost } from './panel';
import { RecentStore, canKeepRecent, nameOfRecentId, recentNextChange, recentTimeText, type RecentEntry } from './recent';
import { sceneHasGeometry, type ParseResult } from './protocol';
import { deviceHints, textureLimitsFor, type TextureLimits } from './texlimits';
import { THEME_CHOICES, applyThemeChoice, readStoredTheme, resolveTheme, storeTheme, systemPrefersDark, themeChoiceOf, type ThemeChoice, type ThemeName } from './theme';
import { childrenOf, isAncestor, isSplit, nodeBox, nodePath, normalizeRanges, type PickMode } from './tree';
import { cssHex, isLightBackground, loadFileBackground, safeStorage, skyBackground, storeFileBackground, styleBackground, viewerTheme } from './backdrop';
import type { BackgroundOptions, Rgba } from 'opencad-viewer3d';
import { DEFAULT_EDGE_COLOR, LineContrast, edgeLooks, lineColorOverrides, viewBackground } from './linecontrast';
import { closeOutside, closeWatch, disclose, focusIfLost, focusSpot, keepBarFocus, keepRowFocus, leaveDisabled, listKeys, listRows, menuTab, refocus, setRange, toolbarKeys } from './kbd';
import type { Rgb, SkpEdgeColorMode, SkpShadowMeta, SkpStyleMeta } from '../meta';
import { WalkStick } from './joystick';
import { Vcb, vcbStartKey, type VcbKind } from './vcb';
import type { PartRow } from './parts';
import { FlashNote, barShown, noticeFree, sayShown } from './flash';
import { errorParts, frameNodes, mixNodes, statusTitle, uiName, uiReady, uiText } from './i18n';
import { bidiEdges, fileText, isAppName, isolateText, mix, plainText, type FileText, type Mixed } from './filetext';

export const APP_TITLE = 'OpenCAD SketchUp 뷰어';
const TOOLS_URL = 'https://gyutae-kim.github.io/opencad';
const REPO_URL = 'https://github.com/GyuTae-Kim/opencad-skp';
/** 이보다 좁으면 패널이 아래 시트가 된다(styles.css와 같은 값) */
export const NARROW_WIDTH = 760;
const NARROW_MQ = `(max-width: ${NARROW_WIDTH - 0.02}px)`;
/** 미디어 질의(matchMedia가 없는 환경이면 null) */
const media = (q: string): MediaQueryList | null => (typeof matchMedia === 'function' ? matchMedia(q) : null);
/**
 * 532차: 사용자가 X·Y·Z로 둔 축 단면(없으면 null). 파일 단면이 켜져 있으면 null — 코어는 축 방향 평면(SketchUp 단면은 흔히 면에 붙여 축 방향)도
 * 축 단면(axis)으로 알려, 파일 단면을 켜면 그 축 단추·단면 메뉴 항목이 눌린 채 보였고 그 단추를 누르면 끄지 않고 파일 단면을 축 단면으로 바꿨다
 */
const axisSectionOf = (d: SkpDoc | null, v: Viewer3d | null): SectionAxis | null => (d?.fileSections.length ? null : (v?.section?.axis ?? null));
/** 280차(WCAG 3.3.7 중복 입력): 지금 축 단면의 위치·뒤집기를 문서에 적는다 — 끄거나 다른 축·파일 단면으로 바꾸기 전에(그 축을 다시 켜면 그대로, 새 문서는 새로). 532차: 파일 단면은 적지 않는다 */
const keepAxisSection = (d: SkpDoc, v: Viewer3d): void => {
  const s = v.section;
  const axis = axisSectionOf(d, v);
  if (s && axis) (d.axisSections ??= {})[axis] = { t: s.t, flip: s.flip };
};
/** 뷰 큐브 한 변(CSS 화소): 넓은 화면 · 좁은 화면 */
export const VIEW_CUBE_WIDE = 112;
export const VIEW_CUBE_NARROW = 76;
/**
 * 499차(WCAG 2.2.1 A — 리드 결정 12-11, STEP 503 꼴): 지운 최근 문서를 되살리는 길은 그 알림의 「되돌리기」뿐이라 「20 Hour Exception」(20시간 넘음)으로 24시간 둔다
 * (setTimeout 한도 2^31 − 1 ms 안). 전에는 10초 — 올림·초점·숨은 탭 동안 멈춤은 끄기·고치기·늘이기 어느 것도 아니었다
 */
const RECENT_UNDO_MS = 24 * 60 * 60 * 1000;

const RENDER_MODES: [RenderMode, string, string][] = [
  ['shaded', '음영', 'shaded'],
  ['shadedEdges', '음영+모서리', 'shadedEdges'],
  ['noTexture', '무늬 없음', 'noTexture'],
  ['monochrome', '단색', 'monochrome'],
  ['hiddenLine', '숨은 선', 'hiddenLine'],
  ['wireframe', '와이어프레임', 'wireframe'],
  ['xray', 'X-ray', 'xray'],
];

type NoticeKind = 'error' | 'warn' | 'info';
/** 떠 있는 알림(제목·글은 섞은 글 — 파일 이름은 파일 글 자리, 53차) */
interface NoticeState {
  kind: NoticeKind;
  title: Mixed;
  text: Mixed;
  /** 가벼운 글(159차 — showNotice light: 복사 결과·2점 투시 거절·문맥 잃음·되찾는 중 안내)이면 다음 가벼운 글이 바꿔 띄운다 */
  light: boolean;
  /** 499차: 이 알림이 닫히거나 덮일 때 거둘 것(최근 문서 되돌리기 — 단추를 떼고 시계를 거둬 쥔 바이트를 놓음) */
  drop?: () => void;
}

/** window.opencadApp.state() 꼴 */
export interface AppSnapshot {
  ready: boolean;
  busy: boolean;
  /** 문서를 열고 장면을 뷰어에 올렸는지 */
  parsed: boolean;
  docName: string | null;
  version: string | null;
  units: string | null;
  faces: number | null;
  edges: number | null;
  triangles: number | null;
  warnings: number;
  /** 3D 뷰어 코어가 빼거나 고쳐 그린 깨진 입력 수(코어 0.50.0 sceneIssues — 54차) */
  sceneIssues: number;
  tags: number;
  materials: number;
  outline: number;
  notice: { kind: NoticeKind; title: string; text: string } | null;
  theme: ThemeName;
  panelOpen: boolean;
  renderMode: RenderMode;
  projection: Projection;
  selection: string;
  /** 테마 고르기(시스템·밝게·어둡게) */
  themeChoice: ThemeChoice;
  measuring: boolean;
  /** 나무 노드 수(없으면 0) · 펼친 노드 수 · 3D 고르기 방식 */
  treeNodes: number;
  expanded: number;
  pickMode: PickMode;
  showSoft: boolean;
  showHidden: boolean;
  showHiddenObjects: boolean;
  /** 꾸러미 안 그림 수(모형·무늬·컴포넌트·장면) */
  images: number;
  /** 패널 폭(px) · 시트 높이 비율 */
  panelWidth: number;
  sheet: number;
  /** 단면(꺼져 있으면 null). axis는 X·Y·Z로 둔 축 단면 — 파일 단면이 켜져 있으면 평면이 축 방향이어도 null(도구 막대 단추와 같음 — 533차) */
  section: { axis: SectionAxis | null; t: number; flip: boolean } | null;
  /** 지금 카메라(뷰어가 없으면 null) */
  camera: CameraState | null;
  /** 장면 수 · 고른 장면 차례(없으면 null) · 적용한 파일 단면 차례 */
  pages: number;
  page: number | null;
  fileSection: number | null;
  /** 적용한 파일 단면 모두 · 코어 단면 평면 수 */
  fileSections: number[];
  sectionPlanes: number;
  /** 숨긴 태그(실제 숨김) · 숨긴 나무 노드 수 · 글·치수 라벨 수(그린 것) */
  hiddenTags: string[];
  hiddenNodes: number;
  labels: number;
  /** 형상에 가려 숨긴 라벨 수(카메라가 멈춘 뒤 판정) */
  labelsOccluded: number;
  /** 측정 도구(줄자·각도기, 꺼져 있으면 null) */
  measureMode: MeasureMode | null;
  /** 측정 도구 조각을 처음 켤 때 받는 중이면 켜려는 도구(아니면 null) */
  measureLoading: MeasureMode | null;
  /** 측정값 칸·안내 두기로 찍은 안내점 수 */
  measureGuides: number;
  /** 측정값 칸·안내 두기로 둔 안내선 수 */
  measureGuideLines: number;
  /** 잠근 방향(축·나란히·수직, 없으면 null) */
  measureLock: LockName | null;
  /** 안내 두기(누르기로 안내점·안내선)를 켰는지 */
  measureGuideMode: boolean;
  /** 고른 안내(하나일 때 안내점·안내선, 없거나 여럿이면 null)와 고른 수, 숨긴 안내 수, 측정값 칸의 지우기 단추가 보이는지 */
  measureGuideSelected: 'point' | 'line' | null;
  measureGuidePicked: number;
  measureGuidesHidden: number;
  measureGuideDelete: boolean;
  /** 측정값 칸이 보이는지·지금 글·측정 띠 안에 있는지·받는 값(길이·각도) */
  vcb: { shown: boolean; value: string; inBand: boolean; kind: VcbKind };
  /** 고른 것의 종류(outline·node·material·item·face·edge, 없으면 null) */
  selectionKind: Selection['kind'] | null;
  /** 장면 재생 중인지 */
  slideshow: boolean;
  /** 파일·장면 스타일 배경 색 쓰기(사용자 설정)와 지금 3D 배경(파일 색이면 #rrggbb, 앱 테마면 null) */
  fileBackground: boolean;
  background: string | null;
  /** 배경에 묻혀 테마 선 색으로 바꿔 그리는 선·점 묶음 수 */
  lineContrast: number;
  /** 잘린 면 채우기(닫힌 입체) */
  sectionFill: boolean;
  /** 하늘·지면 바탕을 그리는지 */
  sky: boolean;
  /** 그림자·안개를 켰는지, 해 조명을 쓰는지, 지금 해 고도·방위(도) */
  shadows: boolean;
  fog: boolean;
  lit: boolean;
  /** 코어에 건 주변 가림(꺼져 있으면 null, 켰으면 움직이는 동안 'off'·'keep' — 54차) */
  ambientOcclusion: 'off' | 'keep' | null;
  /** 걷는 중인지·코어 조작 방식·세로 시야각(도)·2점 투시·카메라 띠·조이스틱이 보이는지 */
  walking: boolean;
  navigation: 'orbit' | 'walk';
  fov: number | null;
  twoPoint: boolean;
  camBar: boolean;
  joystick: boolean;
  sun: { elevation: number; azimuth: number } | null;
  /** 외곽선·태그 색으로 칠하기 */
  profiles: boolean;
  /** 뒤 모서리(숨은 선 방식의 점선) */
  backEdges: boolean;
  colorByTag: boolean;
  /**
   * 그래픽 문맥(ok·lost·restoring 되찾고 다시 올리는 중 — 코어 끝 알림까지·partial 다시 손질하지 못함), 지금 문서를 놓아 올렸는지(큰 모형 — 푼 무늬 그림),
   * 마지막으로 놓은 것을 다시 준 기록(release.ts)
   */
  graphics: GraphicsState;
  released: boolean;
  restore: RestoreRecord | null;
}

interface Els {
  sceneTabs: HTMLElement;
  docName: HTMLElement;
  themeBtn: HTMLButtonElement;
  toolbar: HTMLElement;
  viewBtn: HTMLButtonElement;
  projBtns: Map<Projection, HTMLButtonElement>;
  modeBtns: Map<RenderMode, HTMLButtonElement>;
  gridBtn: HTMLButtonElement;
  bgBtn: HTMLButtonElement;
  cubeBtn: HTMLButtonElement;
  axesBtn: HTMLButtonElement;
  measureBtn: HTMLButtonElement;
  protractorBtn: HTMLButtonElement;
  backBtn: HTMLButtonElement;
  fwdBtn: HTMLButtonElement;
  panelBtn: HTMLButtonElement;
  secBtns: Map<SectionAxis | 'off', HTMLButtonElement>;
  secRange: HTMLInputElement;
  secFlip: HTMLButtonElement;
  secFill: HTMLButtonElement;
  workspace: HTMLElement;
  viewHost: HTMLElement;
  start: HTMLElement;
  notice: HTMLElement;
  busy: HTMLElement;
  busyTitle: HTMLElement;
  busyBar: HTMLElement;
  busyStage: HTMLElement;
  /** 491차: 덮개의 「취소」 단추(큰 모형을 나눠 올리는 단계에서는 「닫기」 — setBusy) */
  busyCancel: HTMLElement;
  stMain: HTMLElement;
  stWarn: HTMLButtonElement;
  stSel: HTMLElement;
  dropCover: HTMLElement;
  fileInput: HTMLInputElement;
  resizer: HTMLElement;
  secMenuBtn: HTMLButtonElement;
  secBadge: HTMLElement;
  moreBtn: HTMLButtonElement;
  measureBar: HTMLElement;
  measureText: HTMLElement;
  measureClear: HTMLButtonElement;
  measureCopy: HTMLButtonElement;
  measureLock: HTMLButtonElement;
  measureGuide: HTMLButtonElement;
  measureLogBtn: HTMLButtonElement;
  measureLog: HTMLElement;
  measureFlash: HTMLElement;
  updateBar: HTMLElement;
  selBar: HTMLElement;
  selText: HTMLElement;
  selPart: HTMLButtonElement;
  selMore: HTMLButtonElement;
  camBar: HTMLElement;
  camText: HTMLElement;
  fovRange: HTMLInputElement;
  fovValue: HTMLElement;
  walkBtn: HTMLButtonElement;
  twoPointBtn: HTMLButtonElement;
  gravityBtn: HTMLButtonElement;
  collideBtn: HTMLButtonElement;
}

interface MenuItem {
  label: string;
  icon?: string;
  kbd?: string;
  /** 고르기 표시(undefined면 표시 없는 명령) */
  checked?: boolean;
  /** 켜고 끄는 항목(menuitemcheckbox) — 아니면 하나 고르기(menuitemradio) */
  toggle?: boolean;
  disabled?: boolean;
  /** 앞에 구분선 */
  sep?: boolean;
  run: () => void;
}

export class SkpViewerApp implements PanelHost {
  private readonly root: HTMLElement;
  // 332차: 보기 설정 메뉴 항목(장면 카메라 조각 moreMenu)이 시야각 칸·걷기 단추와 아래 상태들을 읽는다 — private이 아님(타입만, 내보내는 JS 그대로)
  els!: Els;
  // 318차: 표준 뷰 메뉴 항목(장면 카메라 조각 viewMenu)이 읽는다 — private이 아님(타입만, 내보내는 JS 그대로)
  viewer: Viewer3d | null = null;
  private doc: SkpDoc | null = null;
  private readonly client = new ParseClient();
  /** 무늬 그림 한도(기기마다 — 뷰어와 해석 워커가 같은 값을 쓴다) */
  private readonly texLimits: TextureLimits = textureLimitsFor(deviceHints());
  private readonly panel: Panel;
  private panelOpen: boolean;
  private readonly narrowQuery = media(NARROW_MQ);
  /**
   * 휴대폰: 좁은 화면이거나 손가락 기기의 낮은 가로 화면(폭은 760px을 넘을 수 있다).
   * 한 줄 도구 막대(styles.css)·작은 뷰 큐브·처음엔 닫힌 패널로 3D 보기 자리를 지킨다
   */
  private readonly phoneQuery = media(`${NARROW_MQ}, (pointer: coarse) and (max-height: 499.98px)`);
  /** 손가락이 주인 기기(휴대폰·태블릿): 측정 안내·파일 고르기를 맞춘다 */
  private readonly coarseQuery = media('(pointer: coarse)');
  /** 측정 띠를 쓰는 화면(styles.css .measure-bar와 같은 조건): 측정값 칸을 띠 안 둘째 줄로 옮긴다 */
  private readonly bandQuery = media(`${NARROW_MQ}, (pointer: coarse)`);
  /** 측정값 칸(VCB): 줄자 길이·각도기 각도를 보이고 쳐서 넣는다 */
  private vcb!: Vcb;
  projection: Projection = 'perspective';
  renderMode: RenderMode = 'shadedEdges';
  private theme: ThemeName;
  /** 기억한 테마(null = 시스템 설정 따르기) */
  private themeStored: ThemeName | null;
  private layout: StoredLayout;
  /** 3D 보기를 사용자가 직접 돌리거나 옮기거나 확대했는지(전체 보기·표준 뷰를 하면 false — 318차: 표준 뷰 메뉴 확대·축소가 true로, private이 아님) */
  userMoved = false;
  /** 구간을 숨겨 둔 항목 id(다음에 바뀌면 풀려고)와 지금 숨긴 구간(항목 차례 → 구간) */
  private rangedIds = new Set<string>();
  /** 그림 저장 창(처음 열 때 조각을 받아 만든다 — 44차, 첫 화면 JS에서 뺐다)·받는 중인지·창을 붙일 3D 보기 자리 */
  private exportDialog: ExportDialog | null = null;
  private exportLoading = false;
  /** 559차: 3D 파일 저장 창(처음 열 때 조각을 받아 만든다) */
  private meshDialog: MeshDialog | null = null;
  /** 유입 ④-2: 공유용 HTML을 만드는 중(조각 받기·압축 — 거듭 누름은 버린다) */
  private shareSaving = false;
  /** 유입 ⑤: 처음 화면 카드(위챗 알림 띠 자리)·위챗 안에서만 받은 공용 위챗 모듈·놓은 띠(닫으면 떼어짐) */
  private startCard: HTMLElement | null = null;
  private weChat: typeof import('opencad-site-kit/wechat') | null = null;
  private weChatBar: HTMLElement | null = null;
  private stageEl: HTMLElement | null = null;
  /** 최근 측정(새것이 앞)·측정 띠 알림 */
  private measureLog: MeasureToolResult[] = [];
  private measureNote: FlashNote | null = null;
  /** 곡선(묶음 차례#곡선 번호) → 중심(측정 "중심" 추정, 문서마다) */
  private curveCenters = new Map<string, [number, number, number] | null>();
  /** 파일·장면 스타일 배경 쓰기(사용자 설정)와 지금 스타일의 배경 색 */
  fileBg = loadFileBackground(safeStorage());
  /** 178차: 한 글자 단축키(F·1~7·T·?·걷기·측정값 칸 숫자)를 3D 보기 밖 초점에서도 받기(앱 설정 — 기억, 기본 켬 = 177차까지와 같음) */
  private charKeysAnywhere = loadCharKeysAnywhere(safeStorage());
  private styleBg: Rgb | null = null;
  /** 스타일의 하늘·지면(코어 하늘·땅 기울기 바탕, 없으면 null) */
  private styleSky: BackgroundOptions | null = null;
  /** 지금 스타일의 모서리 색(모형 스타일, 장면을 고르면 그 장면 스타일 — 모형 모서리 묶음에 건다) */
  private styleEdge: Rgb | null = null;
  /** 지금 스타일의 모서리 색 방식(재질별·축별, 모두 같게면 null) — 모서리 묶음의 정점 색(doc.edgeColoring)을 보일지 정한다 */
  private styleEdgeMode: SkpEdgeColorMode | null = null;
  /** 배경에 묻히는 선 색 바꾸기(와이어프레임·숨은 선·X-ray, linecontrast.ts) */
  private readonly lineContrast = new LineContrast();
  private hiddenRanges = new Map<number, IndexRange[]>();
  /** 나눠 올리기가 끝나면 부를 것(새 문서로 바뀌면 바로 부른다) */
  private uploadDone: (() => void) | null = null;
  /** 앱이 시작한 카메라 움직임(코어 flyTo — 54차)의 차례 번호(끊긴 앞 움직임의 끝 알림을 거른다)와 옮기는 중인지 */
  private flight = 0;
  private flying = false;
  /** 장면으로 옮기는 중이면 떠난 카메라의 시야각과 맞춤을 뺀 시야각(554차 — 멈추면 pausedFit으로 사이의 맞춤을 만든다) */
  private flightFrom: { fovY: number; base: number } | null = null;
  /** 옮기는 중인 카메라 움직임이 끝나면 부를 것(그만둘 때도 부른다 — 보기 기록이 '옮기는 중'에 머물지 않게). 끝 자리에 닿았는지를 준다(540차) */
  private camAnimDone: ((reached: boolean) => void) | null = null;
  /** 장면 카메라를 지금 3D 보기 종횡비에 맞춘 상태(세로 화면이면 장면의 가로 범위를 지키게 넓힘 — 휴대폰을 돌리면 다시 맞춘다) */
  private sceneFit: SceneFit | null = null;
  /** 장면 전환 중에 화면을 돌렸으면 전환이 끝난 뒤 다시 맞춘다 */
  private refitLater = false;
  /** 3D 위 덧그림 층(문자·치수 라벨, 측정 표시) */
  private overlay: Overlay | null = null;
  /** 문자·치수 라벨 */
  private labels: AnnotationLabels | null = null;
  /** 치수·지시선 끝 표시(화면 크기, dimmarks.ts) */
  private marks: AnnotationMarks | null = null;
  /** 선 색 대비로 바꾼 주석·모서리 선 색(id → 색) — 끝 표시도 같은 색 */
  private lineColorWant: ReadonlyMap<string, Rgba> = new Map();
  /** 줄자·각도기(코어 두 점 측정 대신). 조각을 받으면 만든다(ensureMeasureTool). 키보드 점 찍기(keypick.ts KeyPickApp — 59차)가 읽는다 */
  measureTool: MeasureTool | null = null;
  /** 3D 보기 키보드 고르기(keypick.ts — 56차): 고르기 도구에서 켜고, 줄자·각도기에서는 Enter로 켜는 점 찍기(59차 — refreshToolbar) */
  private keyPick: KeyPick | null = null;
  /** 3D 보기 겹친 것 고르기 목록(picklist.ts — 57차, 오른쪽 단추·길게 누르기·Shift+F10): 키보드 고르기와 같이 고르기 도구일 때만 켠다 */
  private pickList: PickList | null = null;
  /** 지금 문서의 파일 내용 지문(SHA-256 — 측정 도구가 그 파일의 안내를 기억·되살리는 열쇠, openBlob) */
  private docPrint: Promise<ArrayBuffer | null> | null = null;
  /** 287차: 지금 문서의 지문 버리기(해석 손님 dropPrint — 지문을 받을 때까지만 쥔다). 다음 문서를 화면에 올리면 부른다(openBlob) */
  private dropPrint: (() => void) | null = null;
  /** 그래픽 문맥 잃음·되찾음 안내와 놓은 것 다시 주기(release.ts — 조각을 받으면 뷰어마다 하나), 그 안내로 띄운 알림 */
  private ctxWatch: ContextWatch | null = null;
  private ctxNotice: NoticeState | null = null;
  /** 229차: 떠 있는 다시 시도 알림의 열쇠(다른 길로 받으면 loadDone이 닫는다 — 없으면 ''), 다시 시도를 누른 뒤 아직 받지 못한 열쇠(또 받지 못하면 새로 고침) */
  private failKey = '';
  private readonly retried = new Set<string>();
  /** 측정 도구를 받기 전에 켰을 때: 받는 동안 마지막으로 누른 도구를 받은 뒤에 켠다(다시 누르면 거둔다, 받지 못하면 알린다) */
  private readonly measureFirstUse = new FirstUse<MeasureMode>(
    () => this.ensureMeasureTool(),
    (want, error) => this.measureArrived(want, error),
  );
  /** 안내 두기를 켜고 끄는 키(SketchUp처럼 Windows·Linux는 Ctrl, Mac은 Option) */
  private readonly guideKey: GuideKey = guideKeyFor(
    typeof navigator === 'undefined' ? '' : ((navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ?? navigator.platform),
  );
  /** 측정 도구 안내 글(상태 막대·패널 아래 띠) */
  measureHint: string | null = null;
  /** 이전·다음 보기 기록(칸마다 그때의 장면 맞춤 — 되돌릴 때 지금 화면 방향에 다시 맞춘다) */
  readonly history = new ViewHistory<SceneFit>(HISTORY_LIMIT, sameSceneFit, (f) => f?.scale ?? 1);
  private historyTimer = 0;
  /** 분리해서 보기 중인지(다시 누르면 모두 보이기) */
  private isolatedOn = false;
  /** 555차: 분리하며 새로 숨긴 나무 노드·윗단계 줄(「분리 풀기」는 이것만 다시 보인다) */
  private isolateHid: [number[], number[]] = [[], []];
  /** 508차: 파일에서 숨긴 것을 분리하느라 켠 보기(분리를 끝내면 도로 끈다): 1 숨긴 형상 + 2 숨긴 개체(552차) */
  private ghostOn = 0;
  /** 최초 HTML의 시작 페이지 안내 절(mount가 뿌리를 비우기 전에 떼어 둔다 — 없으면 null) */
  private staticGuide: HTMLElement | null = null;
  private openSeq = 0;
  /** 484차: 예제 열기(openSample)의 열기 차례 — setDoc이 지금 차례와 견줘 예제가 아닌 문서면 주소의 ?sample을 뺀다 */
  private sampleSeq = 0;
  /** 273차: 주소 파일 받기를 끊는 것(openUrl — setBusy가 끊는다) */
  private urlAbort: AbortController | null = null;
  private busy = false;
  /** 290차: 여는 중 덮개가 떠 있는 동안 뒤로 버튼을 받는 것(거두는 함수 — setBusy) */
  private busyBack: (() => void) | null = null;
  /** 여는 중 덮개 제목(섞은 글 — 언어를 바꾸면 다시 그린다) */
  private busyHead: Mixed = [];
  /** 353차: 여는 중 덮개의 지금 진행(0~1, 모름이면 음수)과 넣은 단계 글(원문 — 같은 글을 다시 넣지 않게) */
  private busyAt = 0;
  private busyText = '';
  private ready = false;
  private notice: NoticeState | null = null;
  private menu: HTMLElement | null = null;
  private dragDepth = 0;
  /** 3D 보기를 마지막으로 뗀 자리(화면 좌표)와 때 — 코어 onPick에 자리가 없어 고르기 도구가 안내를 고를 때 쓴다 */
  private lastUp: { x: number; y: number; t: number } | null = null;
  /** 최근 문서(이 브라우저의 IndexedDB에만) — 시작 화면 카드 */
  private readonly recent = new RecentStore();
  private readonly recentCard = h('section', { class: 'recent', 'aria-labelledby': 'recent-title', hidden: true });
  // 320차: 글머리표를 지운 목록(styles.css list-style: none)은 WebKit·VoiceOver가 목록 뜻을 빼 줄 수·차례가 들리지 않았다 — 역할을 밝힌다(WCAG 1.3.1)
  private readonly recentList = h('ul', { class: 'recent-list', role: 'list' });
  /** 최근 문서 줄 열기 단추 id 차례(316차 — ✕의 설명) */
  private recentSeq = 0;
  /** 382차: 그린 줄마다 [시각 글 칸, 줄 시각, 쓴 글]과 그 글이 다음에 바뀔 때 고쳐 쓰는 시계(tickRecent) */
  private recentTimes: [HTMLElement, number, string][] = [];
  private recentClock?: ReturnType<typeof setTimeout>;

  constructor(root: HTMLElement) {
    this.root = root;
    this.themeStored = readStoredTheme();
    this.theme = resolveTheme(this.themeStored, systemPrefersDark());
    this.layout = readLayout();
    this.panelOpen = !this.phoneQuery?.matches;
    this.panel = new Panel(this);
  }

  // ───────────────────────── 틀 ─────────────────────────

  mount(): void {
    // 언어를 바꾸면 뷰 큐브 글을 다시 그리고, 측정 툴팁(측정 도구가 옮겨 넣어 번역층이 건너뜀 — uiText)도 새 언어로 다시 그린다.
    // 열린 도구 막대 메뉴(같은 까닭으로 번역층이 건너뜀)는 그 단추로 다시 열어 새 언어로(32차 — 닫을 때까지 앞 언어였다)
    this.root.addEventListener('languagechange', (ev) => {
      // 229차: 그 언어 사전을 받았다(다시 시도·언어 메뉴 — 자세히는 언어 코드): 다시 시도 셈을 지우고 떠 있는 그 사전의 실패 알림을 닫는다
      this.loadDone((ev as CustomEvent<string>).detail);
      this.fitToolbar();
      this.refreshCamBar();
      if (this.viewer) this.viewer.setViewCubeSize(this.viewer.viewCubeSize);
      this.keyPick?.relocalize();
      // 열린 겹친 것 목록은 앞 언어로 옮겨 넣은 글이라 닫는다(다시 열면 새 언어)
      this.pickList?.close();
      this.overlay?.invalidate();
      // 파일 글을 끼워 앱이 옮겨 넣은 글(패널 줄의 도움말·상태 줄의 고른 것 — 번역층이 건너뜀, 52차)도 새 언어로
      this.panel.rerender();
      this.refreshStatus();
      // 장면 탭의 이름 없는 장면 글(149차 — 탭은 번역층이 건너뜀)
      if (this.doc?.pages.some((p) => p.unnamed)) this.renderSceneTabs();
      // 유입 ⑤: 위챗 알림 띠도 새 언어로(공용 모듈 글 — 번역층이 건너뜀)
      this.placeWeChat();
      // 떠 있는 알림의 제목·글도(파일 이름을 끼워 옮겨 넣은 글 — 53차)
      this.noticeText();
      // 여는 중 덮개 제목도(214차 — 번역층이 서기 전에 주소로 연 예제·파일의 제목이 다음 단계까지 한국어로 남았다)
      if (this.busy) this.els.busyTitle.replaceChildren(...mixNodes(this.busyHead));
      const menu = this.menu;
      const btn = this.menuBtn;
      if (menu && btn)
        reopenMenu(menu, () => {
          this.closeMenu();
          btn.click();
          return this.menu;
        });
    });
    // 시작 페이지 안내(site/start-guide.html): 빌드가 최초 HTML에 넣은 절을 뿌리를 비우기 전에 떼어 두고 시작 화면 카드로 옮긴다(buildStart)
    this.staticGuide = document.getElementById('start-guide');
    this.staticGuide?.remove();
    this.root.innerHTML = '';
    this.root.className = 'app';
    this.applyTheme();

    // named: 화면 읽기 이름을 보이는 글로(173차 — 풀이 글이 이름이면 보이는 글을 품지 않아 같은 기능의 처음 화면 버튼·메뉴·창과 이름이 달랐다. 풀이는 title로 남는다)
    const tbtn = (label: string, ico: string, title: string, run: () => void, cls = '', named = false): HTMLButtonElement => {
      const b = h('button', { class: `tbtn ${cls}`.trim(), title, 'aria-label': named ? label : title, html: `${icon(ico)}<span class="lbl">${label}</span>` });
      b.addEventListener('click', run);
      return b;
    };
    const link = (label: string, ico: string, href: string, title: string, cls = ''): HTMLAnchorElement =>
      h('a', { class: `tbtn ${cls}`.trim(), href, target: '_blank', rel: 'noopener noreferrer', title, 'aria-label': title, html: `${icon(ico)}<span class="lbl">${label}</span>` });

    // 제목 막대
    // 279차: 문서 이름(파일 글)은 브라우저 쪽 번역도 옮기지 않게(번역층은 .docname을 건너뜀)
    const docName = h('span', { class: 'docname', translate: 'no' });
    const themeBtn = tbtn('테마', 'moon', '', () => this.toggleThemeMenu(), 'icon-only');
    themeBtn.setAttribute('aria-haspopup', 'menu');
    themeBtn.setAttribute('aria-expanded', 'false');
    // 323차(WCAG 2.4.1 블록 건너뛰기 — G1): 쪽 첫 Tab 칸. 영역(182차)은 화면 낭독기 길뿐이라 키보드만 쓰는 사람은 제목 막대·도구 막대를 다 지났다(넓은 화면 문서 — 본문 첫 칸까지 Tab 32번).
    // 누르면 주소 그대로(# 이동을 막음) 본문 첫 칸으로 — 여는 중 「취소」, 처음 화면 「파일 열기」, 문서면 장면 재생(장면이 있을 때)·3D 보기 가운데 보이는 첫 칸.
    // 초점이 없을 때는 1화소 자름(styles.css — 보이는 화면·마우스 그대로)
    const skip = h('a', { class: 'skip-link', href: '#' }, '본문으로 건너뛰기');
    skip.addEventListener('click', (e) => {
      e.preventDefault();
      [cancelBtn, start.querySelector('button'), sceneTabs.querySelector('button'), this.viewer?.canvas].find((el) => el && !el.closest('[hidden]'))?.focus();
    });
    // 제목 막대(banner)가 바로 뒤 형제인 보기 도구 막대를 품는다(182차 — role=toolbar는 랜드마크가 아니라 도구 막대만 랜드마크 밖이었다, WCAG 1.3.1·2.4.1. DOM·모양·Tab 차례 그대로)
    const title = h(
      'header',
      { class: 'titlebar', 'aria-owns': 'view-tools' },
      skip,
      h('a', { class: 'brand', href: './', title: `${APP_TITLE} 처음 화면` }, h('span', { class: 'logo', html: icon('logo', 22) }), h('span', { class: 'brand-text' }, h('b', {}, 'OpenCAD'), h('span', { class: 'brand-sub' }, ' SketchUp 뷰어'))),
      docName,
      h('span', { class: 'spacer' }),
      tbtn('열기', 'open', 'SketchUp 파일 열기 (.skp)', () => this.chooseFile(), 'primary'),
      tbtn('예제 열기', 'sample', '예제 모형 열기(브라우저에서 만든 집 모형)', () => void this.openSample(), '', true),
      themeBtn,
      link('OpenCAD 도구', 'tools', TOOLS_URL, 'OpenCAD 도구 목록(새 창)'),
      link('GitHub', 'github', REPO_URL, 'GitHub 소스 코드(새 창)'),
    );

    // 보기 도구 막대
    const sep = (): HTMLElement => h('span', { class: 'tsep', 'aria-hidden': 'true' });
    const fitBtn = tbtn('전체 보기', 'fit', '전체 보기 (F)', () => {
      this.viewTouched(false);
      this.viewer?.fit();
    });
    const backBtn = tbtn('이전 보기', 'back', '이전 보기(카메라 기록)', () => this.viewBack(), 'icon-only wide-only');
    const fwdBtn = tbtn('다음 보기', 'forward', '다음 보기(카메라 기록)', () => this.viewForward(), 'icon-only wide-only');
    const viewBtn = h('button', {
      class: 'tbtn',
      title: '표준 뷰 (1 앞 · 2 뒤 · 3 왼쪽 · 4 오른쪽 · 5 위 · 6 아래 · 7 등각)',
      'aria-label': '표준 뷰 메뉴',
      'aria-haspopup': 'menu',
      'aria-expanded': 'false',
      html: `${icon('views')}<span class="lbl">표준 뷰</span>${icon('chevron', 14)}`,
    });
    viewBtn.addEventListener('click', () => this.toggleViewMenu(viewBtn));
    const projBtns = new Map<Projection, HTMLButtonElement>([
      ['perspective', tbtn('원근', 'persp', '원근 투영', () => this.setProjection('perspective'))],
      ['orthographic', tbtn('평행', 'ortho', '평행 투영', () => this.setProjection('orthographic'))],
    ]);
    const modeBtns = new Map<RenderMode, HTMLButtonElement>(RENDER_MODES.map(([m, label, ico]) => [m, tbtn(label, ico, `그리기: ${label}`, () => this.setRenderMode(m))]));
    const gridBtn = tbtn('격자', 'grid', '바닥 격자 (F7)', () => this.toggleGrid());
    const bgBtn = tbtn('배경', 'backdrop', '파일 스타일의 배경 색·하늘·지면으로 보기(끄면 앱 테마 배경)', () => this.setFileBackground(!this.fileBg));
    const cubeBtn = tbtn('뷰 큐브', 'cube', '뷰 큐브 보이기', () => this.toggleCube());
    const axesBtn = tbtn('좌표축', 'axes', '좌표축 보이기', () => this.toggleAxes());
    const measureBtn = tbtn('줄자', 'tape', '줄자 (T): 두 점 거리 — 끝점·중간점·모서리·면에 붙고, 축·모서리와 나란한 방향이면 그 선에 고정(Shift·화살표로 잠금) · Esc 지우기', () => this.toggleMeasure());
    const protractorBtn = tbtn('각도기', 'protractor', '각도기: 중심 → 기준 방향 → 잴 방향(Shift = 평면 고정·방향 잠금) · Esc 지우기', () => this.toggleProtractor());
    const pngBtn = tbtn('그림 저장', 'image', '지금 화면을 그림으로 저장·공유·인쇄(크기·투명 배경·글과 측정 넣기)', () => this.savePng(), 'compact wide-only', true);
    const panelBtn = tbtn('패널', 'panel', '패널 열기·닫기', () => this.setPanelOpen(!this.panelOpen));
    // 단면 보기: 끔·X·Y·Z, 위치 슬라이더(장면 범위 안 0~1), 뒤집기, 잘린 면 채우기(해석기가 닫힌 입체로 가린 그물만 — capGroup)
    const axisBtn = (axis: SectionAxis): HTMLButtonElement => {
      const b = h('button', { class: 'tbtn sec-axis', title: `${axis.toUpperCase()}축에 수직인 단면(+${axis.toUpperCase()} 쪽을 잘라 냄)`, 'aria-label': `${axis.toUpperCase()}축 단면` }, axis.toUpperCase());
      b.addEventListener('click', () => this.setSectionAxis(axis));
      return b;
    };
    const secBtns = new Map<SectionAxis | 'off', HTMLButtonElement>([
      ['off', tbtn('단면 끔', 'section', '단면 보기 끄기', () => this.setSectionAxis(null), 'sec-off icon-only')],
      ['x', axisBtn('x')],
      ['y', axisBtn('y')],
      ['z', axisBtn('z')],
    ]);
    const secRange = h('input', { class: 'sec-range', type: 'range', min: '0', max: '1000', step: '1', value: '500', 'aria-label': '단면 위치', title: '단면 위치(장면 범위 안)' });
    secRange.addEventListener('input', () => {
      this.lookTouched('sectionPlanes');
      this.viewer?.setSectionPosition(Number(secRange.value) / 1000);
    });
    const secFlip = tbtn('뒤집기', 'flip', '자르는 쪽 뒤집기', () => this.flipSection(), 'icon-only sec-flip');
    const secFill = tbtn('채우기', 'fill', '잘린 면 채우기(닫힌 입체 — 파일 스타일의 단면 채우기를 따름)', () => this.setSectionFill(!this.sectionFill), 'icon-only sec-fill');
    // 좁은 화면(휴대폰): 보기·측정에 쓰는 단추만 한 줄에 두고, 단면 축과 나머지 보기 설정은 메뉴로 모은다
    const menuBtn = (label: string, ico: string, title: string): HTMLButtonElement =>
      h('button', { class: 'tbtn narrow-only', title, 'aria-label': title, 'aria-haspopup': 'menu', 'aria-expanded': 'false', html: `${icon(ico)}<span class="lbl">${label}</span>` });
    const secMenuBtn = menuBtn('단면', 'section', '단면 보기');
    const secBadge = h('b', { class: 'sec-badge', hidden: true });
    secMenuBtn.append(secBadge);
    secMenuBtn.addEventListener('click', () => this.toggleSectionMenu());
    // 보기 설정: 외곽선·태그 색·그림자·안개·걷기·시야각·2점 투시(넓은 화면도), 휴대폰은 도구 막대에 없는 보기 단추까지
    const moreBtn = menuBtn('보기 설정', 'sliders', '보기 설정(외곽선·태그 색·그림자·안개·걷기·시야각·2점 투시)');
    moreBtn.classList.remove('narrow-only');
    moreBtn.addEventListener('click', () => this.toggleMoreMenu());
    const toolbar = h(
      'div',
      { class: 'toolbar', role: 'toolbar', id: 'view-tools', 'aria-label': '보기 도구' },
      h('div', { class: 'tgroup' }, fitBtn, viewBtn, backBtn, fwdBtn),
      sep(),
      h('div', { class: 'tgroup seg wide-only', role: 'group', 'aria-label': '투영' }, ...projBtns.values()),
      sep(),
      h('div', { class: 'tgroup seg wide-only', role: 'group', 'aria-label': '그리기 방식' }, ...modeBtns.values()),
      sep(),
      h('div', { class: 'tgroup compact wide-only' }, gridBtn, cubeBtn, axesBtn, bgBtn),
      sep(),
      h('div', { class: 'tgroup' }, measureBtn, protractorBtn, pngBtn),
      sep(),
      h('div', { class: 'tgroup sec-group', role: 'group', 'aria-label': '단면 보기' }, secMenuBtn, h('div', { class: 'tgroup seg wide-only' }, ...secBtns.values()), secRange, secFlip, secFill),
      moreBtn,
      h('span', { class: 'spacer' }),
      h('div', { class: 'tgroup' }, panelBtn),
    );
    // 막대 안 버튼 사이 ←·→·Home·End(183차 — APG Toolbar, 키만 더함: Tab 차례는 버튼마다 그대로)
    toolbar.addEventListener('keydown', (e) => toolbarKeys(e, toolbar));

    // 가운데
    const viewHost = h('div', { class: 'view-host' });
    const notice = h('div', { class: 'notice', role: 'alert', hidden: true });
    // 여는 중 덮개의 알림 칸은 제목 「… 여는 중…」 하나(247차 — WCAG 4.1.3: 덮개째 aria-live였을 때는 진행 알림마다 단계·% 글이 바뀌고 제목을 새로 넣어 거듭 읽혔다, setBusy)
    const busyTitle = h('div', { class: 'busy-title', 'data-i18n-skip': '', 'aria-live': 'polite' });
    const busyBar = h('i');
    const busyStage = h('div', { class: 'busy-stage' });
    const cancelBtn = h('button', { class: 'mini-btn' }, '취소');
    cancelBtn.addEventListener('click', () => this.cancelOpen());
    const busy = h(
      'div',
      { class: 'busy', hidden: true },
      h(
        'div',
        { class: 'busy-card' },
        busyTitle,
        // 503차: id는 여는 동안 갈아 끼워지는 영역(3D 보기·옆 패널)이 aria-describedby로 잇는다(setBusy — MDN progressbar role 권고)
        h('div', { class: 'bar', id: 'busy-bar', role: 'progressbar', 'aria-label': '해석 진행률', 'aria-valuemin': '0', 'aria-valuemax': '100' }, busyBar),
        h('div', { class: 'busy-row' }, busyStage, cancelBtn),
      ),
    );
    const start = this.buildStart();
    // 장면 탭(SketchUp 장면 탭처럼 3D 보기 위 한 줄)
    // 재생 단추와 탭 줄(role=tablist — 탭만 담는다, renderSceneTabs)을 함께 담는 띠
    const sceneTabs = h('div', { class: 'scene-tabs', hidden: true });
    // 측정 띠(휴대폰·터치): 안내·결과를 크게 보이고, Esc 대신 지우기·끝내기 단추를 둔다
    const measureText = h('div', { class: 'mb-text', 'aria-live': 'polite' });
    // 좁은 휴대폰(폭 430px 미만)에서는 글을 숨기고 아이콘만(안내 두기 단추 자리 — 이름은 aria-label)
    const measureClear = h('button', { class: 'mb-btn mb-clear', title: '찍은 점과 결과 지우기', 'aria-label': '다시 재기', html: `${icon('back', 16)}<span class="mb-clear-text">다시 재기</span>` });
    measureClear.addEventListener('click', () => this.measureTool?.clear());
    const measureClose = h('button', { class: 'mb-btn icon', title: '측정 끝내기', 'aria-label': '측정 끝내기', html: icon('close', 16) });
    // 닫으면 숨는 띠 안 초점은 그 도구 버튼으로(44차 — body로 사라지지 않게, 189차부터 Esc·T와 같은 setMeasureMode 한 자리)
    measureClose.addEventListener('click', () => this.setMeasureMode(null));
    // 지금 결과 복사·최근 측정 기록(새것부터 10개, 줄마다 복사)
    const measureCopy = h('button', { class: 'mb-btn icon', title: '지금 결과 글 복사', 'aria-label': '지금 결과 글 복사', html: icon('copy', 16) });
    measureCopy.addEventListener('click', () => this.copyMeasure('current'));
    // 펼침 상태는 aria-expanded로(153차 — 같은 목록인 패널 아래 띠는 접기 머리라 상태가 있다), 목록은 id로 가리킨다(문서에 하나)
    const measureLogBtn = h('button', { class: 'mb-btn icon', title: '최근 측정 기록', 'aria-label': '최근 측정 기록', 'aria-expanded': 'false', 'aria-controls': 'measure-log', html: icon('list', 16) });
    measureLogBtn.addEventListener('click', () => this.toggleMeasureLog());
    // 방향 잠금(Shift가 없는 손가락 기기 — SketchUp 추론 잠금): 방향을 잡는 동안만 보이고, 누르면 지금 방향을 잠그고 다시 누르면 푼다.
    // 정밀 조준 중 다른 손가락으로 누르면 둘째 손가락이라 click이 오지 않으므로 손가락·펜은 누르는 순간에 받는다
    const measureLock = h('button', { class: 'mb-btn icon mb-lock', title: '지금 방향 잠그기(다시 누르면 풀기)', 'aria-label': '방향 잠금', 'aria-pressed': 'false', hidden: true, html: icon('lock', 16) });
    let lockPressedAt = -Infinity;
    measureLock.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      // 300차: 펜 옆 버튼·지우개(주 버튼이 아닌 누름 — 브라우저는 click 대신 문맥 메뉴를 낸다)는 받지 않는다(전에는 누르는 순간 잠금을 바꿨다)
      if (e.button !== 0) return;
      e.preventDefault();
      lockPressedAt = performance.now();
      this.toggleMeasureLock();
    });
    measureLock.addEventListener('click', () => {
      if (performance.now() - lockPressedAt < 1000) return;
      this.toggleMeasureLock();
    });
    // 안내 두기(SketchUp 줄자·각도기의 + — 키보드는 Ctrl·Option): 켜면 줄자 둘째·각도기 셋째 누르기가 안내점·안내선을 둔다
    const measureGuide = h('button', { class: 'mb-btn icon mb-guide', title: '안내 두기: 누르기로 안내점·안내선 두기(다시 누르면 재기만)', 'aria-label': '안내 두기', 'aria-pressed': 'false', html: icon('guide', 16) });
    measureGuide.addEventListener('click', () => {
      const t = this.measureTool;
      if (!t?.active) return;
      t.setGuideMode(!t.guideMode);
      this.flashMeasure(t.guideMode ? '안내 두기 켬: 누르면 안내점·안내선을 둡니다' : '안내 두기 끔: 재기만 합니다');
    });
    const measureLogEl = h('div', { class: 'measure-log', id: 'measure-log', hidden: true });
    const measureFlash = h('div', { class: 'measure-flash', role: 'status', hidden: true });
    // 띠는 이름 붙은 묶음이고 알림 영역은 안의 결과 글(mb-text) 하나와 잠깐 알림(measure-flash)뿐이다(45차 — 띠가 role=status였을 때는
    // 결과 글의 aria-live가 그 안에 겹쳐 두 번 읽힐 수 있었고, 휴대폰에서 띠 안으로 옮긴 VCB 알림도 겹쳤다. WAI-ARIA 1.2 status는 암묵 polite·atomic)
    const measureBar = h(
      'div',
      { class: 'measure-bar', role: 'group', 'aria-label': '측정', hidden: true },
      measureText,
      h('div', { class: 'mb-acts' }, measureGuide, measureLock, measureCopy, measureLogBtn, measureClear, measureClose),
      measureLogEl,
      measureFlash,
    );
    // 고른 것 카드(휴대폰·터치): 패널을 열지 않고 고른 그룹·컴포넌트의 크기·태그를 보이고, 자세히(선택 탭)·선택 해제 단추를 둔다
    // 카드도 측정 띠처럼 이름 붙은 묶음 + 알림 영역은 글 하나(45차 — 카드가 role=status(atomic)일 때는 글이 바뀔 때마다 단추 이름까지 읽혔다)
    const selText = h('div', { class: 'mb-text', 'aria-live': 'polite' });
    // 그룹을 고른 뒤 누른 면·모서리 하나만(면 넓이·모서리 길이) — 휴대폰에서 패널을 열지 않고
    const selPart = h('button', { class: 'mb-btn', title: '누른 면 하나의 넓이(모서리면 길이)만 보기', hidden: true, html: `${icon('face', 16)}<span class="mb-part">면만</span>` });
    selPart.addEventListener('click', () => this.selectPickedPart());
    const selMore = h('button', { class: 'mb-btn sel-more', title: '패널의 선택 탭에서 전체 정보 보기', html: `${icon('panel', 16)}<span>자세히</span>` });
    selMore.addEventListener('click', () => this.showEntityTab());
    const selClose = h('button', { class: 'mb-btn icon', title: '선택 해제', 'aria-label': '선택 해제', html: icon('close', 16) });
    // 숨는 카드 안 초점은 3D 보기로(44차 — 189차부터 Esc와 같은 refreshSelBar 한 자리)
    selClose.addEventListener('click', () => {
      this.measureTool?.deselectGuide();
      this.applySelection(null, false);
    });
    const selBar = h('div', { class: 'measure-bar sel-bar', role: 'group', 'aria-label': '고른 것', hidden: true }, selText, h('div', { class: 'mb-acts' }, selPart, selMore, selClose));
    // 카메라 띠: 걷기(1인칭)·시야각·2점 투시(보기 설정 메뉴로 연다, 걸으면 늘 보인다). 휴대폰은 걷는 동안 왼쪽 아래에 조이스틱
    const camText = h('div', { class: 'mb-text cam-text' });
    const fovRange = h('input', { class: 'fov-range', type: 'range', min: '10', max: '120', step: '1', value: '35', 'aria-label': '시야각(도)', title: '세로 시야각(도)' });
    fovRange.addEventListener('input', () => this.setFov(Number(fovRange.value)));
    const fovValue = h('span', { class: 'fov-value' });
    const walkBtn = h('button', { class: 'mb-btn', title: '걷기(1인칭): 눈 자리에서 둘러보고 걷기', 'aria-pressed': 'false', html: `${icon('walk', 16)}<span>걷기</span>` });
    walkBtn.addEventListener('click', () => this.setWalk(!this.walking));
    const twoPointBtn = h('button', { class: 'mb-btn', title: '2점 투시: 세로선을 곧게(수평으로 보고 렌즈를 위아래로 옮김)', 'aria-pressed': 'false' }, '2점 투시');
    twoPointBtn.addEventListener('click', () => this.setTwoPoint(!this.twoPointShown));
    // 걷는 동안만: 바닥 따라가기(중력)·벽 앞 멈춤(부딪힘) — SketchUp 걷기처럼 처음엔 둘 다 켬
    const gravityBtn = h('button', { class: 'mb-btn', title: '중력: 바닥·계단을 따라 걷기(끄면 E/Q로 위아래)', 'aria-pressed': 'true', hidden: true }, '중력');
    gravityBtn.addEventListener('click', () => this.setWalkGravity(!this.walkGravity));
    const collideBtn = h('button', { class: 'mb-btn', title: '부딪힘: 벽·면을 지나가지 않기', 'aria-pressed': 'true', hidden: true }, '부딪힘');
    collideBtn.addEventListener('click', () => this.setWalkCollide(!this.walkCollide));
    const camClose = h('button', { class: 'mb-btn icon', title: '카메라 띠 닫기(걷기 끝내기)', 'aria-label': '카메라 띠 닫기', html: icon('close', 16) });
    camClose.addEventListener('click', () => {
      this.closeCamBar();
      focusIfLost(this.els.moreBtn, camBar);
    });
    const camBar = h(
      'div',
      { class: 'measure-bar cam-bar', role: 'group', 'aria-label': '카메라', hidden: true },
      camText,
      h('label', { class: 'fov' }, h('span', { class: 'fov-label' }, '시야각'), fovRange, fovValue),
      h('div', { class: 'mb-acts' }, walkBtn, gravityBtn, collideBtn, twoPointBtn, camClose),
    );
    // 295차: 탭이 숨으면(닫기·떠나기) 가르개 화살표 되풀이로 미룬 크기를 곧바로 쓴다(조이스틱의 숨김 듣기 하나 — 새 듣개 없이)
    // 375차: 탭이 다시 보이면 처음 화면(문서 없음)의 최근 문서 목록을 다시 그린다(조이스틱의 숨김 듣기 — 새 듣개 없이). 줄 시각 글(「방금」·「n분 전」)이
    // 그린 때 값으로 남아 다음 날 돌아와도 「방금」이었고, 그 사이 다른 탭이 연 문서도 없었다. 문서가 열려 처음 화면이 숨었으면 읽지 않는다
    // 379차: 숨을 때 측정 도구·겹친 것 목록의 누름 장부도 거둔다 — pointercancel·pointerup이 오지 않으면 돌아온 뒤 측정 누르기가 둘째 손가락으로 읽혀
    // 모두 무시되고(측정을 끌 때까지) 조준·길게 누르기 시계가 숨은 동안 울려 조준·목록이 남았다(286차는 조이스틱만 뗌)
    this.stick = new WalkStick((i) => this.viewer?.setWalkInput(i), () => {
      this.layoutHeld?.();
      this.measureTool?.releasePresses();
      this.pickList?.releasePresses();
    }, () => {
      if (!this.els.start.hidden) void this.refreshRecent();
    });
    // 새 판 알림(서비스 워커가 새 판을 받아 기다릴 때)
    const updLater = h('button', { class: 'mini-btn' }, '나중에');
    const updateBar = h(
      'div',
      { class: 'update-bar', role: 'status', hidden: true },
      h('span', {}, '새 버전이 있습니다. 새로 고치면 열어 둔 파일은 최근 문서에서 다시 엽니다.'),
      h('button', { class: 'mini-btn primary upd-apply' }, '새로 고침'),
      updLater,
    );
    updLater.addEventListener('click', () => {
      updateBar.hidden = true;
      focusIfLost(this.viewer && this.doc ? this.viewer.canvas : start.querySelector('button'), updateBar);
    });
    // 측정값 칸(VCB): 넓은 화면은 3D 보기 오른쪽 아래, 측정 띠를 쓰는 화면은 띠 안 둘째 줄(placeVcb)
    this.vcb = new Vcb({
      onSubmit: (value, kind) => this.submitValue(value, kind),
      onClearGuides: () => {
        this.measureTool?.clearGuides();
        this.refreshStatus();
      },
      // 고른 안내 하나 지우기(휴대폰 — 키보드는 Delete·Backspace)
      onDeleteGuide: () => {
        this.measureTool?.deleteSelectedGuide();
        this.refreshStatus();
      },
      returnFocus: () => {
        // 손가락 기기는 자판만 내리고, 키보드는 3D 보기로 돌아가 다음 측정을 잇는다
        if (this.coarseQuery?.matches) this.vcb.input.blur();
        else this.viewer?.canvas.focus({ preventScroll: true });
      },
      // 키보드로 누른 안내 수 ✕·휴지통이 숨을 때 초점을 둘 3D 보기(150차 — 측정 띠 안이면 칸이 먼저 되돌리기로)
      view: () => this.viewer?.canvas,
    });
    // 장면 탭은 3D 보기 위에 놓이므로 Tab 차례도 3D 보기 앞(WCAG 2.4.3 — 44차). 332차(1.3.2·2.4.3): 알림 상자도 3D 보기 위(장면 탭 아래)라 장면 탭 바로 뒤
    // (전에는 아래 띠·처음 화면 뒤라 ✕·다시 시도가 아래 띠 다음 Tab 칸이었다 — z가 달라 그리는 차례 그대로). 새 판 띠는 여는 중 덮개와 z가 같아(뒤가 위) 그대로 끝
    // 494차(WCAG 기법 C27 — 소스 차례 = 보이는 차례): 새 판 띠는 화면 위라 알림 상자 바로 뒤(전에는 덮개 뒤 DOM 끝 — z는 styles.css에서 덮개보다 크게)
    const stage = h('div', { class: 'stage' }, sceneTabs, notice, updateBar, viewHost, measureBar, selBar, camBar, this.vcb.el, this.stick.el, start, busy);
    this.stageEl = stage;
    // 창 가르개(APG Window Splitter): 값·방향은 applyLayout이 맞춘다. 끌지 않고 누르기·Enter로 크기 단계(WCAG 2.5.7)
    const resizer = h('div', {
      class: 'resizer',
      role: 'separator',
      tabindex: '0',
      'aria-controls': 'side-panel',
      'aria-label': '패널 크기 바꾸기(끌기·누르기·화살표 키, 두 번 누르면 처음 크기)',
      title: '끌거나 눌러서 패널 크기 바꾸기 · 두 번 누르면 처음 크기',
      hidden: true,
    });
    const workspace = h('main', { class: 'workspace' }, stage, resizer, this.panel.el);

    // 상태 막대
    const stMain = h('span', { class: 'st-main' });
    const stWarn = h('button', { class: 'st-warn', hidden: true, title: '해석기 경고 보기(정보 탭)' });
    stWarn.addEventListener('click', () => this.showInfoTab());
    const stSel = h('span', { class: 'st-sel' });
    const status = h('footer', { class: 'statusbar' }, stMain, stWarn, stSel);

    const dropCover = h('div', { class: 'dropcover', hidden: true }, h('div', { class: 'dropcover-card', html: `${icon('drop', 40)}<b>놓으면 엽니다</b><span>SketchUp(.skp) 파일</span>` }));
    // 거르기(accept)는 고를 때 정한다(chooseFile — 281차)
    const fileInput = h('input', { type: 'file', hidden: true, 'aria-hidden': 'true', tabindex: '-1' });
    fileInput.addEventListener('change', () => {
      const f = fileInput.files?.[0];
      fileInput.value = '';
      if (f) void this.openFile(f);
    });

    this.root.append(title, toolbar, workspace, status, dropCover, fileInput);
    this.els = {
      sceneTabs,
      docName,
      themeBtn,
      toolbar,
      viewBtn,
      projBtns,
      modeBtns,
      gridBtn,
      bgBtn,
      cubeBtn,
      axesBtn,
      measureBtn,
      protractorBtn,
      backBtn,
      fwdBtn,
      panelBtn,
      secBtns,
      secRange,
      secFlip,
      secFill,
      workspace,
      viewHost,
      start,
      notice,
      busy,
      busyTitle,
      busyBar,
      busyStage,
      busyCancel: cancelBtn,
      stMain,
      stWarn,
      stSel,
      dropCover,
      fileInput,
      resizer,
      secMenuBtn,
      secBadge,
      moreBtn,
      measureBar,
      measureText,
      measureClear,
      measureCopy,
      measureLock,
      measureGuide,
      measureLogBtn,
      measureLog: measureLogEl,
      measureFlash,
      updateBar,
      selBar,
      selText,
      selPart,
      selMore,
      camBar,
      camText,
      fovRange,
      fovValue,
      walkBtn,
      twoPointBtn,
      gravityBtn,
      collideBtn,
    };

    this.bindWindow();
    this.bindResizer();
    this.fitToolbar();
    this.applyLayout();
    this.applyTheme();
    this.refreshChrome();
    this.ready = true;
  }

  private buildStart(): HTMLElement {
    const openBtn = h('button', { class: 'btn primary', html: `${icon('open')}<span>파일 열기</span>` });
    openBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.chooseFile();
    });
    const sampleBtn = h('button', { class: 'btn', html: `${icon('sample')}<span>예제 열기</span>` });
    sampleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      void this.openSample();
    });
    // 파일 주소로 열기(유입 ④-1 — 다른 사이트의 공개 파일도, 받는 규칙은 시작 주소 ?open=과 같다): 파일 열기 곁에 작게
    const urlBtn = h('button', { class: 'dz-url' }, '주소로 열기');
    urlBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openAddress();
    });
    // 끌어다 놓는 칸은 마우스로 눌러도 열기(키보드·화면 읽기는 안의 두 단추 — 44차: 칸이 role=button이라 안 단추가 단추 안 단추였고,
    // 칸의 Enter·Space 받기가 안 단추의 키까지 가로채 "예제 열기"에서 Enter를 누르면 파일 고르기가 열렸다)
    const zone = h(
      'div',
      { class: 'dropzone' },
      h('div', { class: 'dz-icon', html: icon('drop', 34) }),
      h('p', { class: 'dz-main fine-only' }, '.skp 파일을 여기에 끌어다 놓으세요'),
      h('p', { class: 'dz-sub fine-only' }, '창 어디에 놓아도 열립니다'),
      h('p', { class: 'dz-main coarse-only' }, '.skp 파일을 골라 여세요'),
      h('div', { class: 'dz-actions' }, openBtn, sampleBtn),
      h('p', { class: 'dz-more' }, urlBtn),
    );
    zone.addEventListener('click', () => this.chooseFile());
    const start = h(
      'div',
      { class: 'start' },
      h(
        'div',
        { class: 'start-card' },
        h('h1', {}, 'SketchUp 파일을 브라우저에서 3D로 보기'),
        h('p', { class: 'lead' }, '설치 없이 SketchUp(.skp) 모형을 열어 돌려 보고, 태그를 켜고 끄고, 재질과 그룹·컴포넌트를 살펴보세요.'),
        zone,
        this.buildRecent(),
        h(
          'ul',
          // 320차: 최근 문서 목록과 같은 까닭(글머리표를 지운 목록)
          { class: 'facts', role: 'list' },
          h('li', {}, h('b', {}, '지원 형식 '), 'SketchUp 3~8·2013~2027에서 저장한 파일 (확장자 .skp)'),
          h('li', { class: 'muted' }, h('b', {}, '아직 못 읽음 '), 'SketchUp 1·2에서 저장한 아주 옛 파일(판만 알려 드립니다)'),
          h('li', {}, h('span', { class: 'lock', html: icon('lock', 15) }), h('b', {}, '파일은 이 브라우저 밖으로 나가지 않습니다. '), '서버로 올리지 않고 이 컴퓨터에서 읽습니다(주소로 연 파일은 그 사이트에서 이 브라우저로 바로 받습니다).'),
        ),
        h('p', { class: 'keys fine-only' }, '왼쪽 끌기 돌리기 · 오른쪽 끌기 옮기기 · 휠 확대 · F 전체 보기 · 1~7 표준 뷰 · F7 격자'),
        h('p', { class: 'keys coarse-only' }, '한 손가락 끌기 돌리기 · 두 손가락 옮기기·확대 · 줄자·각도기는 길게 눌러 정밀 조준'),
        h(
          'p',
          { class: 'foot' },
          'OpenCAD 오픈소스 프로젝트(MIT) · ',
          // 483차: 새 창 링크는 이름 끝에 새 창 예고(G201 — 제목 막대 둘과 같은 있는 원문, 보이는 글은 이름 안에 그대로)
          h('a', { href: TOOLS_URL, target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'OpenCAD 도구 목록(새 창)' }, 'OpenCAD 도구 목록'),
          ' · ',
          h('a', { href: REPO_URL, target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'GitHub 소스 코드(새 창)' }, 'GitHub'),
          h('br'),
          'SketchUp은 Trimble Inc.의 상표이며, 이 프로젝트는 Trimble과 관계가 없습니다.',
        ),
      ),
    );
    this.startCard = start.firstElementChild as HTMLElement;
    // 시작 페이지 안내(site/start-guide.html — 예제로 따라 하기·결과 읽는 법·안 보일 때 점검): mount가 떼어 둔 최초 HTML의 절을 꼬리 줄 앞으로 옮긴다
    // (앱이 뿌리를 갈아도 같은 글이 시작 화면에 남는다 — 언어 쪽은 이미 그 언어, 언어를 바꾸면 화면 번역층이 원문을 거꾸로 찾아 옮긴다). 없으면(시험·개발) 그대로
    if (this.staticGuide) this.startCard.insertBefore(this.staticGuide, this.startCard.querySelector('.foot'));
    this.loadWeChat();
    return start;
  }

  /**
   * 유입 ⑤ 위챗 안에서 열기: 위챗 안 브라우저(MicroMessenger — 보기는 되지만 내려받기·저장을 막는다)면 처음 화면 맨 위에 공용 알림 띠
   * (opencad-site-kit/wechat — 「오른쪽 위 ··· → 브라우저에서 열기」·위챗 파일 여는 법 안내 쪽). 첫 화면 JS를 아끼려고 위챗일 때만 그 모듈을 받고,
   * 다른 웹페이지에 넣은 화면(iframe)에서는 띄우지 않는다. 받지 못하면 띠 없이(꾸밈 — 보기는 그대로)
   */
  private loadWeChat(): void {
    if (isFramed() || !/MicroMessenger/i.test(navigator.userAgent)) return;
    void import('opencad-site-kit/wechat').then(
      (m) => {
        this.weChat = m;
        this.placeWeChat();
      },
      () => undefined,
    );
  }

  /**
   * 위챗 알림 띠를 지금 화면 언어로 놓는다(처음·언어를 바꿀 때 — 띠 글은 공용 모듈 다섯 언어라 앱 번역층이 건너뛴다). 닫은 띠(떼어짐)는 다시 놓지 않는다
   * (공용 모듈도 그 탭에서 닫았으면 null)
   */
  private placeWeChat(): void {
    const m = this.weChat;
    const card = this.startCard;
    const old = this.weChatBar;
    if (!m || !card || (old && !old.isConnected)) return;
    const bar = m.weChatNotice({ lang: document.documentElement.lang as WeChatLanguage });
    bar?.setAttribute('data-i18n-skip', '');
    if (bar && old) old.replaceWith(bar);
    else if (bar) card.prepend(bar);
    else old?.remove();
    this.weChatBar = bar;
  }

  /** 시작 화면의 최근 문서 카드(비었으면 숨김) */
  private buildRecent(): HTMLElement {
    const clear = h('button', { class: 'recent-clear', title: '최근 문서 목록을 모두 지웁니다(원래 파일은 그대로)' }, '모두 지우기');
    clear.addEventListener('click', () => void this.dropRecent(null));
    this.recentCard.append(
      h('div', { class: 'recent-head' }, h('h2', { id: 'recent-title' }, '최근 문서'), clear),
      this.recentList,
      h('p', { class: 'recent-note' }, '파일은 이 기기의 이 브라우저에만 저장되고, 서버로 보내지 않습니다.'),
      // 335차(WCAG 2.2.6 감사): 브라우저가 사이트 자료를 지우면 최근 문서가 말없이 사라지고 비면 카드가 숨어 까닭도 없었다 — 언제 지워지는지 알린다
      // (persist()는 저절로 부르지 않는다 — Firefox는 권한 물음 창을 띄운다)
      h('p', { class: 'recent-note' }, '브라우저가 사이트 자료를 지우면 사라집니다(비공개 창을 닫을 때, Safari에서 7일 동안 이 사이트를 열지 않을 때).'),
    );
    void this.refreshRecent();
    return this.recentCard;
  }

  /** 최근 문서 목록을 다시 그린다 */
  private async refreshRecent(): Promise<void> {
    const list = await this.recent.list();
    const now = Date.now();
    // 다시 그리면 누른 ✕·찾지 못해 지운 줄의 열기가 빠지고 「모두 지우기」는 숨는 카드에 남는다 — 초점이 카드 안이었으면 그 자리에 온 줄의 열기,
    // 줄이 없으면 처음 화면 첫 버튼(「파일 열기」)으로(188차 — 초점이 문서로 빠졌다)
    this.recentTimes = [];
    const back = keepRowFocus(this.recentCard, this.recentList, () => this.els.start.querySelector('button'));
    this.recentList.replaceChildren(...list.map((e) => this.recentRow(e, now)));
    this.recentCard.hidden = !list.length;
    back();
    this.tickRecent(now);
  }

  /**
   * 382차(DWG 484 꼴): 처음 화면을 켜 둔 채 시간이 흐르면 줄 시각 글(방금·n분 전·n시간 전 → 날짜)이 그린 때 값으로 남았다(375차는 탭이 다시 보일 때만 다시 그림) —
   * 가장 먼저 바뀌는 줄의 그때(recentNextChange)에 시계 하나를 걸어, 울리면 바뀐 줄 글만 그 자리에서 고쳐 쓰고(저장소 다시 읽기·줄 새로 만들기 0 — 초점 그대로) 다음 때로 다시 건다.
   * 처음 화면이 숨었거나(문서 열림) 탭이 숨었으면 쓰지도 걸지도 않는다(돌아오면 375차 다시 그리기가 다시 건다). 하루 넘은 줄(날짜)만이면 시계 0, 한 번에 하루까지(setTimeout 한도)
   */
  private tickRecent(now: number): void {
    clearTimeout(this.recentClock);
    if (this.els.start.hidden || document.hidden) return;
    let wait = Infinity;
    for (const r of this.recentTimes) {
      const s = recentTimeText(r[1], now);
      if (s !== r[2]) r[0].textContent = r[2] = s;
      wait = Math.min(wait, recentNextChange(r[1], now));
    }
    if (wait < Infinity) this.recentClock = setTimeout(() => this.tickRecent(Date.now()), Math.min(wait, 86_400_000));
  }

  private recentRow(e: RecentEntry, now: number): HTMLElement {
    const when = recentTimeText(e.time, now);
    const at = h('span', {}, when);
    this.recentTimes.push([at, e.time, when]);
    const open = h(
      'button',
      { class: 'recent-open' },
      h('span', { class: 'recent-icon', html: icon('open', 18) }),
      h('span', { class: 'recent-name', translate: 'no' }, e.name),
      // 크기와 시각은 따로 번역되게 나눈다(독일어 "vor 3 Min."이 크기 앞으로 가지 않게)
      h('span', { class: 'recent-meta' }, formatBytes(e.size), ' · ', at),
    );
    open.addEventListener('click', () => void this.openRecent(e));
    // 316차: ✕의 설명은 그 줄 열기 단추(이름·크기·시각) — 고쳐 저장한 같은 이름·다른 크기 두 줄의 ✕ 이름이 같았다(WCAG 2.4.6). id는 그릴 때마다 차례로(문서에 하나)
    open.id = `recent-${++this.recentSeq}`;
    // 342차(WCAG 1.3.2): 이름은 가둘 글이면 FSI…PDI로(속성 글 — filetext.ts isolateText)
    const del = h('button', { class: 'recent-del', title: '목록에서 지우기', 'aria-label': `최근 문서에서 지우기: ${isolateText(e.name)}`, 'aria-describedby': open.id, html: icon('close', 16) });
    // 296차: 마우스 두 번 누름의 둘째 click(detail 2 이상)은 지우지 않는다 — 첫 click이 지우고 다시 그리면 아래 줄 ✕가 같은 자리로 올라와 저장한 문서 둘이 지워졌다(NC 282차 꼴).
    // 키보드 Enter·Space·코드 click은 detail 0이라 그대로
    del.addEventListener('click', (ev) => ev.detail < 2 && void this.dropRecent(e.id));
    return h('li', { class: 'recent-row' }, open, del);
  }

  /**
   * 317차: 최근 문서 지우기(✕ 한 줄·「모두 지우기」 — id가 null이면 모두). 잘못 누른 한 번에 다시 만들 수 없는 저장 사본이 말없이 사라졌다 —
   * 지우기 전에 줄·바이트를 쥐고(크기 합이 한 파일 한도를 넘으면 쥐지 않고 지금처럼 — recent.ts hold) 알림 상자에 「되돌리기」를 둔다(다시 시도 단추 꼴).
   * 499차(WCAG 2.2.1 20 Hour Exception — STEP 503 꼴): 24시간(RECENT_UNDO_MS) 뒤 단추를 떼어 쥔 바이트를 놓는다(전에는 10초를 1초마다 세고 올림·초점·숨은 탭 동안 멈춤 — 246·335차).
   * ✕·되돌리기·다른 알림으로 닫히거나 덮이면 그 자리에서 떼고 시계를 거둔다(알림 기록의 drop). 지우기(remove·clear)·다시 그리기는 그대로다
   */
  private async dropRecent(id: string | null): Promise<void> {
    const r = this.recent;
    // 364차: 「모두 지우기」는 누를 때 있던 것만(clearSeen) — 되돌릴 바이트를 쥐는 사이 연 파일·다른 탭이 넣은 문서까지 지웠다
    const seen = id ? null : await r.snapshot();
    const undo = await r.hold(id);
    await (id ? r.remove(id) : r.clearSeen(seen));
    await this.refreshRecent();
    if (!undo) return;
    // 499차: 시간 글 없음 — 24시간(20시간 넘음)이면 2.2.6도 알릴 시간 제한이 아니다(Understanding 2.2.6 「keep the user data for at least 20 hours」 — 497차가 읽은 것).
    // 497차 「10초 안에 되돌릴 수 있습니다.」를 빼고 지운 파일 이름만(497 전 꼴)
    this.showNotice('info', '최근 문서에서 지웠습니다', id ? [fileText(nameOfRecentId(id))] : '');
    const x = this.els.notice.lastElementChild as HTMLElement;
    const b = retryButton(() => (x.click(), undo().then(() => this.refreshRecent())), '되돌리기');
    x.before(b);
    // 24시간이 되면 되돌리기 단추만 뗀다(지운 알림 글은 다른 안내처럼 ✕까지). 먼저 닫히거나 덮이면 drop이 떼고 시계를 거둬 쥔 바이트를 곧 놓는다
    const t = setTimeout(() => b.remove(), RECENT_UNDO_MS);
    this.notice!.drop = () => (clearTimeout(t), b.remove());
  }

  /** 최근 문서 다시 열기(저장한 바이트로). 526차: 열어 보였는지 돌려준다(공유 받은 파일 여럿 알림 — openShared) */
  async openRecent(e: Pick<RecentEntry, 'id' | 'name'>): Promise<boolean> {
    const attempt = beginOpen('local', 'skp');
    const seq = this.stopParse(++this.openSeq);
    this.setBusy(e.name, -1, '파일 읽는 중');
    const got = await this.recent.open(e.id);
    if (seq !== this.openSeq) return false;
    if (!got) {
      this.setBusy(null);
      attempt.error('read_error');
      this.showNotice('error', mix`"${fileText(e.name)}" 파일을 찾지 못했습니다`, '이 브라우저에 저장해 둔 사본이 지워졌습니다. 파일을 다시 골라 여세요.');
      void this.refreshRecent();
      return false;
    }
    const ok = await this.openBlob(got.entry.name, got.data, seq, attempt, () => this.openRecent(e));
    void this.refreshRecent();
    return ok;
  }

  /** 고르거나 끌어다 놓아 연 파일(485차: 주소로 받은 파일도)을 최근 문서에 저장(파일 그대로 — 브라우저가 IndexedDB로 옮겨 적는다) */
  private async keepRecent(file: Blob, name: string): Promise<void> {
    if (!canKeepRecent(file.size)) return;
    try {
      if (await this.recent.add(name, file)) await this.refreshRecent();
    } catch {
      /* 다시 못 읽으면 저장하지 않는다 */
    }
  }

  private bindWindow(): void {
    window.addEventListener('keydown', (ev) => this.onKey(ev), true);
    // 각도기 Shift(평면 고정)와 안내 두기 키(Ctrl·Option 눌렀다 떼기)는 떼는 것까지 도구에 넘긴다(입력 칸의 키는 빼고)
    window.addEventListener(
      'keyup',
      (ev) => {
        const t = this.measureTool;
        if (!t?.active) return;
        if (ev.key === 'Shift') t.handleKey(ev);
        else if (ev.key === this.guideKey && !isEditableTarget(ev.target) && !this.shortcutsClose && t.handleKey(ev)) ev.stopPropagation();
      },
      true,
    );
    // 끌어다 놓기: 창 어디에나
    const hasFiles = (e: DragEvent): boolean => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
    // 270차: 파일이 아닌 끌기(다른 페이지의 글·링크·그림)는 입력 칸 밖에서 놓을 수 없게 한다 — 전에는 브라우저 기본 동작이 그 링크·그림으로 옮겨 가 연 문서를 잃었다(입력 칸은 글 넣기 그대로)
    const refuse = (e: DragEvent): void => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'none';
    };
    window.addEventListener('dragenter', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      this.dragDepth++;
      this.els.dropCover.hidden = false;
    });
    window.addEventListener('dragover', (e) => {
      if (!hasFiles(e)) return refuse(e);
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      // 270차: 위에 있는 동안은 덮개를 띄워 둔다(들어옴을 덜 보낸 브라우저·아래 포인터 움직임으로 걷은 뒤에도 놓을 자리를 보인다)
      this.dragDepth ||= 1;
      this.els.dropCover.hidden = false;
    });
    window.addEventListener('dragleave', (e) => {
      if (!hasFiles(e)) return;
      this.dragDepth = Math.max(0, this.dragDepth - 1);
      if (!this.dragDepth) this.els.dropCover.hidden = true;
    });
    window.addEventListener('drop', (e) => {
      if (!hasFiles(e)) return refuse(e);
      e.preventDefault();
      this.dragDepth = 0;
      this.els.dropCover.hidden = true;
      // 362차: Files 꼴인데 목록이 빈 놓기(메일 첨부·사진 앱의 약속 파일·폴더를 빈 목록으로 주는 브라우저)는 경고 하나 — 전에는 덮개만 걷히고 말없이 끝났다
      if (!e.dataTransfer?.files.length) this.showNotice('warn', '놓은 것에 파일이 없었습니다. 파일로 저장한 뒤 다시 놓거나 "열기"로 골라 주세요.', '');
      void this.openFirst(e.dataTransfer?.files ?? []);
    });
    // 293차: 앱이 그린 그림(재질 견본·정보 탭 미리보기·장면 카드·정의 칸)은 끌지 않는다 — 크롬·파이어폭스는 그림 끌기에 'Files'를 실어 「놓으면 엽니다」 덮개가 뜨고
    // 놓으면 그 그림을 열려다 「SketchUp 파일이 아닙니다」 알림이 떴다(STEP 290차 머리 줄 그림 꼴). 앱 밖에서 끌어온 그림 파일은 그대로
    this.root.addEventListener('dragstart', (e) => {
      if (e.target instanceof HTMLImageElement) e.preventDefault();
    });
    // 270차: 끌기 동안 브라우저는 포인터 사건을 보내지 않는다 — 끌기 뒤 첫 포인터 움직임이면 끌기는 끝났다. 나감을 덜 보낸 끌기(Safari·창 밖으로 빨리 나감·Esc·
    // 다른 창으로 옮김·탭 숨김)에 남은 덮개를 걷고 셈을 0으로(전에는 다음 끌기까지 앱을 가렸고, 덮개는 포인터를 받지 않아 눌러도 걷히지 않았다)
    window.addEventListener('pointermove', () => {
      if (this.els.dropCover.hidden) return;
      this.dragDepth = 0;
      this.els.dropCover.hidden = true;
    });
    // 시스템 테마(직접 고르지 않았을 때만 따른다)
    try {
      media('(prefers-color-scheme: dark)')?.addEventListener('change', (e) => {
        if (this.themeStored) return;
        this.theme = e.matches ? 'dark' : 'light';
        this.applyTheme();
      });
    } catch {
      /* 오래된 브라우저 */
    }
    // 휴대폰 주소 막대가 숨고 나타날 때(높이만 바뀜)는 열린 메뉴를 닫지 않고 새 창 안으로 다시 놓는다(263차 — 전에는 연 때 높이로 굴림 한도를 두어 낮아진 창 밖으로 잘렸다)
    let lastWidth = window.innerWidth;
    window.addEventListener('resize', () => {
      const turned = window.innerWidth !== lastWidth;
      // 263차: 폭이 바뀌어 닫는 메뉴 안 초점은 메뉴 버튼으로(전에는 닫힌 메뉴와 함께 문서로).
      // 296차: 그 버튼이 새 폭에서 숨으면(좁은 화면 전용 단면 메뉴 버튼 — 넓은 화면으로) 3D 보기로(전에는 숨은 버튼에 맡겨 문서로)
      const b = this.menuBtn;
      if (turned) this.closeMenu();
      else this.placeMenu();
      if (b) for (const t of [b, this.viewer?.canvas]) focusIfLost(t);
      lastWidth = window.innerWidth;
      if (turned) this.fitToolbar();
      this.applyLayout();
      // 263차: 카메라 띠 높이는 폭(글 줄 수)에 따라 다르다 — 조이스틱·넓은 화면 측정값 칸을 다시 띠 위로, 열린 그림 저장 창의 크기 글은 지금 크기로
      if (!this.els.camBar.hidden) this.refreshCamBar();
      this.exportDialog?.refit();
      // 폭이 바뀌면(휴대폰을 돌림) 장면 맞춤을 새 종횡비로 — 높이만 바뀌는 주소 막대는 건드리지 않는다(시트는 keepView)
      if (turned) requestAnimationFrame(() => this.refitScene());
      // 296차: 폭이 바뀌면(휴대폰을 돌림) 잡은 걷기 조이스틱은 뗀 것으로 — 조이스틱이 새 화면 구석으로 옮아 그대로인 손가락 자리로 센 걸음이 끝까지 튀었다
      if (turned) this.stick.stop();
    });
    // 376차: 연결이 돌아오면 떠 있는 받기 실패 글의 끊긴 까닭(「인터넷 연결이 끊겼습니다…」 — offlineText)을 걷는다. 전에는 다시 이어진 뒤에도 알림(언어 사전·늦은 조각·
    // ?open= 받기)과 패널 탭 몸통·속성 사전 칸 글이 「끊겼습니다」로 남았다. 글은 그때 이어져 있었으면 냈을 꼴(까닭 없음 — 313차 앞), 다시 시도는 그대로(받기는 부르지 않음).
    // 몸통은 받기 실패 글이 있을 때만 다시 그린다(고르기·펼침이 다시 그리는 길과 같다 — 실패 글이 지금 연결로 다시 만들어짐)
    window.addEventListener('online', () => {
      const nt = this.notice;
      if (nt && nt.text.length === 1 && nt.text[0] === offlineText(true)) {
        nt.text = [''];
        this.noticeText();
      }
      if (this.panel.el.querySelector('p.hint[id^="load-fail-"]')) this.panel.rerender();
    });
    // 휴대폰(좁은 화면·낮은 가로 화면)에서는 뷰 큐브를 줄인다
    this.phoneQuery?.addEventListener('change', () => this.viewer?.setViewCubeSize(this.viewCubeSize()));
    // 넓은 화면 ↔ 측정 띠 화면이 바뀌면 측정값 칸을 옮긴다.
    // 328차: 그 바뀜에 숨는 칸(측정 띠·고른 것 카드·휴대폰 막대 단추 — CSS 질의) 안 초점은 3D 보기로(넓은 화면 태블릿에 트랙패드·키보드를 이어 마우스 판정이 되거나
    // 창 폭이 760을 넘으면 띠가 숨는데 그 ✕·복사 등에 있던 초점이 문서로 빠졌다 — 측정값 칸은 위 placeVcb가 먼저, 그려지는 곳 판정은 kbd usable)
    this.bandQuery?.addEventListener('change', () => {
      this.placeVcb();
      leaveDisabled(document.activeElement as HTMLButtonElement, this.viewer?.canvas);
    });
    // 281차: 쓰는 동안 입력 방식이 바뀌면(2-in-1 기기의 태블릿 모드·마우스를 꽂거나 뺌) 걷기 조이스틱(숨으면 걷기도 멈춤)·걷기 안내·측정 안내·
    // 상태 줄 잠금·고른 안내 글을 그 방식으로(전에는 다른 일이 다시 그릴 때까지 앞 방식 그대로 — 손가락으로 누른 조이스틱이 남아 계속 걸었다)
    // 328차: 숨는 손가락 전용 단추(좁은 창 — 측정 띠 화면은 그대로) 안 초점도 3D 보기로(refreshStatus가 측정값 칸을 옮긴 뒤)
    this.coarseQuery?.addEventListener('change', () => {
      this.refreshCamBar();
      this.measureTool?.refreshHint();
      this.refreshStatus();
      leaveDisabled(document.activeElement as HTMLButtonElement, this.viewer?.canvas);
    });
  }

  // ───────────────────────── 열기 ─────────────────────────

  chooseFile(): void {
    const f = this.els.fileInput;
    // 휴대폰은 accept의 확장자(.skp)를 시스템 형식으로 못 바꾸면 파일을 고를 수 없게 흐리게 보인다(iOS) — 손가락 기기는 거르지 않고 고른 뒤 해석기가 알린다.
    // 281차: 고를 때의 입력 방식으로(전에는 앱을 띄울 때 한 번 정해 2-in-1 기기를 태블릿 ↔ 노트북으로 바꿔도 처음 값)
    if (this.coarseQuery?.matches) f.removeAttribute('accept');
    else f.accept = SKP_ACCEPT;
    f.click();
  }

  /**
   * 293차: 열어 보였는지 돌려준다(여러 파일을 놓았으면 연 뒤 알린다 — 끌어 놓기).
   * 527차: 크기로 거절하지 않는다(사용자 정책 2026-11-02 — 처리는 기기에서 하니 크기로 막지 않고, 기기가 못 잡으면 해석 워커의 메모리 글). 전에는 1.5 GiB를 넘으면
   * 「파일이 너무 큽니다」로 워커에 넘기지 않았는데, 주소·최근 문서·공유 받기로 연 같은 크기 파일은 그대로 열었다(2021+ 꾸러미는 워커가 필요한 자리만 읽는다)
   */
  async openFile(file: File): Promise<boolean> {
    const attempt = beginOpen('local', 'skp');
    const seq = ++this.openSeq;
    // 파일은 읽지 않고 그대로 워커로 넘긴다(워커가 필요한 자리만 읽는다 — 큰 파일을 화면 쪽에 통째로 들지 않게)
    const name = baseName(file.name);
    const ok = await this.openBlob(name, file, seq, attempt);
    if (ok) void this.keepRecent(file, name);
    return ok;
  }

  /**
   * 293차: 여러 파일이면 첫 파일만 연다 — 열었으면 그 사실을 가벼운 안내로(전에는 나머지를 말없이 버렸다. 떠 있는 해석 경고는 덮지 않는다).
   * 305차: 끌어 놓기와 다른 웹페이지에 넣은 화면(부모 페이지가 넘긴 파일 — main.ts)이 함께 쓴다(전에는 넣은 화면이 나머지를 말없이 버렸다)
   */
  async openFirst(files: Iterable<File>): Promise<boolean> {
    const [f, ...more] = files;
    if (!f) return false;
    const ok = await this.openFile(f);
    if (ok) this.onlyFirst(more.length + 1, f.name);
    return ok;
  }

  /** 파일 n개를 한 번에 받아 첫 파일(name)만 열었으면 알린다(526차 — 끌어 놓기·설치 앱 파일 열기·넣은 화면·홈 화면 앱 공유 받기가 함께). 하나면 알리지 않는다 */
  private onlyFirst(n: number, name: string): void {
    if (n > 1) this.showNotice('info', mix`놓은 파일 ${fmtCount(n)}개 가운데 "${fileText(name)}"만 열었습니다`, '', true);
  }

  /**
   * 주소의 파일 열기(?open=·처음 화면 「주소로 열기」·자동화 API). 355차: 이름은 서버 이름(Content-Disposition) > 준 이름 > 주소 끝(%풀기 — downloadName, 524차: launch.ts urlName — 시작 주소와 한 규칙).
   * 전에는 이름 없이 부른 API가 「%ED%95%9C….skp」를 문서 이름·창 제목에 그대로 썼고 서버가 준 이름을 읽지 않았다.
   * crossOrigin(유입 ④-1 — 공용 규칙 opencad-site-kit/open-url): 다른 사이트의 https 파일 — 확인 창으로 고른 시작 주소·사용자가 넣은 주소만.
   * 그 밖(자동화 API 포함)은 지금처럼 같은 출처만 받는다
   */
  async openUrl(url: string, given?: string, crossOrigin = false): Promise<void> {
    let name = given || urlName(new URL(url, location.href).href);
    const attempt = beginOpen('url', 'skp');
    const seq = this.stopParse(++this.openSeq);
    this.setBusy(name, -1, '파일 받는 중');
    let file: Blob;
    const ac = (this.urlAbort = new AbortController());
    try {
      // 304차: 같은 출처만 받는다(mode) — 같은 출처 주소가 다른 출처로 넘기면(리다이렉트) 브라우저가 그 요청을 보내기 전에 막아 「받지 못했습니다」
      // (전에는 같은 출처 검사가 첫 주소에만 걸려, 넘긴 곳이 CORS를 열면 다른 출처 파일을 받아 열었다).
      // 다른 사이트 파일은 공용 받기 설정(openUrlInit — CORS, 쿠키·보낸 쪽 주소 없이)이 덮고, 넘겨진 끝 주소는 공용 규칙으로 다시 본다(openUrlFinalAllowed)
      const target = { crossOrigin };
      const res = await fetch(url, { credentials: 'same-origin', mode: 'same-origin', signal: ac.signal, ...openUrlInit(target) });
      if (!openUrlFinalAllowed(res.url ?? '', target, location.href)) throw new Error('넘겨진 주소의 파일은 받지 않습니다.');
      // 355차: 200 아닌 2xx(204·205 빈 몸·206 부분 몸)는 다 받은 파일이 아니다 — 「HTTP n」(전에는 0바이트·조각을 해석했다)
      if (!res.ok || res.status > 203) throw new Error(`HTTP ${res.status}`);
      // 355차: 웹 페이지(로그인·오류 쪽 — content-type HTML)는 해석하지 않는다(전에는 해석기가 「SketchUp 파일이 아닙니다」)
      if (/html/i.test(res.headers?.get('content-type') ?? '')) throw new Error(`HTTP ${res.status} text/html`);
      // 485차: 길이(Content-Length)를 알면 받은 바이트 / 전체를 단계 글에 — 막대는 모름 꼴 그대로(받기 %를 막대에 쓰면 해석 1%로 뒤로 감 — 353차 ①).
      // 압축 응답(Content-Encoding)은 길이가 압축 크기라(읽은 조각은 푼 바이트) 세지 않고, 길이·몸 읽개가 없으면 지금처럼 한 번에. 넘으면 지금 글로
      const total = Number(res.headers?.get('content-length'));
      const reader = total > 0 && !res.headers?.get('content-encoding') ? res.body?.getReader() : undefined;
      if (reader) {
        const parts: Uint8Array[] = [];
        for (let got = 0, r; !(r = await reader.read()).done; ) {
          parts.push(r.value);
          got += r.value.byteLength;
          // 단계 글만 바꾼다(이름·모름 꼴 막대는 그대로라 setBusy와 같은 셈 — setBusy를 부르면 받기를 끊는다, 273차)
          const text = got <= total ? `파일 받는 중 · ${formatBytes(got)} / ${formatBytes(total)}` : '파일 받는 중';
          if (seq === this.openSeq && text !== this.busyText) this.els.busyStage.textContent = this.busyText = text;
        }
        file = new Blob(parts as BlobPart[]);
      } else file = await res.blob();
      // 머리가 없는 덕 타입 응답도 견딘다(서버 이름 없음). 485차: 받은 뒤에(받는 동안 덮개 제목 그대로 — 다시 읽힘 0)
      name = downloadName(res.headers?.get('content-disposition') ?? null, '') || name;
    } catch (e) {
      if (seq === this.openSeq) {
        this.setBusy(null);
        // 313차: 연결이 끊겼으면 브라우저 영어 원문(「Failed to fetch」·「NetworkError …」·「Load failed」) 대신 끊긴 까닭과 다시 시도(이어지면 다시 받는다 — 전에는 쪽 새로 고침뿐).
        // 연결된 때의 받기 실패(404·503·도중 끊김·다른 출처로 넘김 — 304차)는 그대로
        const off = offlineText();
        // 유입 ④-1: 다른 사이트 받기의 TypeError는 그 사이트의 CORS 막힘과 연결 끊김을 가를 수 없다 — 두 까닭을 함께 말하고(remoteFailText), 원래 주소를 새 창으로 여는 단추(내려받아 직접 열기)
        const remote = crossOrigin && e instanceof TypeError;
        this.showNotice('error', mix`"${fileText(name)}" 파일을 받지 못했습니다`, remote ? remoteFailText(url) : off || errorParts(e));
        if (off) this.retryNote('open', () => this.openUrl(url, name, crossOrigin));
        if (remote) this.sourceNote(url);
        attempt.error('fetch_error');
      }
      return;
    }
    if (seq !== this.openSeq) return;
    // 485차: 열었으면 최근 문서에도(SketchUp 처음 화면 최근 목록 — 어디서 온 파일이든 연 파일; 받은 이름·받은 바이트로 파일 열기와 같은 넣기)
    const ok = await this.openBlob(name, file, seq, attempt, () => this.openUrl(url, name, crossOrigin), new URL(url, location.href).href);
    if (ok) void this.keepRecent(file, name);
  }

  /**
   * 유입 ④-1: 막 띄운 다른 사이트 받기 실패 알림의 ✕ 앞에 「원래 주소 열기」(새 창 — 브라우저가 그 파일을 보이거나 내려받는다).
   * 484차: 이름 끝에 새 창 예고(G201 보기 1 — 483차 시작 화면 바닥 링크 꼴; 보이는 글은 이름 안에 그대로 — 2.5.3)
   */
  private sourceNote(url: string): void {
    const x = this.els.notice.lastElementChild as HTMLElement;
    x.before(h('a', { class: 'mini-btn notice-link', href: url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': '원래 주소 열기(새 창)' }, '원래 주소 열기'));
  }

  async openSample(): Promise<void> {
    const attempt = beginOpen('sample', 'skp');
    const seq = this.stopParse(++this.openSeq);
    this.sampleSeq = seq;
    // 예제 이름은 앱이 지은 글이라 앱 글 조각으로(214차 — 파일 글 자리라 다른 언어에서도 「예제 모형」으로 남았다)
    this.setBusy({ file: '예제 모형', ui: true }, -1, '예제 모형 만드는 중');
    let bytes: Uint8Array;
    let name: string;
    let sample: typeof import('./sample') | undefined;
    try {
      // 예제 만들기 도구는 누를 때만 받는다(첫 화면 묶음을 작게)
      sample = await import('./sample');
      // 229차: 받았다(처음 화면 버튼·?sample·다시 시도) — 떠 있는 예제 받기 실패 알림을 닫는다
      this.loadDone('예제 모형');
      // 53차: 예제는 앱이 만든 파일이라 안의 이름(태그·재질·장면 등)과 파일 이름도 화면 언어로 만든다(파일 글은 번역층이 옮기지 않으므로 — 52차).
      // 주소로 바로 열면(?sample) 화면 언어 사전을 받기 전일 수 있어 기다린다
      await uiReady();
      name = uiText(sample.SAMPLE_NAME);
      bytes = await sample.createSampleSkp(uiText);
    } catch (e) {
      if (seq === this.openSeq) {
        this.setBusy(null);
        // 228차: 받지 못했으면 「예제 모형을(를) 불러오지 못했습니다.」와 다시 시도(전에는 브라우저의 영어 글이 알림 글에 들었다). 만들기 실패는 그대로
        if (!sample) this.loadFailed('예제 모형', () => this.openSample(), e);
        else this.showNotice('error', '예제를 만들지 못했습니다', errorParts(e));
        attempt.error('read_error');
      }
      return;
    }
    if (seq !== this.openSeq) return;
    await this.openBlob(name, new Blob([bytes as BlobPart]), seq, attempt, () => this.openSample());
  }

  /** 여는 중인 파일을 그만 연다(해석 중이면 워커를 끝낸다). 열려 있던 문서는 그대로 둔다 */
  cancelOpen(): void {
    // 491차: 큰 모형을 화면에 나눠 올리는 단계(앞 문서는 이미 내림 — 돌아갈 수 없고 코어 올리기도 멈출 수 없음)면 덮개만 걷고 열기는 끝까지(최근 문서에 듦).
    // 근거 Microsoft 진행 막대 지침 「Cancel button」(앞 상태로 돌아갈 때만 Cancel — 아니면 반쯤 한 일을 그대로 두는 Stop)·Apple HIG(멈출 수 있을 때만). 전에는 연 문서를 버린 열기로 셈했다
    if (this.uploadSeq && this.uploadSeq === this.openSeq) {
      this.uploadSeq = 0;
      this.setBusy(null);
      return;
    }
    this.openSeq++;
    this.client.cancel();
    this.parsingSeq = 0;
    this.setBusy(null);
  }

  /** 491차: 문서를 화면에 올린(setDoc) 열기의 차례 번호 — 덮개를 걷으면 0(남은 올리기 진행이 덮개를 다시 띄우지 않게) */
  private uploadSeq = 0;
  /** 491차: 덮개 단추에 쓴 원문(「취소」·「닫기」 — 번역층이 옮긴 글과 견주지 않게) */
  private busyLabel = '취소';

  /**
   * 349차: 받거나 읽은 뒤 해석하는 열기 입구(최근 문서·주소·예제·공유)가 차례 번호를 잡는 자리 — 앞 파일을 아직 해석 중이면 여기서 멈춘다(openBlob 첫머리와 같은 꼴:
   * 해석 워커를 끝내고 기다리던 요청은 실패로, 앞 열기는 차례 번호로 조용히 버림). 전에는 덮개 밖 뒤 열기(예제 열기 단추·최근 문서 줄·주소 「다시 시도」·넣은 화면 손잡이)가
   * 받거나 읽거나 만드는 동안 앞 해석 워커가 앞 파일을 계속 해석했다(결과만 버림 — NC 335차 꼴). 받은 차례 번호를 그대로 돌려준다
   */
  private stopParse(seq: number): number {
    if (this.parsingSeq) this.client.cancel();
    return seq;
  }

  private parsingSeq = 0;

  /**
   * 파일 해석(Blob·File은 복사 없이 워커로 넘어간다). seq가 더 새 요청에 밀리면 결과를 버린다. 열어 보였으면 true.
   * again(229차): 그 열기를 처음부터 다시 하는 함수(예제·최근 문서·주소 — 3D 보기 조각을 받지 못한 알림의 다시 시도). 고르거나 끌어 놓은 파일은 바이트를 쥐지 않아 없다
   */
  private async openBlob(name: string, file: Blob, seq: number, attempt: OpenAttempt, again?: () => unknown, url?: string): Promise<boolean> {
    const size = file.size;
    this.setBusy(name, 0.01, '해석 준비 중');
    // 앞 파일을 아직 해석 중이면 멈추고(동기 해석이라 기다리면 늦어진다) 새 파일을 읽는다
    if (this.parsingSeq) this.client.cancel();
    this.parsingSeq = seq;
    // 3D 뷰어 코어를 워커 해석과 함께 받기 시작한다(첫 문서만 — 실패는 아래 ensureViewer가 알린다)
    if (!this.viewer) void loadViewerCore().catch(() => undefined);
    // 측정 도구 조각도 함께(처음 켤 때 기다리지 않게 — 실패는 처음 켤 때 알린다)
    if (!this.measureTool) void loadMeasure().catch(() => undefined);
    // 열려 있던 큰 모형의 무늬 다시 손질은 이 열기가 끝날 때까지 멈춘다
    this.ctxWatch?.pause();
    let res: ParseResult | undefined;
    try {
      res = await this.client.open(
        name,
        file,
        (f, stage) => {
          if (seq === this.openSeq) this.setBusy(name, f, stage);
        },
        // 큰 모형 놓기·문맥 복구 조각도 함께 받는다(받지 못하면 놓지 않는다). 받으면 워커에 알린다 — 62차: 워커는 그 뒤에만 색 바꾸기를 첫 그림 뒤로 미룬다
        // (미룬 무늬는 그 조각이 손질해 준다 — 61차는 받지 못하면 그 무늬가 평균색으로 남았다)
        { textureLimit: this.texLimits.limit, defer: loadRelease() },
      );
      if (seq !== this.openSeq) return false;
      // 아직 읽지 못하는 옛 판(글은 해석 워커가 만든다 — 62차, worker/notice.ts unsupportedNotice)
      const old = res.unsupported;
      if (old) {
        attempt.error('unsupported');
        this.showNotice('warn', old.title, old.text);
        return false;
      }
      // 479차: 깨지지 않은 빈 모형(info)은 SketchUp처럼 그 모형을 문서로 연다(앞 문서를 바꿈 — Windows SketchUp의 열기는 열린 모형을 닫고 새 파일만 남김,
      // 빈 모형도 빈 화면으로 엶). 전에는 열지 못함처럼 앞 문서를 두고 안내만 띄워 제목·3D 보기(앞 모형)와 안내(빈 모형)가 어긋났다. 열지 못한 것(오류)은 255차 그대로
      const blank = !sceneHasGeometry(res.scene);
      if (blank && res.empty?.kind !== 'info') {
        attempt.error('empty');
        // 알림 글은 해석 워커가 만든다(53차 — worker/notice.ts emptySceneNotice)
        // (워커가 같은 sceneHasGeometry로 가려 그릴 것이 없는 장면이면 늘 단다)
        const n = res.empty;
        if (n) this.showNotice(n.kind, n.title, n.text);
        return false;
      }
      // GPU에 올리기: 작은 모형은 한 번에(그 전에 단계 글을 한 번 그린다), 큰 모형은 프레임마다 나눠 올리며 실제 진행을 보인다.
      // 353차(진행 감사 ①): 큰 모형 올리기는 해석이 닿은 자리(98% 꼴)부터 100%까지 잇는다 — 전에는 0%로 돌아가 같은 열기 안에서 진행이 뒤로 갔다(묶음 수는 단계 글에)
      const from = this.busyAt;
      // 504차: 첫 문서가 3D 보기 코어를 아직 받는 중이면(sceneCamera — 코어와 함께 받는다) 얼마나 걸릴지 모르므로 모름 꼴. 전에는 받는 동안 99%에 멈춰 있었다
      // (Apple HIG Progress indicators: 앞 90%를 금방, 나머지를 오래 보이면 멈춘 것처럼 보인다). 받은 뒤 큰 모형은 아래에서 from부터 잇는다
      this.setBusy(name, !sceneCamera ? -1 : isBigScene(res) ? from : 0.99, '화면에 올리는 중');
      // 545차: 숨은 탭(뒤쪽 탭으로 연 공유용 HTML·링크)은 그림 틀이 돌지 않아 여기서 탭을 볼 때까지 멈췄다 — 그릴 글도 없으니 기다리지 않는다
      await new Promise<void>((r) => (document.hidden ? r() : requestAnimationFrame(() => setTimeout(r, 0))));
      if (seq !== this.openSeq) return false;
      // 코어를 아직 못 받았으면 기다린다(받지 못하면 '3D 보기를 열 수 없습니다' 알림, 열려 있던 문서는 그대로)
      if (!(await this.ensureViewer(again)) || seq !== this.openSeq) return false;
      // 큰 모형은 푼 무늬 그림을 올린 뒤 놓는다(색 바꾼 무늬는 원래 바이트를 쥐었다가 문맥을 되찾으면 다시 손질한다 — release.ts, 29차부터 파일을 다시 읽지 않아 주소로 받은 파일도)
      const rel = isBigScene(res) ? await loadRelease().catch(() => null) : null;
      if (seq !== this.openSeq) return false;
      const doc = createDoc(name, size, res, { makeUrl: (b, mime) => URL.createObjectURL(new Blob([b as BlobPart], { type: mime })) });
      // 유입 ④-1: 주소로 받은 파일은 그 주소를 둔다(정보 탭 「링크 복사」 — 끌어 놓기·고르기·최근 문서로 연 파일은 주소가 없다)
      if (url) doc.url = url;
      // 유입 ④-2: 연 원본 파일 그대로(고른·놓은 파일·최근 문서·주소로 받은 파일·예제 — 정보 탭 「공유용 HTML로 저장」, 559차 「3D 파일 저장」).
      // 559차: 크기를 가리지 않는다 — 전에는 공유 한도(200 MiB)보다 크면 쥐지 않았다(그 한도는 공유 조각이 크기로 알린다)
      doc.source = file;
      // 파일 내용 지문(SHA-256 — 안내를 파일별로 기억하는 열쇠): 워커가 결과를 보낸 뒤 파일을 덩이씩 읽으며 구해 보낸다(못 구하면 null)
      this.docPrint = res.print ?? null;
      this.uploadSeq = seq;
      const uploaded = this.setDoc(
        doc,
        (done, total) => {
          if (seq === this.openSeq && this.uploadSeq === seq) this.setBusy(name, from + (1 - from) * (total ? done / total : 1), `화면에 올리는 중 · 묶음 ${fmtCount(done)}/${fmtCount(total)}`);
        },
        rel,
      );
      // 287차: 화면이 이 문서로 바뀌었으면 앞 문서의 지문은 버린다(지문 워커를 끝냄 — 전에는 다음 문서를 연 뒤에도 앞 큰 파일의 지문을 끝까지 구했다).
      // 이 문서의 것은 지문을 받을 때까지만 쥔다(버리기 함수는 지문을 기다리는 요청 — 그 파일 — 을 쥔다)
      if (this.doc === doc) {
        this.dropPrint?.();
        const drop = (this.dropPrint = res.dropPrint ?? null);
        const letGo = (): void => {
          if (this.dropPrint === drop) this.dropPrint = null;
        };
        void res.print?.then(letGo, letGo);
      }
      // 일부만 읽었거나 고쳐 읽은 파일·한도에 걸린 모형의 알림(글은 해석 워커가 만든다 — worker/notice.ts)
      if (res.notice) this.showNotice('warn', res.notice.title, res.notice.text);
      // 311차: 그릴 것이 모두 숨긴 형상인 모형(빈 3D 보기)의 안내 — 워커가 만든다(worker/notice.ts hiddenOnlyNotice, 전에는 알림 없이 빈 화면)
      else if (res.empty) this.showNotice(res.empty.kind, res.empty.title, res.empty.text);
      await uploaded;
      if (seq !== this.openSeq || this.doc !== doc) return false;
      if (blank) attempt.error('empty');
      else attempt.success();
      return true;
    } catch (e) {
      if (seq !== this.openSeq) return false;
      // 303차: 해석 워커 스크립트를 받지 못함(새 판 배포 뒤 옛 탭 — client.ts)은 3D 보기 조각과 같은 글·다시 시도(또 받지 못하면 새로 고침 — ensureViewer 꼴)
      const chunk = isChunkLoadError(e);
      this.showNotice('error', mix`"${fileText(name)}" 파일을 열지 못했습니다`, chunk ? chunkFailText('viewer', navigator.onLine !== false) : errorParts(e));
      if (chunk && again) this.retryNote('viewer', again);
      attempt.error('parse_error');
      return false;
    } finally {
      if (this.parsingSeq === seq) this.parsingSeq = 0;
      if (this.uploadSeq === seq) this.uploadSeq = 0;
      // 262차: 받은 결과를 문서로 보이지 않고 끝냈으면(밀림·옛 판·빈 장면·3D 보기 없음·문서 만들기 실패) 그 무늬 그림(ImageBitmap)을 닫는다 — 전에는 GC까지 GPU·화면 밖 메모리를 쥐었다
      // 273차: 그 파일의 지문도 버린다(dropPrint — 지문 워커를 끝냄. 전에는 「취소」·밀린 큰 파일의 지문을 끝까지 구했다)
      if (res && this.doc?.scene !== res.scene) {
        revokeImages({ scene: res.scene, images: null });
        res.dropPrint?.();
      }
      // 열지 못해 앞 문서가 그대로면 덮개를 숨기며 멈춘 다시 손질을 잇는다(setBusy)
      if (seq === this.openSeq) this.setBusy(null);
    }
  }

  /**
   * 문서를 뷰어에 올린다. 큰 장면(삼각형+선분 INCREMENTAL_PRIMS 이상 또는 묶음 INCREMENTAL_ITEMS 이상)은
   * 코어의 나눠 올리기(프레임마다 8 ms)로 올리고 progress(올린 묶음, 전체)를 알린다. 올리기가 끝나면 풀리는 약속을 돌려준다.
   * release(큰 모형 놓기·문맥 복구 조각)를 주면 큰 모형의 푼 무늬 그림을 올린 뒤 놓고, 색 바꾼 무늬의 원래 바이트를 쥐었다가 문맥을 되찾으면 다시 손질한다.
   * 놓은 장면 객체는 이 문서에만 쓰고 setScene에 다시 주지 않는다(다시 열면 새 장면)
   */
  private setDoc(d: SkpDoc, progress?: (done: number, total: number) => void, release?: typeof import('./release') | null): Promise<void> {
    // 뷰어는 openBlob이 먼저 만든다(ensureViewer — 코어를 나눠 받는다)
    const v = this.viewer;
    if (!v) {
      revokeImages(d);
      return Promise.resolve();
    }
    this.closeNotice();
    this.stopSlideshow();
    this.exportDialog?.close();
    this.meshDialog?.close();
    // 483차: 주소의 ?open= 링크 파일이 아닌 문서로 바꾸면 주소에서 ?open을 뺀다(MDN replaceState — 지금 기록 항목의 주소를 지금 상태로; 전에는 새로 고침이 링크 파일을 다시 열었다)
    // 484차: 예제 열기로 연 문서가 아니면 ?sample도 함께 뺀다(같은 꼴 — 전에는 새로 고침이 예제를 다시 만들어 열었다; 예제를 다시 열면·열기가 실패하면 그대로)
    const link = parseLaunch(location.search, document.baseURI);
    const stale = !('url' in link) || new URL(link.url, location.href).href !== d.url ? ['open'] : [];
    this.dropArgs(this.sampleSeq === this.openSeq ? stale : [...stale, 'sample']);
    // 앞 문서의 겹친 것 목록(그 문서의 고르기). 293차: Esc처럼 닫아 목록 안 초점은 3D 보기로(전에는 목록을 연 채 끌어 놓은 새 문서가 목록과 함께 초점을 문서로 뺐다 —
    // 열린 목록은 바깥 초점에 닫히므로 초점은 목록 안이다. 목록의 close는 초점 사건이 부르는 몸통이라 초점을 옮기지 않는다 — keytrap249)
    this.pickList?.dismiss();
    // 앞 문서의 장면 전환·이전 보기 움직임은 여기서 끝낸다(그 끝 알림이 새 문서에 2점 투시·보기 기록을 남기지 않게 — 54차, 코어 flyTo는 새 장면이 가져가면 늦게 풀린다)
    this.stopCameraAnim();
    // 걷기·2점 투시는 새 문서에서 끈다(카메라 띠는 열려 있으면 그대로)
    if (this.walking) {
      this.walking = false;
      v.setNavigation('orbit');
    }
    this.twoPointOn = false;
    this.curveCenters.clear();
    this.measureLog = [];
    // 앞 문서의 굴림·렌즈 이동(2점 투시)은 없애고 원근·기본 시야각으로(카메라가 없는 새 문서의 전체 보기가 넓은 시야각·기운 화면·옮긴 렌즈를 물려받지 않게).
    // 523차: 앞 문서의 평행 투영·장면 시야각·시야각 칸 값도 — 처음 연 문서와 같은 바탕(파일 카메라가 있으면 아래에서 그것으로)
    const fresh = sceneCamera!.freshDocCamera(v.getCamera());
    if (fresh) v.setCamera(fresh);
    this.projection = 'perspective';
    this.sceneFit = null;
    const old = this.doc;
    old?.compare?.drop();
    old?.plates?.drop();
    old?.sheets?.stop();
    this.doc = d;
    // 앞 문서의 나눠 올리기를 기다리던 것은 끝낸다
    this.uploadDone?.();
    this.uploadDone = null;
    this.rangedIds.clear();
    const big = isBigScene(d);
    const done = new Promise<void>((resolve) => {
      if (!big) {
        resolve();
        return;
      }
      this.uploadDone = resolve;
    });
    // 큰 모형 놓기: 무늬 그림 바이트를 Blob으로 쥐어 두고(색 바꾼 무늬는 장면에서 빼고, 나머지는 코어가 올린 뒤 지운다) 되찾을 때 다시 준다(release.ts prepareRelease)
    const rel = big && release ? release : null;
    const held = rel ? rel.prepareRelease(d) : [];
    // 앞 문서의 다시 손질은 거둔다(놓아 올렸으면 아래에서 이 문서의 것을 준다)
    this.ctxWatch?.setSource(null);
    if (big)
      v.setScene(d.scene, {
        incremental: true,
        onProgress: (n, total) => {
          progress?.(n, total);
          if (n >= total && this.doc === d) {
            this.uploadDone?.();
            this.uploadDone = null;
          }
        },
        ...(rel ? { release: rel.RELEASE_OPTIONS } : {}),
      });
    else v.setScene(d.scene);
    // 코어가 빼거나 고쳐 그린 깨진 입력(0.50.0 — setScene 안에서 정한다, 멀쩡하면 빈 배열): 정보 탭 경고 칸·상태 줄 경고 수에 잇는다
    d.coreIssues = v.sceneIssues;
    // 107차: 코어 격자 축선을 이 문서의 그리기 축(파일의 축) 자리에 — 기본 축이면 세계 원점·세계 축(코어는 새 장면에도 앞 문서의 틀을 남긴다. annotations.ts — 코어와 함께 받음).
    // 114차: 그 앞에 좌표축(왼쪽 아래 축 표시·장면 안 축선 — 117차부터 격자가 보여도)을 문서 스타일의 축 보이기로(칸이 없으면 켬 — 도구 막대는 끝의 refreshChrome)
    annotating?.showDocAxes(v, d);
    // 61차: setSource는 해석 워커가 첫 그림 뒤로 미룬 색 바꾸기도 손질해 준다(ContextWatch.fill — 62차부터 워커는 놓기 조각을 받았다고 알린 뒤에만 미룬다)
    if (rel) this.watchContext(rel, v).setSource({ scene: d.scene, textures: held, textureLimit: this.texLimits.limit });
    // 장면을 올리면 코어가 겉모습(선 색)을 풀었다 — 끝의 applyTheme에서 다시 건다
    this.lineContrast.reset();
    v.setRenderMode(this.renderMode);
    v.highlight(null);
    v.highlightRanges(null);
    v.setHighlightSegments(null);
    this.measureTool?.clear();
    // 안내와 되돌리기 목록은 그 모형의 것이라 새 문서면 비우고, 이 브라우저에 기억한 그 파일의 안내를 되살린다(파일 내용 지문으로)
    this.measureTool?.openFile(this.docPrint);
    this.vcb.setUnits(d.units);
    // 파일에서 숨긴 태그·태그 폴더는 처음부터 숨긴다
    this.applyTagVisibility(false);
    // 부드러운 모서리·숨긴 형상은 처음에 숨긴다(장면 범위에는 들어 있지 않다)
    this.refreshItemVisibility();
    this.isolatedOn = false;
    this.ghostOn = 0;
    this.userMoved = false;
    // 파일이 기억한 보기: 스타일의 그리기 방식, 활성 모형 단면, 처음 카메라(모형을 실제로 보여 줄 때만), 지금 장면
    // 523차: 스타일에 그리기 방식이 없으면(예제 모형·옛 판) 앞 문서의 방식을 이어 쓰지 않고 기본(처음 연 문서와 같게 — 460차 외곽선 굵기 꼴)
    const mode = renderModeForStyle(d.style) ?? 'shadedEdges';
    this.renderMode = mode;
    v.setRenderMode(mode);
    // 스타일의 외곽선·태그 색(장면을 올리면 겉모습이 풀린다)
    this.applyStyleLooks(d.style, true);
    // 해 조명·그림자(파일의 그림자 보이기·해로 음영)와 안개(스타일)
    this.activeShadow = d.shadow;
    this.shadowsOn = d.shadow?.display === true;
    this.fogStyle = d.style;
    this.fogOn = d.style?.fog === true;
    this.applyLighting();
    // 주변 가림은 고른 값을 이어 가고, 움직이는 동안 끄기 기본은 이 문서 크기를 따른다
    this.applyAmbientOcclusion();
    // 잘린 면 채우기: 모형 스타일의 단면 채우기(장면 스타일이 바꿀 수 있다)
    this.sectionFill = sectionFillOf(d.style, d.info.major);
    // 활성 단면 모두(모형 단면은 모형 전체, 그룹 안 단면은 그 그룹만)
    const secs = initialSections(d.scene.meta);
    if (secs.length) this.applyFileSections(secs);
    const first = sceneCamera!.initialView(d.scene.meta, d.scene.bounds, v.canvas.clientWidth, v.canvas.clientHeight, v.getCamera().fovY);
    if (first) {
      v.setCamera(first.camera);
      this.syncTwoPoint(); // 541차: 2점 투시로 저장한 파일도 눌림으로 열리고, 돌리면 렌즈 이동을 되돌린다
      this.sceneFit = first.fit;
      this.projection = first.camera.projection;
      this.userMoved = true;
    } else v.fit(false); // 76차: 장면을 올릴 때 코어가 맞춘 것은 숨기기 전(부드러운 모서리·숨긴 형상·숨긴 태그까지 든) 범위였다 — 숨긴 뒤 다시(해석기 장면 fitRange 'visible')
    // 555차: 처음 보기를 곧바로 첫 칸으로 — 전에는 코어의 카메라 알림을 기다려, 카메라가 앞 문서와 같으면(같은 파일을 다시 엶) 첫 칸이 없어 돌린 뒤 「이전 보기」로 돌아올 수 없었다
    this.history.reset(v.getCamera(), this.sceneFit);
    d.page = openingPage(d.scene.meta);
    this.pageShort = false;
    // 배경: 모형 스타일의 배경 색(장면을 고르면 그 장면 스타일의 색으로 바뀐다)
    this.styleBg = styleBackground(d.style);
    this.styleSky = skyBackground(d.style);
    this.styleEdge = d.style?.edgeColor ?? null;
    this.styleEdgeMode = d.style?.edgeColorMode ?? null;
    this.applyTheme();
    this.labels?.setData(d.texts, d.dimensions, d.scene.units, d.units, d.sectionPlanesRaw);
    this.marks?.setData(d.annotationMarks);
    this.refreshAnnotations();
    if (old && old !== d) revokeImages(old);
    this.panel.show(d);
    this.renderSceneTabs();
    // 342차(WCAG 1.3.2·2.4.2): 문서 제목은 CSS로 못 가둔다 — 가둘 이름은 FSI…PDI로(U+202E 이름이 「 - 앱 이름」까지 뒤집었다)
    document.title = `${isolateText(d.name)} - ${APP_TITLE}`;
    this.refreshChrome();
    this.refitScene(); // 555차: 처음 보기는 패널이 나타나기 전의 폭에 맞췄다
    return done;
  }

  /**
   * 뷰어를 한 번 만든다(코어 입구를 처음에 받는다). 받지 못했거나 WebGL2를 쓸 수 없으면 알리고 false.
   * 229차: 조각을 받지 못했고 다시 열 길(again — openBlob)이 있으면 그 알림에 다시 시도(누르면 그 열기를 처음부터). 만들면 떠 있는 3D 보기 실패 알림을 닫는다(다른 길로 받음)
   */
  private async ensureViewer(again?: () => unknown): Promise<boolean> {
    if (this.viewer) return true;
    try {
      const { Viewer3d, dragStartPx } = await loadViewerCore();
      // 기다리는 사이 다른 열기가 먼저 만들었으면 그것을 쓴다
      if (this.viewer) return true;
      const v = new Viewer3d(this.els.viewHost, {
        theme: viewerTheme(this.theme, this.backdrop),
        projection: this.projection,
        renderMode: this.renderMode,
        viewCubeSize: this.viewCubeSize(),
        textureLimit: this.texLimits.limit,
        textureBudget: this.texLimits.budget,
        // 움직임 줄이기(47차 — WCAG 2.3.3): 코어 0.48.0 'auto'가 prefers-reduced-motion을 듣고 연 뒤 바꾼 설정도 따른다
        // (뷰 큐브·키 F·1~7·맞춰 보기와 앱의 장면 전환·이전·다음 보기 — 앱은 flyTo로 옮긴다)
        animate: 'auto',
      });
      v.onPick((p, e) => this.onPick(p, e));
      // 키보드 고르기(가상 커서 — 고르기 선택은 위 onPick과 같다, keypick.ts PICK_CYCLE)와 줄자·각도기 키보드 점 찍기(59차 — 측정 도구)
      if (keyPicking) this.keyPick = new keyPicking.KeyPick(v, this.els.viewHost, () => this.doc, this);
      // 겹친 것 고르기 목록(onPick의 측정·걷기 조건과 같을 때만 열고 고른다). 고른 것은 목록이 보인 그대로 onPick과 같은 길로
      // (안내 고르기·두 번 누르기 판별 없이 — 57차). 줄 미리 강조와 닫을 때 되돌리기는 고를 때와 같은 강조 길(58차)
      if (pickListing)
        this.pickList = new pickListing.PickList(v, () => this.doc, {
          allowed: () => !!this.doc && !this.measureTool?.active && !this.walking,
          choose: (p, sel) => this.selectPicked(this.doc!, p, sel),
          preview: (sel) => this.paintSelection(sel),
        });
      // 단면 상태(앱 단추·슬라이더·새 장면으로 꺼짐 등)는 코어 알림으로 도구 막대에 맞춘다
      v.onSectionChange(() => {
        this.refreshToolbar();
        this.refreshAnnotations();
        this.meshDialog?.refresh();
      });
      v.onCameraChange((c) => this.onCamera(c));
      this.watchCanvas(v, dragStartPx);
      this.viewer = v;
      this.overlay = new sceneCamera!.Overlay(this.els.viewHost);
      this.overlay.attach(v);
      this.overlay.set('frame', () => sceneCamera!.paintSceneFrame(v, this.sceneFit));
      // 글·치수 라벨(코어 입구와 함께 받은 조각 — 코어를 받았으면 있다). 형상 뒤의 글·치수는 숨긴다(카메라가 멈추면 라벨 기준점에서 코어 고르기로 판정)
      if (annotating) {
        this.labels = new annotating.AnnotationLabels(this.overlay);
        this.labels.setOcclusion((p, x, y, f) => this.labelOccluded(p, x, y, f));
        this.labels.setPicture(v);
      }
      // 치수·지시선 끝 표시는 조각을 받는 대로(45차 — 첫 화면 조각에서 뺐다. 받은 뒤 지금 문서의 표시를 넣고 다시 그린다)
      const ov = this.overlay;
      void import('./dimmarks').then(
        ({ AnnotationMarks }) => {
          if (this.overlay !== ov) return;
          const m = new AnnotationMarks(ov);
          m.setOcclusion((p, x, y, f) => this.labelOccluded(p, x, y, f));
          this.marks = m;
          if (this.doc) m.setData(this.doc.annotationMarks);
          this.refreshMarks();
        },
        () => undefined,
      );
      // 측정 도구는 조각을 받는 대로 만든다(문서를 열 때 받기 시작했다 — 받지 못했으면 처음 켤 때 다시 받고 알린다)
      void this.ensureMeasureTool().catch(() => undefined);
      // 그래픽 문맥 잃음·되찾음 안내도 조각을 받는 대로(받지 못하면 안내 없이 코어가 스스로 다시 그린다)
      void loadRelease().then(
        (m) => this.watchContext(m, v),
        () => undefined,
      );
      this.loadDone('viewer');
      return true;
    } catch (e) {
      const chunk = isChunkLoadError(e);
      this.showNotice('error', '3D 보기를 열 수 없습니다', chunk ? chunkFailText('viewer', navigator.onLine !== false) : errorParts(e));
      // 다시 해도 같은 오류(WebGL2 없음 등)와 다시 열 길이 없는 파일(고르기·끌어 놓기 — 글이 「파일을 다시 여세요」)은 글만
      if (chunk && again) this.retryNote('viewer', again);
      return false;
    }
  }

  /**
   * 그래픽 문맥 잃음·되찾음 지켜보기를 한 번 만든다(release.ts ContextWatch): 잃으면 짧은 안내, 되찾으면 라벨·치수 끝 표시의 가림 판정을 다시 하며,
   * 놓아 올린 큰 모형이면 쥐어 둔 색 바꾼 무늬를 다시 손질해 준다. 안내는 코어가 무늬까지 다 올렸다고 알릴 때(0.29.0 onContextRestoreDone) 거두고,
   * 그 안내가 아직 떠 있을 때만 거둔다(다른 알림으로 바뀌었거나 닫았으면 그대로)
   */
  private watchContext(m: typeof import('./release'), v: Viewer3d): ContextWatch {
    if (this.ctxWatch) return this.ctxWatch;
    this.ctxWatch = new m.ContextWatch(v, {
      show: (kind, title, text) => {
        // 잃음·되찾는 중(info)은 가벼운 글이라 떠 있는 경고·오류를 덮지 않고(159차 — 덮은 뒤 거두면 상자가 비어 그 경고를 아주 잃었다), 일부 실패(warn)는 지금처럼.
        // 띄웠을 때만 쥔다 — 못 띄웠는데 지금 알림을 쥐면 거둘 때 남의 경고를 닫는다
        if (this.showNotice(kind, title, text, kind === 'info')) this.ctxNotice = this.notice;
      },
      hide: () => {
        if (this.ctxNotice && this.notice === this.ctxNotice) this.closeNotice();
        this.ctxNotice = null;
      },
      refresh: () => {
        this.labels?.resetOcclusion();
        this.marks?.resetOcclusion();
      },
    });
    return this.ctxWatch;
  }

  /**
   * 측정 도구를 한 번 만든다(조각을 처음에 받는다 — 문서를 열 때 받기 시작한다). 뷰어가 아직 없으면 null, 받지 못하면 거부.
   * 받는 사이 다른 부름이 먼저 만들었으면 그것을 준다
   */
  private async ensureMeasureTool(): Promise<MeasureTool | null> {
    if (this.measureTool) return this.measureTool;
    const { MeasureTool } = await loadMeasure();
    // 229차: 받았다(버튼·다시 시도·뷰어를 만들 때) — 떠 있는 측정 도구 실패 알림을 닫는다
    this.loadDone('measure');
    const v = this.viewer;
    const o = this.overlay;
    if (this.measureTool || !v || !o) return this.measureTool;
    const tool = new MeasureTool(v, o, {
      getScene: () => this.doc?.scene ?? null,
      skipPick: (id) => ['dimensions', 'texts'].includes(this.doc?.annotationKind.get(id) ?? ''),
      getUnits: () => this.doc?.units ?? DEFAULT_UNITS,
      onResult: (r) => this.onMeasure(r),
      onHint: (t) => {
        this.measureHint = t;
        this.refreshStatus();
        this.panel.refreshSelection();
      },
      // 추론 잠금·화살표로 고정한 각도기 평면: 상태 줄·측정 띠의 잠금 안내와 잠금 단추
      onLock: () => this.refreshStatus(),
      // 안내 두기 켜고 끄기·안내점·안내선 수: 측정 띠 단추·측정값 칸의 안내 수
      onGuides: () => this.refreshStatus(),
      // 292차: 파일별 안내를 이 브라우저에 기억하지 못함(글은 측정 조각) — 경고, 떠 있는 경고·오류는 덮지 않는 가벼운 글(못 띄우면 측정 도구가 다음 실패에 다시)
      onSaveFail: (t) => this.showNotice('warn', t, '', true),
      // 377차: 다시 기억했으면(저장 공간이 다시 생김) 떠 있는 그 알림을 닫는다 — 전에는 「다시 열면 이번에 둔 안내는 없습니다」가 거짓이 된 뒤에도 남았다(사용자가 닫았거나 다른 알림이면 그대로)
      onSaveOk: (t) => {
        if (this.notice?.title[0] === t) this.closeNotice();
      },
      // 고르기 상자·모두 고르기(Ctrl+A·⌘A)로 안내를 고르면 고른 형상은 푼다(누르기로 고른 것은 onPick이 푼다)
      onGuidePick: () => this.applySelection(null, false),
      // 모두 풀기(Ctrl+T·Shift+⌘A): 고른 형상도 푼다(고른 것이 없었으면 키는 브라우저 몫)
      onSelectNone: () => !!this.doc?.selection && (this.applySelection(null, false), true),
      // 결과 글·툴팁이 3D 보기 위에 뜬 것(측정 띠와 그 위 기록·알림, 측정값 칸, 장면 탭, 카메라 띠, 걷기 조이스틱 — 뷰 큐브는 측정 도구가 찾는다) 밑에 숨지 않게 비켜 둔다
      labelAvoid: () => [this.els.measureBar, this.vcb.el, this.els.sceneTabs, this.els.measureLog, this.els.measureFlash, this.els.camBar, this.stick.el],
      // 결과 글은 먼저 그린 모형 글·치수 라벨(덧그림 층에서 측정 도구보다 앞)과 겹쳐도 비킨다
      placedLabels: () => this.labels?.placements ?? [],
      guideKey: this.guideKey,
      touch: () => !!this.coarseQuery?.matches,
      curveCenter: (id, seg) => this.curveCenter(id, seg),
      // 그리기 축을 옮겼으면(모형, 또는 그리기 축을 기억하는 장면을 고른 뒤 그 장면 — 73차) 줄자·각도기의 축 고정·기본 평면·축 성분이 그 축을 따른다
      getAxes: () => {
        const a = this.doc?.drawAxes;
        return a ? { x: a.x, y: a.y, z: a.z } : null;
      },
      // 측정값 칸: 줄자 진행 중이면 시작점 → 커서 길이, 다 재면 그 거리(모형 단위 글). 각도기는 커서 각도·결과 각도
      onLive: (value, kind, tolerance) => {
        const d = this.doc;
        this.vcb.setKind(kind);
        this.vcb.setLive(value === null || !d ? '' : kind === 'angle' ? formatAngle(value, d.units, { tolerance }) : formatLength(value * mmPerSceneUnit(d.scene.units), d.units, { tolerance }));
      },
      // 툴팁은 지금 화면 언어의 글로 재어 놓는다(번역층이 나중에 바꾸면 한국어 크기로 놓여 휴대폰 폭에서 잘렸다)
      localize: uiText,
    });
    this.measureTool = tool;
    // 측정 띠의 안내 되돌리기·다시 하기 단추(측정값 칸 줄)
    tool.mountUndo(this.vcb.el);
    // 측정 띠 위의 잠글 방향 고르기 줄(한 손 잠금 — 잠금 단추를 눌렀는데 맞춘 방향이 없을 때)
    // 줄을 펼치는 방향 잠금 버튼도 넘긴다(187차 — 펼침 aria-expanded·aria-controls는 측정 조각이 줄을 여닫는 자리에서)
    tool.mountLockMenu(this.els.measureBar, this.els.measureLock);
    // 고른 것 카드의 고른 안내 지우기 단추(고르기 도구로 고른 안내 — 선택 해제 ✕ 앞)
    const selActs = this.els.selBar.querySelector<HTMLElement>('.mb-acts');
    if (selActs) tool.mountGuideDelete(selActs);
    // 손가락 기기의 휴대폰 도구 막대: 패널 단추 앞 빈자리에 안내 모두 고르기(32차 — 자리가 없으면 숨기고 보기 설정 메뉴 항목으로)
    const gap = this.els.toolbar.querySelector<HTMLElement>(':scope > .spacer');
    if (gap) tool.mountToolbarSelectAll(gap);
    // 문서를 연 뒤에 받았으면 그 파일의 안내를 되살린다
    if (this.doc) tool.openFile(this.docPrint);
    return tool;
  }

  private viewCubeSize(): number {
    return this.phoneQuery?.matches ? VIEW_CUBE_NARROW : VIEW_CUBE_WIDE;
  }

  // ───────────────────────── 고르기·측정 ─────────────────────────

  /**
   * 3D 보기 입력 엿보기: 사용자가 보기를 직접 움직였는지(Alt·두 번 누르기는 코어의 onPick 두 번째 인자로 받는다).
   * dragStartPx는 코어 입구와 함께 받은 코어의 끌기 시작 거리(103차 — 첫 화면이 코어 pointer 모듈을 바로 가져오지 않게, core.ts loadViewerCore)
   */
  private watchCanvas(v: Viewer3d, dragStartPx: (pointerType: string) => number): void {
    const cv = v.canvas;
    let down: { x: number; y: number } | null = null;
    cv.addEventListener('pointerdown', (e) => {
      down = { x: e.clientX, y: e.clientY };
      // 3D를 만지면 장면 재생을 멈춘다(SketchUp처럼)
      this.stopSlideshow();
    });
    cv.addEventListener('pointermove', (e) => {
      // 코어와 같은 끌기 시작 거리(터치 10화소): 그 안의 손가락 떨림은 누르기라 보기를 움직이지 않는다
      if (down && e.buttons && Math.hypot(e.clientX - down.x, e.clientY - down.y) >= dragStartPx(e.pointerType)) this.userMoved = true;
    });
    cv.addEventListener('pointerup', () => (down = null));
    // 539차: 코어보다 먼저(캡처) — 재생을 멈춘 자리에서 굴린다(코어 휠은 옮기던 카메라를 끝 자리로 마친 뒤 굴려, 전환이 길면 보던 곳에서 장면 끝으로 튀었다)
    cv.addEventListener('wheel', () => this.viewTouched(true), { passive: true, capture: true });
    const cube = v.host.querySelector<HTMLElement>('.v3d-cube');
    // 뷰 큐브 누르기·가운데 단추 두 번 누르기(코어의 표준 뷰·전체 보기)도 넓힌 시야각을 먼저 되돌린다.
    // 코어보다 먼저 받도록 보기 바탕의 캡처 단계에서 본다(코어와 같은 문턱: 큐브 끌기 3화소·손가락 10화소, 가운데 두 번 420 ms·8화소)
    // 300차: 큐브는 주 버튼만(코어도 그렇다) — 전에는 오른쪽·가운데·펜 옆 버튼 누름이 보기를 바꾸지 않고 「보기를 움직였음」만 지워,
    // 그 뒤 시트 높이가 바뀌면(afterViewHeightChange) 확대해 둔 보기를 전체 보기로 덮었다
    // 508차: 큐브도 3D처럼 재생을 멈추고, 끌어 돌린 것은 「움직였음」(전에는 지웠다), 손가락으로 접힌 큐브를 펴는 첫 누름은 보기가 그대로라 적지 않는다
    let cubeDown: { x: number; y: number } | null = null;
    let middle = { t: -Infinity, x: 0, y: 0 };
    v.host.addEventListener(
      'pointerdown',
      (e) => {
        if (cube && cube.contains(e.target as Node)) {
          cubeDown = e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
          if (cubeDown) this.stopSlideshow();
          return;
        }
        if (e.pointerType !== 'mouse' || e.button !== 1) return;
        const t = performance.now();
        if (t - middle.t < 420 && Math.hypot(e.clientX - middle.x, e.clientY - middle.y) < 8) {
          middle.t = -Infinity;
          this.viewTouched(false);
        } else middle = { t, x: e.clientX, y: e.clientY };
      },
      true,
    );
    v.host.addEventListener(
      'pointerup',
      (e) => {
        // 3D 누르기 자리(코어 onPick이 이 뒤에 온다 — 고르기 도구가 그 자리의 안내를 고른다)
        if (e.target === cv) this.lastUp = { x: e.clientX, y: e.clientY, t: performance.now() };
        const d = cubeDown;
        cubeDown = null;
        if (!d || !cube?.contains(e.target as Node)) return;
        const touch = e.pointerType === 'touch';
        const drag = Math.hypot(e.clientX - d.x, e.clientY - d.y) >= (touch ? dragStartPx('touch') : 3);
        // 510차: 고를 것이 없는 자리(네 구석·편 손가락 큐브의 윤곽 밖)는 코어가 보기를 바꾸지 않으니 넓힌 시야각도 깃발도 그대로
        // (전에는 그 누름이 넓힌 시야각을 되돌리고 「움직였음」을 지워, 보기가 좁아지고 시트 높이가 바뀌면 확대해 둔 보기를 전체 보기로 덮었다)
        const r = cube.getBoundingClientRect();
        if (drag) this.viewTouched(true);
        else if ((!touch || v.viewCubeExpanded) && sceneCamera!.cubePicks(v, e.clientX - r.left, e.clientY - r.top, touch)) this.viewTouched(false);
      },
      true,
    );
  }

  /** 3D 고르기: Alt = 가장 안쪽, 두 번째 누르기(e.clicks = 2) = 고른 그룹에 한 단계 들어가기 */
  private onPick(p: Pick3d | null, e?: PickEvent): void {
    const d = this.doc;
    if (!d) return;
    // 줄자·각도기가 켜져 있으면 누르기는 측정 점이다(코어는 같은 누르기로 고르기를 따로 알린다)
    if (this.measureTool?.active) return;
    // 걷는 중 누르기는 고르지 않는다(두 번 누르기는 코어가 그 자리에 서는 데 쓰고 두 번째는 알리지 않는다 — 그룹에 들어가지 않게)
    if (this.walking) return;
    p = d.plates?.home(p) ?? p;
    // 안내점·안내선 둘레를 누르면 형상 대신 그 안내를 고른다(SketchUp 고르기 도구 — 측정 도구 조각의 pickGuide, 없으면 고른 안내를 푼다.
    // Ctrl·Shift(Mac은 Option·Shift)를 누른 채면 고른 안내에 넣고 뺀다). 키보드 Enter는 가상 커서 자리, 돌려 고른 후보(e.cycle)는 그 후보 그대로
    const up = e?.pointerType === 'keyboard' ? this.keyPick?.clientPoint() : this.lastUp && performance.now() - this.lastUp.t < 1000 ? this.lastUp : null;
    // 589차: 조립 그림의 부품 번호를 눌렀으면 그 줄로
    if (up && !e?.cycle && d.plates?.tap(up.x, up.y, e?.pointerType === 'touch')) return;
    if (up && !e?.cycle && !d.plates?.raised && this.measureTool?.pickGuide(up.x, up.y, e?.pointerType ?? 'mouse', e)) {
      this.applySelection(null, false);
      return;
    }
    // 단면에서 잘린 면(채운 면)은 형상이 아니므로 고르기에서 무시한다
    if (p?.section) return;
    // 561차: 견주기가 겹쳐 그린 것이면 그 차이로
    if (p && d.compare?.pick(p.id, p.index)) return;
    if (e?.clicks === 2 && this.enterLevel(p)) return;
    const sel = selectionForPick(d, p, !!e?.altKey, !!e?.cycle);
    this.selectPicked(d, p, sel);
    // 면·모서리 방식에서 두 번 누르면 그 면·모서리에 맞춰 본다
    if (e?.clicks === 2 && (sel?.kind === 'face' || sel?.kind === 'edge')) this.zoomToSelection();
  }

  /** 3D 고르기의 고른 것을 쓴다: 가장 안쪽을 골랐으면 목록에서 보이게 조상을 펼친다(펼친 단계 방식이면 이미 펼쳐져 있다) */
  private selectPicked(d: SkpDoc, p: Pick3d | null, sel: Selection | null): void {
    d.pick = p;
    const n = selectedNode(d, sel);
    let opened = false;
    if (d.tree && n !== null && n >= 0) {
      for (const a of nodePath(d.tree, n).slice(0, -1))
        if (!d.expanded.has(a)) {
          d.expanded.add(a);
          opened = true;
        }
      // 507차: 「더 보기」 뒤에 있어 나무에 없는 줄도 그린다(고른 줄이 든 묶음 — infotab.ts pickedRows)
      opened ||= !this.panel.el.querySelector(`[data-node="${n}"]`);
    }
    d.selection = sel;
    if (opened && d.panelTab === 'outline') this.panel.rerender();
    this.applySelection(sel, true);
  }

  /** 3D에서 두 번 누르기: 고른 그룹·컴포넌트를 펼치고, 누른 곳을 품은 바로 안쪽 항목을 고른다. 들어갔으면 true */
  private enterLevel(p: Pick3d | null): boolean {
    const d = this.doc;
    const t = d?.tree;
    const deep = d ? pickDeepest(d, p) : null;
    if (!d || !t || deep === null || deep < 0 || this.measuring) return false;
    const n = selectedNode(d, d.selection);
    if (n === null || n < 0 || n === deep || !isAncestor(t, n, deep)) return false;
    const path = nodePath(t, deep);
    const next = path[path.indexOf(n) + 1];
    if (next === undefined) return false;
    d.pick = p;
    d.expanded.add(n);
    // 507차: 고른 것을 먼저 바꿔야 나무가 그 줄을 그린다(selectPicked와 같게)
    d.selection = nodeSelection(d, next);
    if (d.panelTab === 'outline') this.panel.rerender();
    this.applySelection(d.selection, true);
    return true;
  }

  private onMeasure(m: MeasureToolResult | null): void {
    const d = this.doc;
    if (!d) return;
    d.measure = m;
    this.measureLog = pushMeasure(this.measureLog, m);
    this.panel.refreshSelection();
    this.refreshStatus();
  }

  /** 최근 측정(새것이 앞, PanelHost) */
  get measureLogList(): readonly MeasureToolResult[] {
    return this.measureLog;
  }

  /** 측정 결과 글 복사: 차례(기록 안), 'all'(기록 전부, 한 줄씩), 'current'(지금 결과). 글은 화면에 보이는 기록 줄처럼 지금 화면 언어로(31차) */
  copyMeasure(which: number | 'all' | 'current'): void {
    const d = this.doc;
    if (!d) return;
    const mm = mmPerSceneUnit(d.scene.units);
    const list = which === 'all' ? this.measureLog : which === 'current' ? (d.measure ? [d.measure] : []) : this.measureLog.slice(which, which + 1);
    if (!list.length) return;
    const text = list.map((m) => uiText(measureLine(m, d.units, mm))).join('\n');
    void copyText(text).then((ok) => {
      const t = ok ? '복사했습니다' : '복사하지 못했습니다';
      // 측정 띠가 보일 때만 띠 잠깐 알림(154차). 넓은 마우스 화면과 측정을 끈 때(패널 아래 띠의 복사)는 띠가 숨어 보이지도 읽히지도 않으므로
      // 그림 저장 실패·2점 투시 안내가 쓰는 알림 상자로(role=alert — 성공은 info, 실패는 error, 새 자리·스타일·글 없음).
      // 알림 상자는 한 칸이라 떠 있는 경고·오류(해석 경고 등)는 덮어쓰지 않는다 — 그때는 고치기 전처럼 띄우지 않음(안내·앞 가벼운 글은 바꿈 — 가벼운 글, 159차부터 showNotice 한 자리)
      if (barShown(this.els.measureBar, this.bandQuery)) this.flashMeasure(t);
      else this.showNotice(ok ? 'info' : 'error', t, '', true);
    });
  }

  clearMeasureLog(): void {
    this.measureLog = [];
    disclose(this.els.measureLogBtn, this.els.measureLog, false);
    this.panel.refreshSelection();
    this.refreshStatus();
  }

  /** 측정 띠에 잠깐 알림(복사 등). kind를 붙이면 그 종류로 거둘 수 있다 */
  private flashMeasure(text: string, ms = 1600, kind: string | null = null): void {
    (this.measureNote ??= new FlashNote(this.els.measureFlash)).show(text, ms, kind);
  }

  /**
   * 측정 띠 잠금 단추: 잠겼으면 풀고, 아니면 지금 방향 추론을 잠근다. 맞춘 방향이 없으면(한 손으로 시작점을 탭한 뒤 등) 띠 위에
   * 잠글 방향 고르기 줄(빨강·녹색·파랑 축, 지나간 모서리와 나란히 — 측정 도구 조각)을 열고, 열려 있으면 닫는다
   */
  private toggleMeasureLock(): void {
    const t = this.measureTool;
    if (!t?.directing) return;
    if (t.inferenceLock) t.setInferenceLock(false);
    else if (t.lockMenuOpen || !t.setInferenceLock(true)) t.toggleLockMenu();
    this.refreshStatus();
  }

  /**
   * 측정 잠금·안내 두기 안내(상태 줄·측정 띠에서 안내 글 다음 따로): 잠근 방향, 키보드 기기는 Shift·화살표, 각도기 화살표 평면,
   * 점을 찍기 전 키보드 기기는 안내 두기 키(Ctrl·Option)
   */
  private measureLockHint(): string | null {
    const t = this.measureTool;
    // 글은 측정 도구 조각에(첫 화면 JS를 늘리지 않게)
    return t?.active && !this.doc?.measure ? t.lockHintText(!!this.coarseQuery?.matches) : null;
  }

  /** 측정 기록 펼치기(측정 띠 위 목록 — 펼침·접힘은 모두 disclose로 버튼 aria-expanded와 함께, 153차) */
  private toggleMeasureLog(): void {
    const el = this.els.measureLog;
    disclose(this.els.measureLogBtn, el, !!el.hidden);
    if (!el.hidden) this.renderMeasureLog();
    // 357차: 기록 버튼을 다시 눌러 접으면 목록 안 초점(사파리 — 누름에 버튼 초점 없음)은 기록 버튼으로(191차 잠금 줄 꼴 — 전에는 숨은 목록과 함께 문서로)
    else focusIfLost(this.els.measureLogBtn, el);
  }

  private renderMeasureLog(): void {
    const d = this.doc;
    const el = this.els.measureLog;
    if (!d || el.hidden) return;
    const mm = mmPerSceneUnit(d.scene.units);
    const rows = this.measureLog.map((m, i) => {
      // 기록 줄의 "거리·각도"도 번역층이 옮긴다(30차까지는 번역에서 빼 다른 언어에서도 한국어로 남았다 — 값과 축 이름은 사전 틀이 그대로 끼운다)
      const b = h('button', { class: 'ml-row', title: '눌러서 이 결과 복사' }, h('span', {}, measureLine(m, d.units, mm)), h('span', { class: 'ml-copy', html: icon('copy', 14) }));
      b.addEventListener('click', () => this.copyMeasure(i));
      return b;
    });
    const all = h('button', { class: 'mini-btn' }, '모두 복사');
    all.addEventListener('click', () => this.copyMeasure('all'));
    const clear = h('button', { class: 'mini-btn' }, '기록 지우기');
    clear.addEventListener('click', () => {
      this.clearMeasureLog();
      // 키보드로 누른 「기록 지우기」는 목록째 숨고 기록 버튼도 꺼지므로 초점을 3D 보기로(150차 — 148차 같은 띠 「다시 재기」와 같은 곳, 되살릴 반대 동작 없음)
      leaveDisabled(clear, this.viewer?.canvas);
    });
    // 줄은 목록으로 묶는다(156차 — 화면 읽기 프로그램이 줄 수·차례를 읽게, 머리·버튼 줄은 목록 밖)
    // 통째로 바꿔도 키보드 초점은 같은 차례 줄의 복사 버튼·같은 버튼으로(192차 — 패널·장면 탭과 같은 44차 꼴, 목록 요소째 새로 만들어 keepRowFocus는 맞지 않음).
    // 안내 글·점 취소 Esc·Shift 잠금·안내 두기 등 다른 길의 refreshStatus마다 다시 그려 줄 안 버튼의 초점이 문서로 빠졌다(WCAG 2.4.3). 기록 밖 초점은 그대로
    // 346차(WCAG 1.3.1): 보이는 목록 머리는 머리글 3단계(패널 절 h3과 같은 모형 화면 단계 — 굵은 글뿐이라 머리글 이동으로 찾지 못했다), 요소는 그대로 역할로만
    const spot = focusSpot(el);
    el.replaceChildren(h('div', { class: 'ml-head' }, h('b', { role: 'heading', 'aria-level': '3' }, `최근 측정 ${fmtCount(this.measureLog.length)}개`)), listRows(rows), h('div', { class: 'pbar ml-acts' }, all, clear));
    refocus(el, spot);
  }

  /** 목록에서 고르기(PanelHost) */
  select(sel: Selection | null): void {
    const d = this.doc;
    if (!d) return;
    d.pick = null;
    this.applySelection(sel, false);
  }

  private applySelection(sel: Selection | null, reveal: boolean): void {
    const d = this.doc;
    if (!d) return;
    // 형상을 고르면 고른 안내는 푼다(고른 것은 하나씩)
    if (sel) this.measureTool?.deselectGuide();
    d.selection = sel;
    if (!sel) d.pick = null;
    this.paintSelection(sel);
    this.panel.refreshSelection(reveal);
    this.refreshStatus();
  }

  /** 고른 것(또는 겹친 것 목록 줄의 미리 강조 — 58차)을 3D에 강조한다. 문서의 고른 것·패널·상태 줄은 그대로 */
  private paintSelection(sel: Selection | null): void {
    const d = this.doc;
    const v = this.viewer;
    if (!d || !v) return;
    const ids = selectionIds(d, sel);
    v.highlight(ids.length ? ids : null);
    // 나누지 않은 깊은 노드: 면은 구간 강조(코어 highlightRanges), 안쪽 모서리는 굵은 강조 선(가려진 부분은 흐리게).
    // 숨긴 구간과 겹치면 코어가 숨김을 앞세우고, 강조 선분도 숨긴 구간을 빼고 모은다
    v.highlightRanges(selectionRanges(d, sel));
    const seg = selectionSegments(d, sel, (item) => v.isVisible(this.itemId(item)), this.hiddenRanges);
    v.setHighlightSegments(seg?.positions ?? null, seg?.origin ? { width: 3, hidden: 0.25, origin: seg.origin } : { width: 3, hidden: 0.25 });
    d.compare?.paint(sel);
    d.plates?.paint(sel);
    this.labels?.retint();
  }

  private itemId(item: number): string {
    const s = this.doc!.scene;
    return item < s.meshes.length ? s.meshes[item]!.id : (s.lines[item - s.meshes.length]?.id ?? '');
  }

  /** 측정 도구 "중심" 추정: 선분이 든 호·원의 중심(곡선 번호마다 한 번 재어 둔다 — 곡선 선분을 모으려고 묶음 전체를 훑는다) */
  private curveCenter(id: string, seg: number): [number, number, number] | null {
    const d = this.doc;
    const item = d?.lineIndex.get(id);
    if (!d || item === undefined) return null;
    const curves = d.faceIndex.segmentCurves[item];
    const no = curves?.[seg];
    if (!curves || no === undefined || no < 0) return null;
    const key = `${item}#${no}`;
    let c = this.curveCenters.get(key);
    if (c === undefined) {
      const line = d.scene.lines[item];
      c = (line ? edgeGeometry(line, curves, seg)?.center : null) ?? null;
      this.curveCenters.set(key, c);
    }
    return c;
  }

  /** 마지막으로 3D에서 누른 자리의 면·모서리 하나를 고른다(PanelHost, 고른 것 카드) */
  selectPickedPart(): void {
    const d = this.doc;
    const part = d ? faceOrEdgeSelection(d, d.pick) : null;
    if (part) this.applySelection(part, false);
  }

  zoomToSelection(): void {
    this.viewTouched(true);
    this.zoomSelection();
  }

  /** 고른 것에 맞춰 본다(「자세히」가 시트를 연 뒤에는 앱이 스스로 부른다 — 「보기를 움직였음」은 그대로) */
  private zoomSelection(): void {
    const d = this.doc;
    const v = this.viewer;
    if (!d || !v) return;
    this.unwidenScene();
    const sel = d.selection;
    const pb = d.plates?.where() ?? partBox(d, sel);
    if (pb) {
      this.animateCamera(sceneCamera!.cameraForBox(v.getCamera(), pb, v.canvas.clientWidth / Math.max(1, v.canvas.clientHeight)));
      return;
    }
    // 정의의 인스턴스 모두: 보이는 노드 범위를 합친다(505차: 모두 — 전에는 앞 5,000개만 세어 그 밖의 인스턴스가 화면 밖이었다)
    const defNodes = selectedDefinitionNodes(d, sel);
    if (defNodes.length && d.tree) {
      const lo: [number, number, number] = [Infinity, Infinity, Infinity];
      const hi: [number, number, number] = [-Infinity, -Infinity, -Infinity];
      for (const n of defNodes) {
        const b = nodeBox(d.tree, d.scene, n, (item) => v.isVisible(this.itemId(item)), this.hiddenRanges);
        if (!b) continue;
        for (let k = 0; k < 3; k++) {
          lo[k] = Math.min(lo[k]!, b.min[k]!);
          hi[k] = Math.max(hi[k]!, b.max[k]!);
        }
      }
      if (lo[0] <= hi[0]) this.animateCamera(sceneCamera!.cameraForBox(v.getCamera(), { min: lo, max: hi }, v.canvas.clientWidth / Math.max(1, v.canvas.clientHeight)));
      return;
    }
    if (sel?.kind === 'node' && d.tree && !isSplit(d.tree, sel.index)) {
      const box = nodeBox(d.tree, d.scene, sel.index, (item) => v.isVisible(this.itemId(item)), this.hiddenRanges);
      if (box) this.animateCamera(sceneCamera!.cameraForBox(v.getCamera(), box, v.canvas.clientWidth / Math.max(1, v.canvas.clientHeight)));
      return;
    }
    const ids = selectionIds(d, sel);
    // 보이는 것만 맞춰 본다(모두 숨겼으면 뷰어가 전체 보기로)
    if (ids.length) v.fitItems(ids);
  }

  private viewAspect(v: Viewer3d): number {
    return v.canvas.clientWidth / Math.max(1, v.canvas.clientHeight);
  }

  /** 지금 시야각에서 세로 화면 맞춤을 뺀 것(맞춘 뒤 사용자가 시야각을 바꾸지 않았을 때만 장면의 원래 시야각) */
  private sceneBaseFov(v: Viewer3d): number {
    return sceneCamera!.baseFovOf(v.getCamera(), this.sceneFit);
  }

  /** 이전·다음 보기로 갈 카메라: 장면 맞춤으로 적은 칸은 지금 화면 방향에 다시 맞추고, 그 맞춤을 이어 간다 */
  private restoreView(c: CameraState): CameraState {
    const v = this.viewer;
    const r = sceneCamera!.restoreSceneCamera(c, this.history.tag, v ? this.viewAspect(v) : 1);
    this.sceneFit = r.fit;
    return r.camera;
  }

  /**
   * 전체 보기·표준 뷰·맞춰 보기 전에: 장면이 세로 화면에서 넓힌 시야각을 원래대로(넓은 시야각의 전체 보기는 가장자리가 늘어난다).
   * 이 보기들은 장면 보기가 아니므로 장면 맞춤도 끝낸다(돌려도 다시 넓히지 않는다)
   */
  private unwidenScene(): void {
    const v = this.viewer;
    const f = this.sceneFit;
    if (!v || !f) return;
    this.sceneFit = null;
    // 장면 전환·이전 보기 중이면 그만 옮긴다(전체 보기가 그 위에서 시작한다)
    this.refitLater = false;
    this.stopCameraAnim();
    const c = v.getCamera();
    const u = sceneCamera!.unwidenSceneCamera(c, f);
    if (u !== c) v.setCamera(u);
  }

  /** 휴대폰을 돌리거나 아래 시트가 높이를 바꾼 뒤(543차 — keepView): 장면 맞춤을 새 종횡비로(보기를 돌리거나 옮긴 것은 그대로, 사용자가 투영을 바꿨으면 그만 따라간다) */
  private refitScene(): void {
    const v = this.viewer;
    const f = this.sceneFit;
    if (!v || !f || !this.doc) return;
    if (this.flying) {
      this.refitLater = true;
      return;
    }
    const cur = v.getCamera();
    const r = sceneCamera!.refitSceneCamera(cur, f, this.viewAspect(v));
    this.sceneFit = r?.fit ?? null;
    // 더 따라갈 수 없으면(그 사이 평행 투영으로 바꿈 등) 넓힌 시야각을 원래대로 — 다시 원근으로 와도 넓은 시야각이 남지 않게
    const next = r ? r.camera : sceneCamera!.unwidenSceneCamera(cur, f);
    if (next !== cur) {
      v.setCamera(next);
      // 시야각만 바뀌면 코어가 카메라 변화를 알리지 않는다 — 기록의 마지막 카메라·맞춤을 직접 새로 한다
      this.onCamera(v.getCamera());
    }
    this.overlay?.invalidate();
  }

  /**
   * 옮기는 중인 카메라 움직임을 그 자리에서 그만둔다(끝났을 때 부를 것도 부른다 — 이전·다음 보기면 보기 기록의 '옮기는 중'을 푼다).
   * 코어 움직임은 지금 카메라로 setCamera해 멈춘다(그 flyTo는 false로 풀리고 차례 번호로 거른다 — 같은 카메라라 카메라 알림은 없다)
   */
  private stopCameraAnim(): void {
    this.flight++;
    if (this.flying) {
      this.flying = false;
      const v = this.viewer;
      if (v) v.setCamera(v.getCamera());
      this.syncTwoPoint();
      if (v && this.sceneFit && this.flightFrom) this.sceneFit = sceneCamera!.pausedFit(v.getCamera(), this.sceneFit, this.flightFrom);
      this.flightFrom = null;
      this.refitNow();
    }
    const done = this.camAnimDone;
    this.camAnimDone = null;
    done?.(false);
  }

  /**
   * 카메라를 부드럽게 옮긴다(장면 전환·이전·다음 보기·고른 것 맞춰 보기). 54차: 앱의 requestAnimationFrame 고리 대신 코어 flyTo(0.49.0 길이·끝 알림)로 —
   * 움직임 줄이기 선호(뷰어 animate 'auto' — 바로 옮기고 곧바로 끝), 숨은 탭·문맥 잃음(0.50.0 — 끝 자리로 마침), 옮기는 중 끌기·휠(끝 자리로 마친 뒤 그 조작)을
   * 코어가 맡는다. 곡선은 코어 곡선(표준 뷰와 같은 가속·감속)이다. 앞의 움직임은 그만두고 그 done을 먼저 부른다.
   * done은 끝 자리에 닿았을 때(true), 그만두거나 다른 카메라 길(setCamera·새 장면 맞춤 등)이 가져갔을 때(false) 모두 부른다(보기 기록·2점 투시를 마무리)
   */
  private animateCamera(to: CameraState, ms = 320, done?: (reached: boolean) => void): void {
    const v = this.viewer;
    if (!v) return;
    this.stopCameraAnim();
    const id = ++this.flight;
    this.flying = true;
    this.camAnimDone = done ?? null;
    void v.flyTo(to, undefined, { duration: ms }).then((reached) => {
      // 그 사이 새 움직임이 시작했거나 그만뒀다 — 앞의 done은 stopCameraAnim이 이미 불렀다
      if (id !== this.flight) return;
      this.flying = false;
      this.syncTwoPoint();
      this.camAnimDone = null;
      done?.(reached);
      this.flightFrom = null;
      this.refitNow();
      this.overlay?.invalidate();
    });
  }

  /** 옮기는 동안 휴대폰을 돌렸으면 다 옮긴 뒤(554차: 옮기다 멈춘 뒤에도) 다시 맞춘다 */
  private refitNow(): void {
    if (!this.refitLater) return;
    this.refitLater = false;
    this.refitScene();
  }

  /**
   * 541차: 카메라를 옮기고 나면(끝까지든 중간에 멈췄든) 렌즈 이동 정리 표시(twoPointOn)를 지금 카메라에 맞춘다 — 렌즈가 옮겨져 있으면 켜 두어 onCamera가 돌릴 때 되돌린다.
   * 전에는 장면을 옮기고 난 뒤 갈 자리만 보고 정해, 2점 투시 장면으로 옮기다 멈추면 아직 기운 카메라인데 「2점 투시」가 눌려 보였고,
   * 2점 투시 장면을 떠나다 멈추거나 이전 보기로 2점 투시에 돌아오면 돌려도 렌즈 이동이 남았다
   */
  private syncTwoPoint(): void {
    const c = this.viewer?.getCamera();
    this.twoPointOn = !!c && (!!c.shiftX || !!c.shiftY || (this.twoPointOn && sceneCamera!.isTwoPoint(c)));
    this.refreshCamBar();
  }

  /** 카메라가 바뀔 때: 보기 기록(멈추면 한 칸, 그때의 장면 맞춤과 함께) */
  private onCamera(c: CameraState): void {
    // 2점 투시에서 돌려 앙각이 생기면(옮기는 중이 아닐 때) 2점 투시를 끝내고 렌즈 이동을 없앤다(보던 가운데는 그대로 — 542차)
    if (this.twoPointOn && !this.flying && !sceneCamera!.isTwoPoint(c)) {
      this.twoPointOn = false;
      if (c.shiftX || c.shiftY) this.viewer?.setCamera(sceneCamera!.threePointCamera(c));
      this.refreshCamBar();
    }
    if (!this.els.camBar.hidden) this.refreshCamBar();
    this.history.observe(c, performance.now(), this.sceneFit);
    clearTimeout(this.historyTimer);
    this.historyTimer = window.setTimeout(() => {
      if (this.history.settle(performance.now())) this.refreshToolbar();
    }, HISTORY_SETTLE_MS + 30);
  }

  viewBack(): void {
    if (this.history.canBack()) this.stepView(() => this.history.back(performance.now()));
  }

  viewForward(): void {
    if (this.history.canForward()) this.stepView(() => this.history.forward());
  }

  /**
   * 이전·다음 보기로 옮긴다. 555차: 갈 칸이 있을 때만 앞의 움직임을 멈춘다 — 전에는 기록 끝 칸으로 옮기는 사이 한 번 더 누르면(단추는 다 옮긴 뒤에 꺼진다)
   * 갈 곳이 없는데도 멈추기부터 해 카메라가 두 보기 사이에 남았다. 떠난 시야각도 장면을 고를 때처럼 적는다(옮기다 걷기를 켜 멈춘 뒤 휴대폰을 돌려도 눈은 그 자리 — pausedFit)
   */
  private stepView(step: () => CameraState | null): void {
    // 앞의 이전·다음 보기 움직임을 먼저 끝낸다(그 done이 기록의 '옮기는 중'을 풀므로 새로 옮기기 전에)
    this.stopCameraAnim();
    const v = this.viewer;
    const from = v && { fovY: v.getCamera().fovY, base: this.sceneBaseFov(v) };
    const c = step();
    if (!c) return;
    this.viewTouched(true);
    this.projection = c.projection;
    this.animateCamera(this.restoreView(c), 280, () => {
      this.history.done();
      this.refreshToolbar();
    });
    this.flightFrom = from;
  }

  get measuring(): boolean {
    return !!this.measureTool?.active;
  }

  // ───────────────────────── 보이기(PanelHost) ─────────────────────────

  setTagVisible(name: string, on: boolean): void {
    const d = this.doc;
    if (!d) return;
    if (on) d.hiddenTags.delete(name);
    else d.hiddenTags.add(name);
    this.applyTagVisibility();
  }

  setAllTagsVisible(on: boolean): void {
    const d = this.doc;
    if (!d) return;
    for (const t of d.tags) {
      if (!t.hasGeometry) continue;
      if (on) d.hiddenTags.delete(t.name);
      else d.hiddenTags.add(t.name);
    }
    if (on) d.hiddenFolders.clear();
    this.applyTagVisibility();
  }

  /** 태그 폴더 보이기·숨기기(안쪽 태그는 폴더가 숨으면 함께 숨는다 — 태그 자신의 보임은 그대로 둔다) */
  setFolderVisible(folder: number, on: boolean): void {
    const d = this.doc;
    if (!d || folder < 0 || folder >= d.tagFolders.length) return;
    if (on) d.hiddenFolders.delete(folder);
    else d.hiddenFolders.add(folder);
    this.applyTagVisibility();
  }

  /**
   * 태그마다 실제 숨김(태그 자신 또는 든 폴더)을 뷰어에 맞춘다. panel이 false면 뷰어만(302차 — 장면 바꿈은 끝에 패널을 다시 그리고 라벨을 거르므로,
   * 전에는 곧 떼어 낼 나무 줄 수천 개의 보이기 맞추기와 라벨 거르기를 한 번 더 했다)
   */
  private applyTagVisibility(panel = true): void {
    const d = this.doc;
    if (!d) return;
    for (const t of d.tags) this.viewer?.setGroupVisible(t.name, !tagHidden(d, t.name));
    // 508차: 꺼진 태그를 단 그룹은 안쪽이 다른 태그여도 숨는다(SketchUp — 감싼 그룹의 태그도 켜져 있어야 보인다). 그런 그룹이 있을 때만 항목 보이기를 다시 맞춘다
    const old = d.hiddenTagNodes;
    d.hiddenTagNodes = annotating?.tagHiddenNodes(d) ?? old;
    if (!panel) return;
    this.lookTouched('hiddenTags');
    this.panel.refreshVisibility();
    if (old.size || d.hiddenTagNodes.size || d.plates?.watching) this.refreshItemVisibility();
    else this.refreshAnnotations();
  }

  /** 글·치수·보조선·단면 기호 보이기 */
  setAnnotationVisible(kind: 'texts' | 'dimensions' | 'guides' | 'sectionPlanes', on: boolean): void {
    const d = this.doc;
    if (!d) return;
    this.lookTouched('style');
    if (kind === 'texts') d.showTexts = on;
    else if (kind === 'dimensions') d.showDimensions = on;
    else if (kind === 'guides') d.showGuides = on;
    else d.showSectionPlanes = on;
    this.refreshItemVisibility();
    this.panel.rerender();
  }

  // ───────────────────────── 숨기기·분리해서 보기 ─────────────────────────

  get isolated(): boolean {
    return this.isolatedOn;
  }

  /** 3D 보기(PanelHost — 키보드로 누른 패널 아래 띠 버튼이 없어지면 초점을 둘 곳, 151차) */
  get view(): HTMLElement | undefined {
    return this.viewer?.canvas;
  }

  /**
   * 장면(페이지) 적용: 장면이 기억하는 것만 바꾼다(카메라·숨긴 태그·숨긴 개체·단면·스타일·그림자·그리기 축).
   * 카메라는 장면 전환 시간(없으면 2초) 동안 부드럽게 옮긴다.
   */
  applyPage(index: number, fromSlideshow = false): number {
    const d = this.doc;
    const v = this.viewer;
    const page = d?.pages[index];
    if (!d || !v || !page) return 0;
    // 사용자가 장면을 고르면 재생을 멈춘다
    if (!fromSlideshow) this.stopSlideshow();
    // 앞 움직임의 끝 알림(syncTwoPoint)과 멈춘 자리의 맞춤(554차)을 먼저 끝낸다 — 아래에서 읽는 지금 시야각이 그 맞춤의 것이다
    if (page.camera) this.stopCameraAnim();
    const plan = sceneCamera!.pagePlan(page, { sectionPlanes: d.sectionPlanesRaw, cuts: d.cuts, viewerFovY: this.sceneBaseFov(v), viewAspect: this.viewAspect(v) });
    if (plan.hiddenTags) d.hiddenTags = new Set([...plan.hiddenTags].filter((t) => d.tags.some((x) => x.name === t)));
    // 장면이 숨긴 태그 폴더(안쪽 태그는 tagHidden이 폴더로 숨긴다 — 목록에 없는 폴더는 보인다)
    if (plan.hiddenFolders) d.hiddenFolders = plan.hiddenFolders;
    // 숨긴 개체(나무 노드)·숨긴 형상(장면이 숨기는 맨 위 문자·치수·단면 기호 묶음 노드 −2 − k)을 기억하는 쪽만 장면 목록으로, 그리기 축(73차 — SketchUp 장면 속성
    // "Axes Location", 기억하지 않는 장면은 지금 축 그대로, 파일을 다시 열면 파일의 축)을 기억하는 장면이면 그 축과 코어 격자 축선 틀로(107차),
    // 스타일을 담은 장면이면 그 스타일의 축 보이기로 좌표축을(114차 — 도구 막대는 끝의 refreshToolbar)
    // (annotations.ts applyScene — 뷰어가 있으면 받아 둠)
    annotating?.applyScene(d, page, index, v);
    if (plan.hiddenNodes) {
      // 숨긴 개체 목록은 저장 당시 전체 상태다: 보기에서 숨긴 것은 버리고(위에서 비움) 장면 목록으로 바꾼다
      d.hiddenOutline.clear();
      for (const n of plan.hiddenNodes) if (canHideNode(d, n)) d.hiddenNodes.add(n);
      this.endIsolate();
      // 모형에서 숨겼지만 이 장면은 숨기지 않는 개체는 보인다
      d.revealNodes = revealNodesFor(d, plan.hiddenNodes) ?? d.revealNodes;
    }
    // 장면 스타일의 단면 채우기(기억하는 장면만) — 단면을 바꾸지 않는 장면이면 지금 단면에 바로
    if (typeof plan.style?.sectionFill === 'boolean' && plan.style.sectionFill !== this.sectionFill) {
      this.sectionFill = plan.style.sectionFill;
      if (!plan.setsSection) this.applySectionFill();
    }
    d.cuts = plan.cuts;
    if (plan.setsSection) this.applyFileSections(plan.sections);
    if (plan.style) {
      const st = plan.style;
      if (st.texts !== undefined) d.showTexts = st.texts;
      if (st.dimensions !== undefined) d.showDimensions = st.dimensions;
      if (st.guides !== undefined) d.showGuides = st.guides;
      if (st.sectionPlanes !== undefined) d.showSectionPlanes = st.sectionPlanes;
      if (st.hiddenGeometry !== undefined) this.ghostOn = 0;
      styleHidden(d, st);
    }
    if (plan.renderMode) this.setRenderMode(plan.renderMode);
    if (plan.style) this.applyStyleLooks(plan.style, false);
    // 장면이 기억하는 그림자 설정(날짜·시각·켜짐)과 장면 스타일의 안개
    if (page.shadow) {
      this.activeShadow = { ...(d.shadow ?? {}), ...page.shadow };
      d.shadowPage = index;
      if (typeof page.shadow.display === 'boolean') this.shadowsOn = page.shadow.display;
    }
    if (typeof plan.style?.fog === 'boolean') {
      this.fogStyle = plan.style;
      this.fogOn = plan.style.fog;
    }
    if (page.shadow || typeof plan.style?.fog === 'boolean') this.applyLighting();
    // 장면 스타일의 배경 색
    const bg = styleBackground(plan.style);
    // 하늘·지면은 장면 스타일이 켜고 끔을 알 때만(모르면 그대로)
    const skyKnown = plan.style && (plan.style.sky !== undefined || plan.style.ground !== undefined);
    // 장면 스타일의 모서리 색(SketchUp 스타일 "모서리 색: 모두 같게")
    const edge = plan.style?.edgeColor;
    let edgeChanged = !!edge && (!this.styleEdge || edge.some((x, i) => x !== this.styleEdge![i]));
    if (edge) this.styleEdge = edge;
    // 장면 스타일의 모서리 색 방식(스타일을 쓰는 장면만 — 재질별·축별이 아니면 모두 같게)
    if (plan.style) {
      const mode = plan.style.edgeColorMode ?? null;
      if (mode !== this.styleEdgeMode) edgeChanged = true;
      this.styleEdgeMode = mode;
    }
    if (bg || skyKnown) {
      if (bg) this.styleBg = bg;
      if (skyKnown) this.styleSky = skyBackground(plan.style);
      this.applyTheme();
    } else if (edgeChanged) this.applyLineContrast();
    d.page = index;
    this.pageShort = !!plan.camera;
    this.applyTagVisibility(false);
    this.refreshItemVisibility();
    if (plan.camera) {
      const to = plan.camera;
      const from = { fovY: v.getCamera().fovY, base: this.sceneBaseFov(v) };
      this.sceneFit = plan.fit;
      this.userMoved = true;
      // 평행·원근도 장면을 따른다(도구 막대도 맞춘다)
      this.projection = to.projection;
      // 장면 카메라가 2점 투시면(앙각 0 + 렌즈 이동) 다 옮긴 뒤 2점 투시로 둔다
      if (this.walking) this.setWalk(false);
      this.twoPointOn = false;
      // 539차: 파일의 전환 시간 그대로(전에는 4초에서 잘라 10초짜리 느린 장면 이동이 4초에 끝났다 — 코어 flyTo가 60초에서 자르는 것만 남는다)
      this.animateCamera(to, plan.seconds * 1000, (reached) => {
        if (reached) this.pageShort = false;
        this.refreshToolbar();
      });
      this.flightFrom = from;
    }
    this.renderSceneTabs();
    this.panel.rerender();
    this.refreshToolbar();
    this.refreshStatus();
    return plan.camera ? plan.seconds : 0;
  }

  // ───────────────────────── 장면 재생(슬라이드 쇼) ─────────────────────────

  private slideTimer = 0;
  private sliding = false;
  private slides = 0;
  /**
   * 540차: 지금 장면(doc.page)의 카메라 자리에 아직 닿지 못했는지(옮기는 중이거나, 옮기다 멈춤). 그때 ▶는 다음 장면이 아니라 그 장면부터 재생한다 —
   * 전에는 옮기는 중에 멈춘 뒤 ▶를 다시 누르거나 장면을 고르고 곧바로 ▶를 누르면 그 장면을 다 보지도 못하고 건너뛰었다(한 바퀴 재생의 마지막 장면이면 처음부터 다시)
   */
  private pageShort = false;

  /** 재생이 장면을 거는 중(그 안의 그리기 방식·외곽선 …은 사람이 바꾼 것이 아니다) */
  private paging = false;

  /**
   * 509차: 재생 중 사람이 그리기 방식·단면·태그·숨김·주석·그림자를 바꾸면, 재생할 장면 가운데 그것을 기억하는 장면이 있을 때 재생을 멈춘다 — 전에는 키로 바꾸면 멈추고
   * 단추·체크로 바꾸면 다음 장면이 말없이 덮었다(카메라는 viewTouched). 아무 장면도 기억하지 않는 것은 덮이지 않으므로 바꾼 채 재생을 이어 간다
   */
  private lookTouched(key: 'hiddenTags' | 'hiddenNodes' | 'sectionPlanes' | 'style' | 'shadow'): void {
    const d = this.doc;
    if (!this.sliding || this.paging || !d) return;
    // 스타일이 잘린 면을 끈 장면도 단면을 바꾼다(scenecam.ts pagePlan setsSection)
    if (slideshowOrder(d.pages).some((i) => d.pages[i]![key] || (key === 'sectionPlanes' && d.pages[i]!.style?.sectionCuts === false))) this.stopSlideshow();
  }

  /** 장면 재생 켜고 끄기(▶ 단추) */
  toggleSlideshow(): void {
    if (this.sliding) this.stopSlideshow();
    else this.startSlideshow();
  }

  /** 지금 장면 다음부터(카메라가 지금 장면에 아직 닿지 못했으면 그 장면부터 — pageShort) "장면 재생에 넣기" 장면을 전환 + 지연 시간마다 넘긴다(모형 설정이 되풀이를 끄면 한 바퀴) */
  startSlideshow(): void {
    const d = this.doc;
    if (!d || !d.pages.length || !this.viewer) return;
    this.sliding = true;
    this.slides = 0;
    this.slideNext();
  }

  stopSlideshow(): void {
    if (!this.sliding) return;
    this.sliding = false;
    clearTimeout(this.slideTimer);
    // 539차: 장면으로 옮기던 카메라도 그 자리에서 멈춘다(전에는 멈춘 뒤에도 끝 자리까지 갔다 — 전환이 길면 ■ 뒤에도 그만큼 계속 움직인다).
    // 마지막 장면을 다 보여 스스로 끝날 때(slideNext가 시계를 비움)는 끝 자리까지 둔다
    if (this.slideTimer && this.flying) this.stopCameraAnim();
    this.slideTimer = 0;
    this.renderSceneTabs();
  }

  private slideNext(): void {
    this.slideTimer = 0;
    const d = this.doc;
    if (!this.sliding || !d) return;
    // 286차: 탭이 숨은 동안은 넘기지 않고 다시 보일 때 그 자리에서 이어 넘긴다(한 번 듣기). 전에는 숨은 탭에서도 장면 시간마다 보이지 않는 장면을 적용하고
    // 장면 탭 줄·패널·도구 막대를 다시 그려 배터리를 쓰고, 돌아오면 여러 장면을 건너뛴 자리였다
    if (document.visibilityState === 'hidden') {
      document.addEventListener('visibilitychange', () => this.slideNext(), { once: true });
      return;
    }
    const loop = (d.scene.meta as { animation?: { loop?: boolean } } | undefined)?.animation?.loop !== false;
    const order = slideshowOrder(d.pages);
    const next = nextSlide(order, d.page, loop, this.slides, this.pageShort);
    // 267차: 재생할 장면이 하나뿐이면 한 번 보인 뒤 멈춘다(되풀이 재생이 같은 장면을 장면 시간마다 다시 적용했다 — 전환·지연 0이면 0 ms마다 장면 탭을 새로 그렸다)
    if (next === null || (this.slides > 0 && order.length === 1)) {
      this.stopSlideshow();
      return;
    }
    this.slides++;
    this.paging = true;
    let seconds: number;
    try {
      seconds = this.applyPage(next, true);
    } finally {
      this.paging = false;
    }
    this.slideTimer = window.setTimeout(() => this.slideNext(), slideDurationMs(d.pages[next]!, seconds));
  }

  /** 장면 탭 줄을 다시 그린다(장면이 없으면 숨김) */
  private renderSceneTabs(): void {
    const el = this.els.sceneTabs;
    const d = this.doc;
    // 다시 그려도 키보드 초점은 같은 탭·단추로(44차 — Enter로 장면을 고르면 초점이 body로 사라졌다)
    const spot = focusSpot(el);
    // 322차(WCAG 2.2.2·4.1.3): 장면 재생 동안은 패널 아래 띠의 알림을 끈다 — 장면마다 패널을 다시 그려 버튼 줄(251차 — 늘 새 마디)을 다시 넣어 같은 글을
    // 장면마다 읽었다(끌 길은 재생을 멈추는 것뿐). 재생 시작·장면마다(패널 다시 그리기 앞)·멈춤에 이 줄을 지나 멈추면 다시 켠다
    this.panel.foot.setAttribute('aria-live', this.sliding ? 'off' : 'polite');
    // 480차(WAI-ARIA APG Tabs·Carousel — 고른 탭은 있던 탭의 aria-selected·tabindex로): 재생 중(▶가 이미 ■)이고 탭 이름이 같으면 줄을 새로 짓지 않고
    // 고른 탭만 바꾼다 — 전에는 장면마다 새로 지어 초점이 ▶·장면 탭에 있으면 같은 자리 새 단추로 옮겨 화면 낭독기가 장면마다 다시 읽었다
    const old = [...el.querySelectorAll<HTMLElement>('.scene-tab')];
    if (this.sliding && d && el.querySelector('.scene-play.on') && old.length === d.pages.length && old.every((b, i) => b.textContent === (d.pages[i]!.unnamed ? uiText(d.pages[i]!.name) : d.pages[i]!.name))) {
      old.forEach((b, i) => {
        b.classList.toggle('on', d.page === i);
        b.tabIndex = d.page === i ? 0 : -1;
        b.setAttribute('aria-selected', String(d.page === i));
      });
      el.querySelector('.scene-tab.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      return;
    }
    el.innerHTML = '';
    el.hidden = !d || !d.pages.length;
    if (!d) return;
    // 장면 재생(▶/■). 316차: 이름은 「장면 재생」 하나 + 눌림(전에는 재생 중 이름이 「장면 재생 멈추기」라 「…멈추기, 눌림」으로 엇갈려 읽혔다 — WCAG 4.1.2, NC 302차 꼴).
    // 지금 할 일은 풀이(title)
    const play = h('button', {
      class: `scene-play${this.sliding ? ' on' : ''}`,
      title: this.sliding ? '장면 재생 멈추기' : '장면 재생: 장면을 전환 시간과 지연 시간마다 차례로 넘깁니다(3D를 누르거나 장면을 고르면 멈춤)',
      'aria-label': '장면 재생',
      'aria-pressed': this.sliding ? 'true' : 'false',
      html: icon(this.sliding ? 'stop' : 'play', 16),
    });
    play.addEventListener('click', () => this.toggleSlideshow());
    // APG Tabs(손으로 고르기): ←→·Home·End는 초점만 옮기고 Enter·Space가 장면을 고른다. 고른 탭(없으면 첫 탭)만 Tab 차례
    const list = h('div', { class: 'scene-list', role: 'tablist', 'aria-label': '장면' });
    const cur = d.page !== null && d.page >= 0 && d.page < d.pages.length ? d.page : 0;
    d.pages.forEach((pg, i) => {
      const on = d.page === i;
      // 탭은 번역층이 건너뛰므로(파일 이름) 이름 없는 장면의 "장면 n"(앱 글)만 여기서 옮긴다(149차 — 언어를 바꾸면 다시 그린다)
      const name = pg.unnamed ? uiText(pg.name) : pg.name;
      const b = h(
        'button',
        {
          class: `scene-tab${on ? ' on' : ''}${pg.includeInAnimation === false ? ' no-play' : ''}`,
          role: 'tab',
          'data-page': String(i),
          // 279차: 장면 이름(파일 글)은 브라우저 쪽 번역도 옮기지 않게 — 이름 없는 장면의 「장면 n」은 앱 글이라 둔다
          translate: pg.unnamed ? null : 'no',
          tabindex: i === cur ? '0' : '-1',
          'aria-selected': on ? 'true' : 'false',
          title: [name, pg.description].filter(Boolean).join('\n'),
        },
        name,
      );
      b.addEventListener('click', () => this.applyPage(i));
      list.append(b);
    });
    list.addEventListener('keydown', (e) => {
      // 540차: 초점을 옮긴 뒤 재생을 멈춘다(줄을 새로 지어도 초점은 옮긴 탭으로 — focusSpot)
      if (listKeys(e, [...list.children] as HTMLElement[], 'ArrowLeft', 'ArrowRight')) this.stopSlideshow();
    });
    el.append(play, list);
    el.querySelector<HTMLElement>('.scene-tab.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    refocus(el, spot);
  }

  /** 이전·다음 장면(PageUp·PageDown) */
  stepPage(delta: 1 | -1): void {
    const d = this.doc;
    if (!d || !d.pages.length) return;
    const next = stepPage(d.pages.length, d.page, delta);
    if (next !== null) this.applyPage(next);
  }

  /**
   * 파일 단면 켜고 끄기(meta.sectionPlanes 차례, null = 모두 끔). 켜면 같은 묶음(노드)의 다른 단면은 끈다(SketchUp은 묶음마다 활성 단면 하나).
   * 모형 단면은 모형 전체를, 그룹·컴포넌트 안 단면은 그 그룹 안쪽만 자른다(코어 여러 단면)
   */
  setFileSection(index: number | null): void {
    const d = this.doc;
    if (!d || !this.viewer) return;
    this.lookTouched('sectionPlanes');
    let next: number[] = [];
    if (index !== null) {
      const sp = d.sectionPlanes.find((p) => p.index === index);
      if (!sp) return;
      next = d.fileSections.includes(index) ? d.fileSections.filter((i) => i !== index) : [...d.fileSections.filter((i) => d.sectionPlanes.find((p) => p.index === i)?.node !== sp.node), index];
    }
    d.cuts = { active: next, on: true };
    this.applyFileSections(activeSections(next, d.sectionPlanesRaw));
    this.panel.rerender();
  }

  /** 파일 단면을 코어 여러 단면으로(sections.ts sectionPlanesFor — 코어와 함께 받아 뷰어가 있으면 있다). 없으면 끈다 */
  private applyFileSections(list: readonly PageSection[]): void {
    const d = this.doc;
    const v = this.viewer;
    if (!d || !v || !fileSections) return;
    const r = fileSections.sectionPlanesFor(d, list, this.caps);
    keepAxisSection(d, v);
    v.setSections(r.planes.length ? r.planes : null);
    d.fileSections = r.applied;
    d.sectionSkipped = r.skipped;
    this.refreshAnnotations();
    this.refreshToolbar();
  }

  /** 고른 것을 숨긴다(보기에서만 — 파일은 바꾸지 않는다) */
  hideSelection(): void {
    const d = this.doc;
    const sel = d?.selection;
    // 513차: 숨길 수 없는 것(나무 눈이 막힌 단계)은 고른 것도 그대로 둔다(전에는 숨기지 못한 채 고른 것만 지웠다)
    if (!d || !sel || !canHideSelection(d, sel)) return;
    if (sel.kind === 'outline') this.setOutlineVisible(sel.index, false);
    else if (sel.kind === 'node') this.setNodeVisible(sel.index, false);
    else return;
    this.applySelection(null, false);
  }

  /**
   * 고른 그룹·컴포넌트만 보이게 한다(같은 경로의 다른 항목을 모두 숨긴다). 다시 부르면 분리하며 숨긴 것만 다시 보인다 — 555차: 전에는 모두 보이기라,
   * 분리하기 전에 숨긴 것과 장면이 숨긴 것까지 나타났다. 555차: 고른 것을 품은 바깥 그룹에 바로 든 면·모서리·주석도 숨긴다 — 전에는 안쪽 의자만 분리해도 거실 벽이 남았다.
   * 508차: 숨긴 것을 나무에서 골라 분리하면 빈 화면이었다 — 자신과 바깥 그룹의 숨김을 풀고, 그래도 보이는 것이 없으면 안쪽 숨김, 파일에서 숨긴 형상(푸는 순간 도로 끔) 차례로 푼다.
   * 꺼진 태그는 그대로 두고 어느 태그인지 알린다(STEP 앱 512차 이것만 보기 — 레이어와 같은 꼴)
   */
  isolateSelection(): void {
    const d = this.doc;
    if (!d) return;
    // 522차: 분리 중이면 고른 것과 상관없이 푼다 — 아래 띠는 고른 것이 없어도 「분리 풀기」를 보이는데, 전에는 3D 빈 곳 누름·Esc·고른 줄 다시 누름으로
    // 고른 것을 지운 뒤 누르면 아무 일도 없었다(고른 채 누른 길과 다름)
    if (this.isolatedOn) {
      this.unhide(this.isolateHid);
      return;
    }
    const sel = d.selection;
    if (!sel) return;
    const had = [new Set(d.hiddenNodes), new Set(d.hiddenOutline)] as const;
    const node = selectedNode(d, sel);
    const t = d.tree;
    if (t && node !== null && node >= 0) {
      const path = nodePath(t, node);
      for (const n of path) d.hiddenNodes.delete(n);
      d.hiddenOwn = new Set(path.slice(0, -1));
      d.hiddenOutline.delete(d.nodeOutline.get(path[0]!)!);
      // 뿌리 단계: 다른 윗단계 노드와 바로 놓인 형상
      for (let i = 0; i < t.rootCount; i++) if (i !== path[0] && canHideNode(d, i)) d.hiddenNodes.add(i);
      for (let k = 1; k < path.length; k++) for (const c of childrenOf(t, path[k - 1]!)) if (c !== path[k] && canHideNode(d, c)) d.hiddenNodes.add(c);
      d.outline.forEach((r, i) => {
        if (r.kind === 'loose') d.hiddenOutline.add(i);
      });
    } else if (sel.kind === 'outline') {
      d.outline.forEach((_, i) => {
        if (i !== sel.index) d.hiddenOutline.add(i);
      });
      d.hiddenOutline.delete(sel.index);
    } else return;
    this.isolatedOn = true;
    this.isolateHid = [[...d.hiddenNodes].filter((n) => !had[0].has(n)), [...d.hiddenOutline].filter((i) => !had[1].has(i))];
    this.lookTouched('hiddenNodes');
    this.refreshItemVisibility();
    if (t && node !== null && node >= 0 && annotating) {
      const { nodeEmpty, tagsHiding } = annotating;
      const off = tagsHiding(d, node);
      const empty = (): boolean => nodeEmpty(d, node, (item) => !!this.viewer?.isVisible(this.itemId(item)), this.hiddenRanges);
      if (off.length) this.showNotice('info', '분리한 것의 태그가 꺼져 있습니다', mix`패널 "태그·재질" 탭에서 이 태그나 그 폴더를 켜면 보입니다: ${fileText(off.join(', '))}`, true);
      else if (empty()) {
        for (const n of d.hiddenNodes) if (isAncestor(t, node, n)) d.hiddenNodes.delete(n);
        this.refreshItemVisibility();
        // 552차: 두 보기를 따로 — 숨긴 개체, 숨긴 형상, 둘 다(숨긴 개체 안의 숨긴 형상) 차례로 켜 보이면 멈춘다
        const [geometry, objects] = [d.showHidden, d.showHiddenObjects];
        for (const why of [2, 1, 3]) {
          if (!empty()) break;
          d.showHidden = geometry || (why & 1) > 0;
          d.showHiddenObjects = objects || (why & 2) > 0;
          this.refreshItemVisibility();
        }
        this.ghostOn = Number(d.showHidden !== geometry) + 2 * Number(d.showHiddenObjects !== objects);
        if (this.ghostOn) this.panel.rerender();
      }
    }
    this.panel.refreshVisibility();
    this.refreshToolbar();
  }

  /** 분리를 끝낸다 — 분리하며 켠 「숨긴 형상 보기」·「숨긴 개체 보기」도 도로 끈다 */
  private endIsolate(): void {
    this.isolatedOn = false;
    const d = this.doc;
    d?.hiddenOwn.clear();
    if (!this.ghostOn || !d) return;
    if (this.ghostOn & 1) d.showHidden = false;
    if (this.ghostOn & 2) d.showHiddenObjects = false;
    this.ghostOn = 0;
    this.refreshItemVisibility();
    this.panel.rerender();
  }

  /** 숨긴 그룹·컴포넌트를 모두 보인다(태그는 그대로) */
  unhideAll(): void {
    this.unhide(null);
  }

  /** only가 있으면 그 노드·윗단계 줄만(분리 풀기) */
  private unhide(only: readonly [number[], number[]] | null): void {
    const d = this.doc;
    if (!d) return;
    this.lookTouched('hiddenNodes');
    for (const n of only?.[0] ?? d.hiddenNodes) d.hiddenNodes.delete(n);
    for (const i of only?.[1] ?? d.hiddenOutline) d.hiddenOutline.delete(i);
    this.endIsolate();
    this.refreshItemVisibility();
    this.panel.refreshVisibility();
    this.refreshToolbar();
  }

  setOutlineVisible(index: number, on: boolean): void {
    const d = this.doc;
    const r = d?.outline[index];
    if (!d || !r) return;
    // 나무가 있으면 윗단계 항목도 나무 노드로 숨긴다(안쪽 노드 숨김과 겹쳐도 맞게)
    if (r.node !== null && d.tree) {
      this.setNodeVisible(r.node, on);
      return;
    }
    this.lookTouched('hiddenNodes');
    if (on) d.hiddenOutline.delete(index);
    else d.hiddenOutline.add(index);
    if (on) this.isolateShown(d);
    this.refreshItemVisibility();
    this.panel.refreshVisibility();
  }

  /**
   * 522차: 분리한 뒤 나무 체크로 숨긴 것을 모두 다시 켜면 분리도 끝낸다(「분리 풀기」와 같은 상태 — 분리하며 켠 「숨긴 형상 보기」도 끈다).
   * 전에는 단추가 「분리 풀기」로 남아, 모두 보이는데도 다음 누름이 다시 분리하지 않고 분리만 풀었다. 555차: 분리하기 전에 숨긴 것이 남아 있어도 분리는 끝난다
   */
  private isolateShown(d: SkpDoc): void {
    const [nodes, rows] = this.isolateHid;
    // 분리하며 숨긴 노드가 처음부터 없으면(바깥 그룹에 바로 든 형상만 숨김) 그 바깥 그룹을 다시 켤 때까지 분리 중이다
    if (!nodes.length && !rows.length && d.hiddenOwn.size) return;
    if (this.isolatedOn && !nodes.some((n) => d.hiddenNodes.has(n)) && !rows.some((i) => d.hiddenOutline.has(i))) this.endIsolate();
  }

  /** 노드 보이기·숨기기: 따로 나눈 노드는 항목째, 나누지 않은 깊은 노드는 그물 안 구간째(코어 setHiddenRanges) */
  setNodeVisible(node: number, on: boolean): void {
    const d = this.doc;
    if (!d?.tree || !canHideNode(d, node)) return;
    this.lookTouched('hiddenNodes');
    if (on) d.hiddenNodes.delete(node);
    else d.hiddenNodes.add(node);
    // 555차: 분리한 것의 바깥 그룹을 껐다 켜면 바로 든 형상도 보인다
    if (on) d.hiddenOwn.delete(node);
    if (on) this.isolateShown(d);
    this.refreshItemVisibility();
    this.panel.refreshVisibility();
  }

  setExpanded(node: number, on: boolean): void {
    const d = this.doc;
    if (!d?.tree) return;
    if (on) d.expanded.add(node);
    else {
      // 접으면 안쪽에 펼쳐 둔 것도 접는다
      for (const n of [...d.expanded]) if (isAncestor(d.tree, node, n)) d.expanded.delete(n);
    }
    this.panel.rerender();
    this.refreshStatus();
  }

  collapseAll(): void {
    const d = this.doc;
    if (!d) return;
    d.expanded.clear();
    this.panel.rerender();
  }

  setPickMode(mode: PickMode): void {
    const d = this.doc;
    if (!d || d.pickMode === mode) return;
    d.pickMode = mode;
    this.panel.rerender();
  }

  setShowSoft(on: boolean): void {
    const d = this.doc;
    if (!d) return;
    d.showSoft = on;
    this.refreshItemVisibility();
    this.panel.rerender();
  }

  /** 숨긴 형상(면·모서리·주석) 보기, objects면 숨긴 개체(그룹·컴포넌트) 보기(552차 — SketchUp처럼 따로 켠다. 스타일의 값이라 장면이 바꾼다) */
  setShowHidden(on: boolean, objects = false): void {
    const d = this.doc;
    if (!d) return;
    this.lookTouched('style');
    // 분리하며 켠 보기를 사람이 바꾸면 그 값을 남긴다(분리를 풀어도 되돌리지 않음)
    this.ghostOn &= objects ? 1 : 2;
    if (objects) d.showHiddenObjects = on;
    else d.showHidden = on;
    this.refreshItemVisibility();
    this.panel.rerender();
  }

  /** 항목마다 보이기(부드러운·숨긴 형상 켜짐, 숨긴 윗단계·노드)를 뷰어에 맞춘다. 강조 선분도 다시 모은다 */
  private refreshItemVisibility(): void {
    const d = this.doc;
    const v = this.viewer;
    if (!d || !v) return;
    const n = d.scene.meshes.length + d.scene.lines.length;
    for (let i = 0; i < n; i++) v.setItemVisible(this.itemId(i), itemVisible(d, i));
    // 점 묶음(보조점)은 주석 켜고 끄기만 따른다
    for (const p of d.scene.points ?? []) {
      const k = d.annotationKind.get(p.id);
      v.setItemVisible(p.id, !k || annotationShown(d, k));
    }
    // 나누지 않은 깊은 노드 숨김: 항목마다 구간을 합쳐 한 번에 넘기고, 더는 숨길 것이 없는 항목은 푼다
    this.hiddenRanges = hiddenNodeRanges(d);
    // 숨긴 그룹·컴포넌트 안·장면이 숨기는 맨 위 주석 선(치수선·지시선·보조선·단면 기호) 구간 — 라벨과 같이 숨긴다(annotations.ts — 뷰어가 있으면 받아 둠)
    for (const [item, list] of annotating?.annotationHiddenRanges(d) ?? []) this.hiddenRanges.set(item, list);
    // 장면이 다시 보이게 한 숨김 개체: 반투명 숨긴 형상은 숨긴다(보통 색 그림과 겹치지 않게). 516차: 여러 노드가 함께 쓰는 보통 색 그림 항목 안에서는
    // 지금 보이지 않을 노드(그 장면이 다시 보이지 않거나 숨긴 노드)의 구간을 숨긴다
    for (const [item, list] of [...revealGhostRanges(d), ...revealHiddenRanges(d)]) {
      const cur = this.hiddenRanges.get(item);
      this.hiddenRanges.set(item, cur ? normalizeRanges([...cur, ...list]) : list);
    }
    // 561차: 앞 판과 견주는 동안 겹쳐 그린 것이 대신하는 그룹
    d.compare?.cover(this.hiddenRanges);
    d.plates?.cover(this.hiddenRanges);
    // 카메라를 보는 그물은 삼각형을 모두 숨기면 그 배치의 모서리(윤곽선)도(hiddenSelection)
    const next = new Set<string>();
    for (const [item, list] of this.hiddenRanges) {
      const id = this.itemId(item);
      next.add(id);
      v.setHiddenRanges(id, hiddenSelection(d, item, list));
    }
    for (const id of this.rangedIds) {
      if (next.has(id)) continue;
      const item = d.meshIndex.get(id) ?? (d.lineIndex.has(id) ? d.scene.meshes.length + d.lineIndex.get(id)! : -1);
      v.setHiddenRanges(id, item >= 0 ? hiddenSelection(d, item, null) : null);
    }
    this.rangedIds = next;
    // 507차: 윗단계 항목(outline)도 — 선택 탭 「상태 숨김」 줄이 「모두 보이기」 뒤에도 남았다
    if (d.selection?.kind === 'node' || d.selection?.kind === 'outline') this.applySelection(d.selection, false);
    // 507차: 글·치수 라벨도 여기서 맞춘다 — 분리해서 보기·모두 보이기·장면만 맞추고 숨기기 단추·나무 체크·숨긴 형상 보기는 빠져, 숨긴 그룹의 글이 그 자리에 떠 있었다
    this.refreshAnnotations();
  }

  /** 문자·치수 라벨을 보이기 상태(태그·숨긴 노드·켜고 끄기)에 맞춰 다시 그린다 */
  private refreshAnnotations(): void {
    const d = this.doc;
    const l = this.labels;
    if (!d || !l) return;
    // 507차: 숨기기마다 부르므로 태그마다 한 번만 본다(tagHidden은 이름으로 태그를 찾아 태그 수의 제곱)
    const hiddenTags = new Set(d.tags.filter((t) => d.hiddenTags.has(t.name) || folderHidden(d, t.folder)).map((t) => t.name));
    const v = this.viewer;
    if (v) fileSections?.syncSectionPlanes(v, d);
    const sec = v?.section ?? null;
    l.setFilter({
      texts: d.showTexts && !d.plates?.raised,
      dimensions: d.showDimensions && !d.plates?.raised,
      // 518차: 단면 기호 글은 단면 기호와 함께 켜고 끈다
      sectionPlanes: d.showSectionPlanes && !d.plates?.raised,
      hiddenTags,
      isNodeHidden: (n) => nodeHiddenForLabels(d, n),
      showHidden: d.showHidden,
      showHiddenObjects: d.showHiddenObjects,
      section: sec ? { normal: sec.normal, offset: sec.offset } : null,
      // 여러 단면: 그룹 안 단면은 그 노드(와 안쪽) 라벨만 자른다
      sections: v ? fileSections?.sectionScopes(v, d) : undefined,
    });
    this.refreshMarks();
  }

  /**
   * 치수·지시선 끝 표시(화면 크기)를 그 선분 묶음과 같이 보이게: 묶음이 보일 때(태그·주석 켜고 끄기·숨김·숨긴 그룹 — 코어에 건 것과 같은 판정),
   * 표시가 놓인 노드가 숨지 않았을 때, 그 묶음을 자르는 단면의 남는 쪽. 색은 묶음이 지금 띠는 색(선 색 대비로 바꾼 색)
   */
  private refreshMarks(): void {
    const m = this.marks;
    const d = this.doc;
    const v = this.viewer;
    if (!m) return;
    if (!d || !v || !Object.keys(d.annotationMarks).length) {
      m.setVisibility(null);
      return;
    }
    const lineOf = (id: string): (typeof d.scene.lines)[number] | undefined => {
      const li = d.lineIndex.get(id);
      return li === undefined ? undefined : d.scene.lines[li];
    };
    const want = this.lineColorWant;
    m.setVisibility({
      lineVisible: (id) => {
        const li = d.lineIndex.get(id);
        const l = li === undefined ? undefined : d.scene.lines[li];
        return !!l && !d.plates?.raised && itemVisible(d, d.scene.meshes.length + li!) && !(l.group && tagHidden(d, l.group));
      },
      nodeHidden: (n) => nodeHiddenByUser(d, n),
      color: (id) => rgbCss(want.get(id) ?? lineOf(id)?.color ?? DEFAULT_EDGE_COLOR),
      faint: (id) => !!lineOf(id)?.dashed,
      sections: fileSections?.sectionScopes(v, d) ?? [],
    });
  }

  closePanel(): void {
    this.setPanelOpen(false);
  }

  /**
   * 패널을 선택 탭으로 연다(고른 것 카드의 "자세히"). 좁은 화면은 아래 시트가 3D 보기를 줄이므로,
   * 바뀐 높이에서 고른 것이 가려지지 않게 그것에 맞춰 본다
   */
  private showEntityTab(): void {
    const d = this.doc;
    if (!d) return;
    d.panelTab = 'entity';
    this.panel.show(d);
    this.setPanelOpen(true);
    // 257차: 두 프레임 뒤 그 문서가 그대로일 때만(그 사이 다른 파일이 열리면 새 문서의 장면 맞춤을 끝냈다)
    if (this.narrow) requestAnimationFrame(() => requestAnimationFrame(() => this.doc === d && this.zoomSelection()));
  }

  private showInfoTab(): void {
    const d = this.doc;
    if (!d) return;
    d.panelTab = 'info';
    this.panel.show(d);
    this.setPanelOpen(true);
  }

  // ───────────────────────── 보기 명령 ─────────────────────────

  setProjection(p: Projection): void {
    this.stopSlideshow();
    this.projection = p;
    this.viewer?.setProjection(p);
    // 걷기·2점 투시는 원근에서만
    if (p !== 'perspective') {
      if (this.walking) this.setWalk(false);
      if (this.twoPointOn) this.setTwoPoint(false);
    }
    this.refreshToolbar();
    this.refreshCamBar();
  }

  setRenderMode(m: RenderMode): void {
    this.lookTouched('style');
    this.renderMode = m;
    this.viewer?.setRenderMode(m);
    this.applyLineContrast();
    // X-ray·와이어프레임은 형상이 글을 가리지 않는다
    this.labels?.resetOcclusion();
    this.refreshToolbar();
  }

  // ───────────────────────── 걷기·시야각·2점 투시 ─────────────────────────

  /** 걷는 중(코어 setNavigation('walk'))·2점 투시 켜짐·조이스틱 */
  walking = false;
  /** 걷기 중력(바닥 따라가기)·부딪힘(벽 앞 멈춤) — 코어 0.8.0, SketchUp 걷기처럼 처음엔 켬(이 창에서만 기억) */
  private walkGravity = true;
  private walkCollide = true;

  setWalkGravity(on: boolean): void {
    this.walkGravity = on;
    if (this.walking) this.viewer?.setNavigation('walk', { gravity: on });
    this.refreshCamBar();
  }

  setWalkCollide(on: boolean): void {
    this.walkCollide = on;
    if (this.walking) this.viewer?.setNavigation('walk', { collide: on });
    this.refreshCamBar();
  }
  /** 2점 투시로 둔 렌즈 이동을 앱이 쥐고 있는지(돌리면 onCamera가 되돌린다) — 화면에 보이는 켜짐은 아래 twoPointShown */
  twoPointOn = false;
  /** 「2점 투시」 눌림(카메라 띠·보기 설정 메뉴): 지금 카메라가 정말 2점 투시일 때만(541차 — 옮기다 멈춘 기운 카메라는 아니다) */
  get twoPointShown(): boolean {
    return this.twoPointOn && !!this.viewer && sceneCamera!.isTwoPoint(this.viewer.getCamera());
  }
  private stick!: WalkStick;

  /**
   * 걷기(SketchUp 걷기·둘러보기·카메라 위치 정하기): 끌기 = 제자리에서 둘러보기, 휠·W/S·↑/↓ = 앞뒤, A/D = 옆, ←/→ = 돌기, E/Q·PageUp/PageDown = 위·아래(310차 — 카메라 띠 안내도 E/Q),
   * 두 번 누르기 = 그 자리에 눈높이(5′6″)로 서기. 원근으로 바꾸고 측정·2점 투시·장면 재생은 끈다. 휴대폰은 조이스틱으로 걷는다.
   * 코어 0.8.0 중력(바닥·계단 따라가기 — 그동안 위아래 키는 듣지 않는다)·부딪힘(벽 앞 멈춤)은 카메라 띠에서 켜고 끈다(처음엔 켬)
   */
  setWalk(on: boolean): void {
    const v = this.viewer;
    const d = this.doc;
    if (!v || !d) return;
    if (on) {
      if (this.measureTool?.active || this.measureFirstUse.wanted) this.setMeasureMode(null);
      this.stopSlideshow();
      // 543차: 장면으로 옮기는 중이면 그 자리에서 멈추고, 세로 화면에서 넓힌 시야각은 그대로 걷는다 — 전에는 여기서 되돌리느라(unwidenScene) 눈이 뒤로 물러나
      // (시야각 35° 장면이면 대상점까지의 약 3배) 집 안 장면에서 걷기를 켜면 벽 밖에 섰다
      if (this.sceneFit) this.stopCameraAnim();
      if (this.twoPointOn) this.setTwoPoint(false);
      if (this.projection !== 'perspective') this.setProjection('perspective');
      v.setNavigation('walk', walkOptionsFor(d.scene.units, this.walkGravity, this.walkCollide));
      this.els.camBar.hidden = false;
    } else v.setNavigation('orbit');
    this.walking = on;
    this.userMoved = true;
    this.refreshCamBar();
    this.refreshToolbar();
    this.refreshStatus();
  }

  /** 세로 시야각(도, 10~120): 렌즈 이동(2점 투시)은 같은 자리에 남게 함께 맞춘다. 세로 화면 맞춤은 끝낸다 */
  setFov(deg: number): void {
    const v = this.viewer;
    if (!v || !Number.isFinite(deg)) return;
    const f = (Math.min(120, Math.max(10, deg)) * Math.PI) / 180;
    this.sceneFit = null;
    v.setCamera(sceneCamera!.withFov(v.getCamera(), f));
    this.viewTouched(true);
    this.refreshCamBar();
  }

  /** 2점 투시(SketchUp 카메라 › 2점 투시): 수평으로 보고 렌즈를 위아래로 옮겨 세로선을 곧게. 돌려 앙각이 생기면 끝난다 */
  setTwoPoint(on: boolean): void {
    const v = this.viewer;
    if (!v || !this.doc) return;
    this.stopCameraAnim();
    if (on) {
      if (this.walking) this.setWalk(false);
      if (this.projection !== 'perspective') this.setProjection('perspective');
      const c = sceneCamera!.twoPointCamera(v.getCamera());
      if (!c) {
        // 가벼운 글(159차): 떠 있는 해석 경고·오류를 덮지 않는다(그 알림을 닫고 다시 누르면 이 까닭이 보임)
        this.showNotice('info', '2점 투시로 바꿀 수 없습니다', '곧장 위·아래를 보는 보기(앙각 80° 넘게)는 2점 투시가 되지 않습니다. 옆에서 보도록 돌린 뒤 다시 켜세요.', true);
        return;
      }
      this.twoPointOn = true;
      v.setCamera(c);
    } else {
      this.twoPointOn = false;
      v.setCamera(sceneCamera!.threePointCamera(v.getCamera()));
    }
    this.viewTouched(true);
    this.refreshCamBar();
  }

  /**
   * 카메라 띠 열기(보기 설정 메뉴). 측정 띠를 쓰는 화면(휴대폰·손가락 기기)은 두 띠가 3D 보기 아래 같은 자리라
   * 카메라 띠가 측정 띠를 덮지 않게 측정 도구를 끈다(걷기를 켤 때처럼 — 43차. 켜져 있지 않으면 바뀌는 것이 없다 — 받는 중인 바람만 거둔다)
   */
  openCamBar(): void {
    if (this.bandQuery?.matches) this.setMeasureMode(null);
    this.els.camBar.hidden = false;
    this.refreshCamBar();
    this.refreshSelBar();
  }

  /** 카메라 띠 닫기: 걷기도 끝낸다 */
  private closeCamBar(): void {
    if (this.walking) this.setWalk(false);
    this.els.camBar.hidden = true;
    this.refreshCamBar();
    this.refreshSelBar();
  }

  /** 카메라 띠(시야각 값·걷기·2점 투시 눌림·안내)와 조이스틱을 지금 상태로 */
  private refreshCamBar(): void {
    const e = this.els;
    const v = this.viewer;
    if (!e) return;
    const touch = !!this.coarseQuery?.matches;
    this.stick?.setVisible(this.walking && touch && !!this.doc);
    if (!e.camBar.hidden && v) {
      // 화면 읽기 값은 옆에 보이는 값 글 그대로(155차 — 속 수 대신)
      const fov = Math.round(v.fov);
      const fovText = `${fov}°`;
      e.fovValue.textContent = fovText;
      setRange(e.fovRange, fov, fovText);
      const persp = v.getProjection() === 'perspective';
      e.fovRange.disabled = !persp;
      press(e.walkBtn, this.walking);
      press(e.twoPointBtn, this.twoPointShown);
      for (const [b, on] of [
        [e.gravityBtn, this.walkGravity],
        [e.collideBtn, this.walkCollide],
      ] as const) {
        b.hidden = !this.walking;
        press(b, on);
      }
      e.camText.replaceChildren(
        h('b', { class: 'mb-value' }, this.walking ? '걷기' : '카메라'),
        h(
          'span',
          { class: 'mb-sub', 'data-i18n-skip': '' },
          // 542차: 넣기 전에 지금 언어로 — 번역층은 다음 박자에 바꿔, 아래에서 한국어 줄 수로 잰 자리가 영어·독일어의 늘어난 줄에 덮였다
          uiText(this.walking
            ? touch
              ? '한 손가락 끌기: 둘러보기 · 조이스틱: 걷기 · 두 손가락: 벌려 앞으로·끌어 옆/위아래 · 두 번 누르기: 그 자리에 서기'
              : this.walkGravity
                ? '끌기: 둘러보기 · W/S·↑/↓: 앞뒤 · A/D: 옆 · ←/→: 돌기 · Shift: 빠르게 · 두 번 누르기: 그 자리에 서기 · Esc: 끝내기(중력을 끄면 E/Q로 위아래)'
                : '끌기: 둘러보기 · W/S·↑/↓: 앞뒤 · A/D: 옆 · ←/→: 돌기 · E/Q: 위아래 · Shift: 빠르게 · 두 번 누르기: 그 자리에 서기 · Esc: 끝내기'
            : persp
              ? '시야각을 바꾸거나 걷기·2점 투시를 켭니다'
              : '평행 투영에서는 시야각을 쓰지 않습니다'),
        ),
      );
    }
    // 조이스틱은 카메라 띠 위에(joystick.ts place). 넓은 화면 측정값 칸도(184차 — vcb.ts liftAbove)
    this.stick?.place(e.camBar, e.sceneTabs);
    this.vcb.liftAbove(e.camBar);
  }

  // ───────────────────────── 해 조명·그림자·안개 ─────────────────────────

  /** 지금 그림자 설정(모형, 장면이 기억하면 그 장면의 것) */
  private activeShadow: SkpShadowMeta | null = null;
  /** 그림자를 그리는지(처음엔 파일의 그림자 보이기) */
  shadowsOn = false;
  /** 안개를 그리는지(처음엔 스타일의 안개)와 안개 거리·색을 읽을 스타일 */
  fogOn = false;
  private fogStyle: SkpStyleMeta | null = null;

  setShadows(on: boolean): void {
    this.lookTouched('shadow');
    this.shadowsOn = on;
    this.applyLighting();
    this.refreshToolbar();
    // 549차: 정보 탭의 「그림자 보이기」와 해 줄이 지금 상태를 따르게
    if (this.doc?.panelTab === 'info') this.panel.rerender();
  }

  setFogOn(on: boolean): void {
    this.lookTouched('style');
    this.fogOn = on;
    this.applyLighting();
  }

  /**
   * 주변 가림(코어 0.49.0 화면 공간 SSAO — 45차 요청, 54차): 켜면 음영 계열 방식에서 면이 만나는 구석·틈·물체가 놓인 바닥을 어둡게 한다.
   * 기본은 끔(SketchUp 기본 스타일처럼 — 켜면 불투명 깊이를 한 번 더 그린다). 새 문서에서도 고른 값을 이어 간다(이번 실행 동안).
   * 움직이는 동안 끄기(0.50.0 moving 'off'): 끌기·휠·카메라 움직임 동안은 가림을 그리지 않고 멈춘 첫 그림부터 다시 그린다 —
   * 기본은 휴대폰이거나 큰 모형(나눠 올리는 기준)일 때 켬, 사용자가 고르면 그 값. 근거(54차, 헤드리스 Chrome·M1 Pro GPU, 멈춘 화면 그리기 + 1화소 읽기):
   * 넓은 화면(950 × 685)에서 큰 표본 셋(삼각형 34만~115만)은 가림을 켜면 한 그림이 가운데값으로 1.0~7.4 ms 늘고(165 MB 10.3~11.3 → 17.9~18.5 ms)
   * 예제 집은 0.8 ms 늘었다(휴대폰 화면 재기는 끔·켬 모두 17 ms 안팎에 붙어 가르지 못했다). 휴대폰 GPU를 그 1/3~1/5로 보면(코어 README 0.49.0 어림)
   * 큰 모형은 움직이는 그림마다 3~37 ms가 더해져 60 fps 몫(16.7 ms)을 넘기 쉽다
   */
  aoOn = false;
  private aoMovingChoice: boolean | null = null;

  get aoMovingOff(): boolean {
    return this.aoMovingChoice ?? (!!this.phoneQuery?.matches || (!!this.doc && isBigScene(this.doc)));
  }

  setAmbientOcclusion(on: boolean): void {
    this.aoOn = on;
    this.applyAmbientOcclusion();
  }

  setAoMovingOff(on: boolean): void {
    this.aoMovingChoice = on;
    this.applyAmbientOcclusion();
  }

  private applyAmbientOcclusion(): void {
    this.viewer?.setAmbientOcclusion(this.aoOn ? { moving: this.aoMovingOff ? 'off' : 'keep' } : null);
  }

  /**
   * 코어 조명·안개를 지금 상태로: 그림자를 켰거나 파일이 해로 음영을 칠하면 그 날짜·시각·위치의 해(설정이 없으면 SketchUp 기본 11월 8일 13:30 볼더),
   * 아니면 예전 고정 조명. 안개는 장면 범위로 정한 기본 거리(스타일 거리가 있으면 그것). 계산(sun.ts)은 코어와 함께 받아 뷰어가 있으면 늘 있다
   */
  private applyLighting(): void {
    const v = this.viewer;
    const d = this.doc;
    const L = sunLight;
    if (!v || !L) return;
    const s = this.activeShadow;
    v.setLighting(d && (this.shadowsOn || L.usesSun(s)) ? L.lightingForShadow(L.shadowOrDefault(s), this.shadowsOn) : null);
    v.setFog(d && this.fogOn ? L.fogFor(this.fogStyle, d.scene.bounds) : null);
    this.labels?.retint();
  }

  /** 외곽선(스타일 "윤곽선" — 코어 화면 공간 외곽선). 굵기는 스타일 굵기, 스타일에 없으면 기본 굵기 */
  profilesOn = false;
  private static readonly PROFILE_WIDTH = 2;
  private profileWidth = SkpViewerApp.PROFILE_WIDTH;

  setProfiles(on: boolean): void {
    this.lookTouched('style');
    this.profilesOn = on;
    this.applyEdgeLooks();
    this.refreshToolbar();
  }

  /**
   * 뒤 모서리(스타일 "뒤 모서리" — 코어 hiddenEdges): 면 뒤로 가려진 모서리를 흐린 점선으로.
   * 코어 0.8.0 shaded로 SketchUp처럼 음영 방식에서도 그리고, 점선 색은 지금 모형 모서리가 띠는 색이다
   */
  backEdgesOn = false;

  setBackEdges(on: boolean): void {
    this.lookTouched('style');
    this.backEdgesOn = on;
    this.applyEdgeLooks();
    this.refreshToolbar();
  }

  /**
   * 코어 선 색 선택(0.8.0): 외곽선 굵기·색, 뒤 모서리 점선(음영 방식에서도)·색, 그물 윤곽선 색(카메라를 보는 컴포넌트 —
   * 와이어프레임·X-ray에서 재질 색 대신 모형 모서리와 같은 색). 스타일 모서리 색·테마·그리기 방식·배경이 바뀌면 다시 넘긴다
   */
  private applyEdgeLooks(): void {
    const v = this.viewer;
    if (!v) return;
    const looks = edgeLooks(
      { mode: this.renderMode, theme: this.theme, backdrop: this.backdrop, sky: this.fileBg ? this.styleSky : null },
      this.doc ? this.styleEdge : null,
      DEFAULT_EDGE_COLOR,
    );
    v.setRenderOptions({
      profiles: this.profilesOn ? { width: this.profileWidth, color: looks.profile } : null,
      hiddenEdges: this.backEdgesOn ? { shaded: true, color: looks.edge } : null,
      edgeColor: looks.edge,
    });
  }

  /** 태그 색으로 칠하기(스타일 "태그 색으로" — 코어 setItemColor, 장면을 올리면 풀리므로 다시 건다) */
  colorByTag = false;

  setColorByTag(on: boolean): void {
    this.lookTouched('style');
    this.colorByTag = on;
    const d = this.doc;
    const v = this.viewer;
    if (!d || !v) return;
    const colors = tagColors(d);
    for (const m of d.scene.meshes) v.setItemColor(m.id, on ? (colors.get(m.id) ?? null) : null);
  }

  /** 스타일의 외곽선·태그 색을 따른다(기억하지 않은 값은 그대로). 큰 모형은 외곽선을 처음에 끈다(그물을 한 번 더 그린다) */
  private applyStyleLooks(style: SkpStyleMeta | null | undefined, first: boolean): void {
    const d = this.doc;
    if (typeof style?.profileWidth === 'number') this.profileWidth = Math.min(5, Math.max(1, style.profileWidth));
    // 460차: 새 문서에서 스타일에 굵기가 없으면(옛 판·범위 밖) 앞 파일의 굵기를 이어 쓰지 않고 기본 굵기
    else if (first) this.profileWidth = SkpViewerApp.PROFILE_WIDTH;
    if (typeof style?.profiles === 'boolean') this.setProfiles(style.profiles && !(first && d && isBigScene(d)));
    else if (first) this.setProfiles(false);
    if (typeof style?.backEdges === 'boolean') this.setBackEdges(style.backEdges);
    else if (first) this.setBackEdges(false);
    if (typeof style?.colorByTag === 'boolean') this.setColorByTag(style.colorByTag);
    else if (first) this.setColorByTag(false);
  }

  /**
   * 라벨 가림: 음영 방식에서 라벨 기준점의 화면 자리에서 고른 형상(불투명 면, 또는 면에 붙은 모서리 — 코어는 선을 면보다 앞세운다)이
   * 기준점보다 앞에 있으면 가렸다. 단면에 잘린 쪽·숨긴 항목은 코어가 고르지 않는다. 반투명 면(유리)과 주석 선(치수선·지시선)은 가리지 않는다
   */
  private labelOccluded(p: readonly number[], x: number, y: number, f: ViewFrame): boolean {
    const v = this.viewer;
    const d = this.doc;
    if (!v || !d || !SHADED_MODES.has(this.renderMode)) return false;
    const hit = v.pick(x, y);
    if (!hit || hit.section || hit.kind === 'point') return false;
    if (hit.kind === 'mesh') {
      const k = d.meshIndex.get(hit.id);
      const mesh = k === undefined ? undefined : d.scene.meshes[k];
      if (!mesh || mesh.color[3] < 0.999) return false;
    } else if (d.annotationKind.has(hit.id) || d.extras?.soft.has(hit.id)) return false;
    const b = d.scene.bounds;
    const diag = b ? Math.hypot(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]) : 0;
    return !!annotating?.occludedBy(f, p, hit.point, diag * 0.002);
  }

  // 격자·뷰 큐브·좌표축 상태는 뷰어가 들고 있다(뷰어를 만들기 전에는 뷰어 기본값 켜짐)
  get gridOn(): boolean {
    return this.viewer?.gridVisible ?? true;
  }

  get cubeOn(): boolean {
    return this.viewer?.viewCubeVisible ?? true;
  }

  get axesOn(): boolean {
    return this.viewer?.axesVisible ?? true;
  }

  toggleGrid(on = !this.gridOn): void {
    this.viewer?.setGridVisible(on);
    this.refreshToolbar();
  }

  toggleCube(on = !this.cubeOn): void {
    this.viewer?.setViewCubeVisible(on);
    this.refreshToolbar();
  }

  toggleAxes(on = !this.axesOn): void {
    this.lookTouched('style');
    // 왼쪽 아래 축 표시와 장면 안 축선을 함께(113차 격자를 끈 동안, 117차부터 격자가 보여도 — annotations.ts showAxes, 코어와 함께 받음: 뷰어가 있으면 늘 있다)
    annotating?.showAxes(this.viewer, on);
    this.refreshToolbar();
  }

  /** 줄자 켜고 끄기 */
  toggleMeasure(on = this.measureModeNow !== 'tape'): void {
    this.setMeasureMode(on ? 'tape' : null);
  }

  /** 각도기 켜고 끄기 */
  toggleProtractor(on = this.measureModeNow !== 'protractor'): void {
    this.setMeasureMode(on ? 'protractor' : null);
  }

  /** 지금 켠 측정 도구(조각을 받는 중이면 받은 뒤 켤 도구 — 단추 눌림·다시 누르기가 이것을 따른다) */
  private get measureModeNow(): MeasureMode | null {
    return this.measureTool?.mode ?? this.measureFirstUse.wanted;
  }

  private setMeasureMode(mode: MeasureMode | null): void {
    if (!this.doc) return;
    const t = this.measureTool;
    if (!t) {
      // 측정 도구 조각을 아직 받지 못했다: 받은 뒤에 켠다(받는 동안 다시 누르면 바람만 바뀐다 — 받기는 한 번)
      this.measureFirstUse.request(mode);
      this.refreshToolbar();
      this.refreshStatus();
      return;
    }
    // 측정은 궤도 보기에서(걷기의 끌기는 둘러보기다). 측정 띠를 쓰는 화면은 카메라 띠가 측정 띠를 덮으므로 닫는다(43차 — 걷기도 끝남)
    if (mode && this.bandQuery?.matches) this.closeCamBar();
    if (mode && this.walking) this.setWalk(false);
    // 끄면 숨는 띠 안 초점은 끄는 도구의 버튼으로(✕·Esc·T·도구 막대가 모두 여기 — 189차, 44차 ✕와 같은 곳). 띠 밖 초점은 그대로
    const back = keepBarFocus(this.els.measureBar, this.measureModeNow === 'protractor' ? this.els.protractorBtn : this.els.measureBtn);
    t.setMode(mode);
    if (!mode) this.doc.measure = null;
    this.doc.plates?.hold();
    this.panel.refreshSelection();
    this.refreshToolbar();
    this.refreshStatus();
    back();
  }

  /**
   * 처음 켤 때 받던 측정 도구 조각이 왔다(또는 받지 못했다): 그때까지 바란 도구를 켜고, 받지 못했으면 바랐을 때만 알린다.
   * 229차: 조각을 받지 못했으면 그 알림에 다시 시도(그 버튼 동작을 다시 — 받은 뒤 그 도구를 켠다)
   */
  private measureArrived(want: MeasureMode | null, error: unknown): void {
    if (error) {
      const chunk = isChunkLoadError(error);
      if (want) this.showNotice('error', '측정 도구를 열 수 없습니다', chunk ? chunkFailText('measure', navigator.onLine !== false) : errorParts(error));
      if (want && chunk) this.retryNote('measure', () => this.setMeasureMode(want));
    } else if (want && this.measureTool && this.doc) {
      this.setMeasureMode(want);
      return;
    }
    this.refreshToolbar();
    this.refreshStatus();
  }

  // ───────────────────────── 단면 ─────────────────────────

  /** 단면 축 고르기(null = 끔). 앞서 켠 축이면 그 위치·뒤집기, 처음 켜는 축이면 가운데 */
  setSectionAxis(axis: SectionAxis | null): void {
    const v = this.viewer;
    const d = this.doc;
    if (!v || !d) return;
    this.lookTouched('sectionPlanes');
    keepAxisSection(d, v);
    // 축 단면은 파일 단면을 대신한다
    const had = d.fileSections.length;
    d.fileSections = [];
    // 551차: 장면이 자르기를 꺼 보이지 않는 활성 단면은 「끔」으로 지우지 않는다
    if (axis || d.cuts.on) d.cuts = { active: [], on: true };
    d.sectionSkipped = { scope: 0, limit: 0 };
    if (!axis) v.setSection(null);
    else {
      const was = d.axisSections?.[axis];
      v.setSectionAxis(axis, was?.t ?? 0.5, { caps: this.caps, outline: true, plane: true, flip: !!was?.flip });
    }
    // 507차: 패널의 파일 단면 줄도 꺼진 꼴로(줄 누르기·장면은 패널을 다시 그려, 도구 막대로 끄면 줄이 눌린 채·「파일 단면 모두 끄기」가 남았다)
    if (had && d.panelTab === 'tags') this.panel.rerender();
    this.refreshToolbar();
  }

  flipSection(): void {
    this.lookTouched('sectionPlanes');
    this.viewer?.flipSection();
    this.refreshToolbar();
  }

  /** 잘린 면 채우기(닫힌 입체만): 처음엔 파일 스타일을 따르고, 사용자가 켜고 끈다(323차: 단면 메뉴 항목 — 장면 카메라 조각 sectionMenu — 이 읽는다, private이 아님 — 타입만) */
  sectionFill = true;

  /** 지금 축 단면(X·Y·Z 단추로 둔 것 — 파일 단면이 켜져 있으면 null, 532차). 도구 막대와 단면 메뉴(sectionMenu)의 눌림·체크 */
  get sectionAxis(): SectionAxis | null {
    return axisSectionOf(this.doc, this.viewer);
  }

  /** 코어 단면 채우기 선택 */
  private get caps(): 'closed' | 'none' {
    return this.sectionFill ? 'closed' : 'none';
  }

  setSectionFill(on: boolean): void {
    this.lookTouched('style');
    this.sectionFill = on;
    this.applySectionFill();
    this.refreshToolbar();
  }

  /** 지금 단면 평면 모두에 채우기 선택을 다시 건다 */
  private applySectionFill(): void {
    const v = this.viewer;
    if (!v) return;
    v.sections.forEach((_, i) => v.setSectionOptions({ caps: this.caps }, i));
  }

  setPanelOpen(on: boolean): void {
    if (this.panelOpen === on) return;
    const h0 = this.els.viewHost.clientHeight;
    this.panelOpen = on;
    this.refreshChrome();
    this.stick?.place(this.els.camBar, this.els.sceneTabs);
    // 닫으면 패널(또는 가르개) 안 초점은 패널 단추로(44차 — 패널 닫기 단추와 함께 사라졌다)
    if (!on) focusIfLost(this.els.panelBtn);
    // 507차: 패널을 닫은 채 3D에서 고른 줄도 열 때 보이게(숨은 동안은 굴리지 못한다)
    else this.panel.refreshSelection(true);
    this.afterPanelSize(h0);
  }

  /**
   * 패널을 여닫거나 크기를 바꾼 뒤. 555차: 넓은 화면에서 옆 패널이 3D 보기 폭을 바꿔도 장면을 새 폭에 맞춘다 — 전에는 창 폭이 바뀔 때만 맞춰,
   * 종횡비를 고정한 장면은 파일을 열며 패널이 나타나는 만큼 틀의 양옆이 잘렸다
   */
  private afterPanelSize(h0: number): void {
    if (!this.viewer || !this.doc) return;
    if (this.narrow) this.afterViewHeightChange(h0);
    else this.refitScene();
  }

  /**
   * 좁은 화면에서 아래 시트가 3D 보기 높이를 바꾼 뒤: 사용자가 보기를 움직이지 않았으면 다시 전체 보기,
   * 확대·이동해 두었으면 위쪽에 보이던 것이 같은 자리·같은 크기로 남게 카메라를 옮긴다(장면 보기는 시야각만 — keepView).
   */
  private afterViewHeightChange(h0: number): void {
    const v = this.viewer;
    if (!v) return;
    const h1 = this.els.viewHost.clientHeight;
    if (!this.userMoved) {
      // 257차: 두 프레임 사이 다른 파일이 열렸으면 하지 않는다(새 문서가 기억한 처음 보기를 전체 보기로 덮고 장면 맞춤을 끝냈다)
      const d = this.doc;
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (this.doc !== d) return;
          // 뷰 큐브를 끌어 돌린 뒤 등(움직였다고 적지 않은 경우)에도 넓힌 시야각으로 전체 보기를 하지 않게
          this.unwidenScene();
          this.refitView(v, () => v.fit(false));
        }),
      );
      return;
    }
    this.keepView(v, h0, h1);
  }

  /**
   * 543차: 시트가 3D 보기 높이를 h0 → h1로 바꿀 때 움직여 둔 보기 지키기. 장면 보기(파일이 기억한 처음 카메라도)는 휴대폰을 돌릴 때처럼 눈 자리를 두고 시야각만 새 크기에 맞춘다 —
   * 전에는 대상점과 거리를 옮겨, 세로 화면에 맞춰 넓힌 시야각에서는 눈이 몇 m 떠올랐다(「앞마당」이 지붕을 내려다보는 그림이 되고 집은 시트 밑으로). 걷는 동안도 눈을 옮기지 않는다(벽을 지나감)
   */
  private keepView(v: Viewer3d, h0: number, h1: number): void {
    if (this.sceneFit) this.refitScene();
    if (this.sceneFit || this.walking || !(h0 > 0 && h1 > 0) || h0 === h1) return;
    this.refitView(v, () => v.setCamera(sceneCamera!.keepViewOnHeightChange(v.getCamera(), h0, h1)));
  }

  /**
   * 555차: 시트 높이가 바뀌어 보기를 다시 맞춘다. 옮기던 카메라는 끝 자리로 마친 뒤 맞추고(0만큼 돌리면 코어가 마친다 — 카메라는 그대로) 기록의 지금 칸을 고친다. 전에는 이전·다음 보기,
   * 맞춰 보기, 표준 뷰로 옮기는 사이에 시트를 열면 중간 카메라를 맞춰, 반쯤 돌다 만 보기로 남았다
   */
  private refitView(v: Viewer3d, fit: () => unknown): void {
    v.orbitBy(0, 0);
    fit();
    this.history.amend(v.getCamera(), performance.now());
  }

  // ───────────────────────── 패널 크기 ─────────────────────────

  private get narrow(): boolean {
    return !!this.narrowQuery?.matches;
  }

  /**
   * 542차: 보기 도구 막대가 한 줄에 다 들 때까지 단추 글을 한 단계씩 숨긴다(fit1~fit3), 그래도 넘치면 줄을 바꾼다(fit4 — 규칙은 styles.css).
   * 전에는 창 폭(1680·1460·1180)으로만 정해, 단추가 늘어난 뒤 1000~1900px 창에서 다섯 언어 모두 막대 끝 단추(보기 설정·패널)가 화면 밖에 있었다(Chrome으로 잼 — 한국어 1440px에서 160px).
   * 글 폭은 언어·최소 글꼴에 따라 달라 규칙으로 못 박지 않고 잰다 — 창 폭·언어가 바뀔 때만
   */
  private fitToolbar(): void {
    const bar = this.els.toolbar;
    const steps = ['fit1', 'fit2', 'fit3', 'fit4'];
    bar.classList.remove(...steps);
    for (const s of steps) if (bar.scrollWidth > bar.clientWidth) bar.classList.add(s);
  }

  /** 기억한 패널 폭·시트 높이를 CSS 변수로 */
  private applyLayout(): void {
    const st = this.root.style;
    const w = this.layout.panelWidth;
    if (w !== undefined) st.setProperty('--panel-w', `${clampPanelWidth(w, window.innerWidth)}px`);
    else st.removeProperty('--panel-w');
    const f = this.layout.sheet;
    const wsH = this.els?.workspace.clientHeight || window.innerHeight;
    if (f !== undefined) st.setProperty('--sheet-h', `${(clampSheetFraction(f, wsH) * 100).toFixed(2)}%`);
    else st.removeProperty('--sheet-h');
    // 가르개 값(접근성 — 초점 받는 separator는 값이 있어야 한다): 넓은 화면은 패널 폭(px, 세로 가르개), 좁은 화면은 시트 높이(%, 가로)
    const r = this.els?.resizer;
    if (!r) return;
    // 544차: 시트·패널 크기가 바뀌면 걷기 조이스틱도 새 자리에
    this.stick?.place(this.els.camBar, this.els.sceneTabs);
    const vw = window.innerWidth;
    const [now, min, max, unit] = this.narrow
      ? [clampSheetFraction(f ?? SHEET_DEFAULT, wsH) * 100, clampSheetFraction(0, wsH) * 100, clampSheetFraction(1, wsH) * 100, '%']
      : [clampPanelWidth(w ?? PANEL_WIDTH_DEFAULT, vw), PANEL_WIDTH_MIN, clampPanelWidth(1e9, vw), 'px'];
    r.setAttribute('aria-orientation', this.narrow ? 'horizontal' : 'vertical');
    r.setAttribute('aria-valuenow', String(Math.round(now)));
    r.setAttribute('aria-valuemin', String(Math.round(min)));
    r.setAttribute('aria-valuemax', String(Math.round(max)));
    r.setAttribute('aria-valuetext', `${Math.round(now)}${unit}`);
  }

  /**
   * 268차: 지금 바꾸는 크기 하나(좁은 화면은 시트 높이, 넓은 화면은 패널 폭)만 저장소의 지금 값에 합쳐 쓴다.
   * 전에는 이 창의 묶음을 통째로 써, 다른 탭이 그 사이 바꾼 다른 크기를 이 창이 연 때의 옛 값으로 지웠다.
   * 292차: 못 쓴 크기(저장 공간 부족 등)는 쥐었다가 다음 쓰기에 함께 — 전에는 그 뒤 다른 화면 꼴의 크기를 쓰면 못 쓴 크기가 빠졌다.
   * 296차: narrow = 쓸 꼴(가르개 끌기는 시작한 꼴 — 끄는 사이 화면 꼴이 바뀌어도 끈 크기를 쓴다)
   */
  private saveLayout(narrow = this.narrow): void {
    const l = { ...this.layoutDue, ...(narrow ? { sheet: this.layout.sheet } : { panelWidth: this.layout.panelWidth }) };
    this.layoutDue = storeLayout(l) ? {} : l;
  }

  /** 292차: 저장소에 못 쓴 크기 칸(다음 saveLayout이 함께 쓴다) */
  private layoutDue: StoredLayout = {};
  /** 295차: 가르개 화살표 되풀이로 미룬 크기를 곧바로 쓰기, 383차: 포인터 끌기도 끝냄(bindResizer가 둔다 — 탭이 숨을 때 조이스틱의 숨김 듣기가 부른다) */
  private layoutHeld?: () => void;

  /** 가르개를 눌러(끌지 않고)·Enter로: 다음 크기 단계(가장 크면 가장 작은 단계로). Home·End는 가장 작게·크게 */
  private stepPanelSize(to?: 'min' | 'max'): void {
    const h0 = this.els.viewHost.clientHeight;
    const wsH = this.els.workspace.clientHeight || window.innerHeight;
    const vw = window.innerWidth;
    if (this.narrow) {
      const steps = [...new Set(SHEET_STEPS.map((s) => clampSheetFraction(s, wsH)))];
      const cur = clampSheetFraction(this.layout.sheet ?? SHEET_DEFAULT, wsH);
      this.layout.sheet = to ? clampSheetFraction(to === 'min' ? 0 : 1, wsH) : nextSize(cur, steps, 0.01);
    } else {
      const steps = [...new Set(PANEL_WIDTH_STEPS.map((s) => clampPanelWidth(s, vw)))];
      const cur = clampPanelWidth(this.layout.panelWidth ?? PANEL_WIDTH_DEFAULT, vw);
      this.layout.panelWidth = to ? clampPanelWidth(to === 'min' ? 0 : 1e9, vw) : nextSize(cur, steps, 1);
    }
    this.applyLayout();
    this.saveLayout();
    this.afterPanelSize(h0);
  }

  private bindResizer(): void {
    const el = this.els.resizer;
    // 296차: n = 끌기를 시작한 꼴(좁은 화면 — 시트 높이, 넓은 화면 — 패널 폭)
    let drag: { id: number; x: number; y: number; n: boolean } | null = null;
    const moveTo = (clientX: number, clientY: number): void => {
      const ws = this.els.workspace.getBoundingClientRect();
      if (this.narrow) {
        const h0 = this.els.viewHost.clientHeight;
        this.layout.sheet = clampSheetFraction((ws.bottom - clientY) / ws.height, ws.height);
        this.applyLayout();
        if (this.viewer && this.doc && this.userMoved) this.keepView(this.viewer, h0, this.els.viewHost.clientHeight);
      } else {
        this.layout.panelWidth = clampPanelWidth(ws.right - clientX, window.innerWidth);
        this.applyLayout();
        this.afterPanelSize(0);
      }
    };
    // 4px 넘게 움직여야 끌기(그보다 적으면 누르기 — 크기 단계)
    let moved = false;
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, n: this.narrow };
      moved = false;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* 붙잡지 못해도 끌기는 된다 */
      }
      el.classList.add('dragging');
    });
    el.addEventListener('pointermove', (e) => {
      // 300차: 마우스 주 버튼을 뗐는데 떼기가 오지 않았으면(Mac Ctrl+누르기 — 브라우저 메뉴가 떼기를 가져감) 같은 끝내기로. 전에는 메뉴를 닫은 뒤
      // 버튼 없이 지나가도 패널 크기가 손을 따라오고 끄는 꼴(dragging)이 다음 누름까지 남았다(끌기가 없으면 end는 아무 일 없음)
      if (e.pointerType === 'mouse' && !(e.buttons & 1)) return end(e);
      if (!drag || e.pointerId !== drag.id || (!moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4)) return;
      // 296차: 끄는 사이 넓은 ↔ 좁은 화면이 바뀌면(창 크기·돌림·확대) 끌기를 끝낸다 — 전에는 다음 움직임이 다른 방향 크기(폭을 끌다 시트 높이)를 손 자리로 정해 튀었다
      if (drag.n !== this.narrow) return end(e);
      moved = true;
      moveTo(e.clientX, e.clientY);
    });
    // 끌지 않고 한 번 누르기: 다음 크기 단계(두 번 누르기의 둘째는 처음 크기 — dblclick)
    el.addEventListener('click', (e) => {
      if (!moved && e.detail < 2) this.stepPanelSize();
    });
    const end = (e: Pick<PointerEvent, 'pointerId'>): void => {
      if (!drag || e.pointerId !== drag.id) return;
      // 296차: 끈 크기는 시작한 꼴의 칸으로(전에는 뗄 때 꼴의 칸을 써 — 꼴이 바뀐 뒤 떼면 끈 크기가 저장되지 않았다)
      const n = drag.n;
      drag = null;
      el.classList.remove('dragging');
      this.saveLayout(n);
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('dblclick', () => {
      const h0 = this.els.viewHost.clientHeight;
      if (this.narrow) delete this.layout.sheet;
      else delete this.layout.panelWidth;
      this.applyLayout();
      this.saveLayout();
      this.afterPanelSize(h0);
    });
    // 294차(키를 누르고 있을 때): 화살표 크기 저장 — 한 번 누름은 곧바로, 누른 채 되풀이는 크기만 옮기고 저장소에는 되풀이가 멈춘 뒤(HELD_CALM_MS) 한 번.
    // 전에는 되풀이마다 저장소의 크기 묶음을 읽고 다시 써 1초에 약 30번이었다(떼지 못한 채 창이 초점을 잃어도 시계는 돈다)
    let held = 0;
    const keySave = (repeat: boolean): void => {
      clearTimeout(held);
      held = repeat ? window.setTimeout(() => keySave(false), HELD_CALM_MS) : 0;
      if (!repeat) this.saveLayout();
    };
    // 295차: 미룬 크기는 탭이 숨을 때(닫기·떠나기) 곧바로 — 전에는 멈춘 뒤 0.3초 안에 탭을 닫으면 첫 누름 크기로 남았다. 미룬 것이 없으면 쓰지 않는다
    // 383차(DWG 485차 꼴): 포인터로 끄는 중 숨으면 취소처럼 끝낸다(끈 크기를 쓰고 끄는 꼴을 거둠). 숨을 때 떼기·취소가 오지 않으면 끈 크기를 쓰지 않아
    // 숨은 채 탭을 닫으면 잃었고 손잡이 강조(dragging)가 남았으며, 펜은 300차 「단추를 뗀 마우스면 끝냄」 밖이라 같은 펜으로 돌아와 떠서 지나기만 해도 패널이 따라왔다
    this.layoutHeld = (): void => {
      if (held) keySave(false);
      if (drag) end({ pointerId: drag.id });
    };
    el.addEventListener('keydown', (e) => {
      // 351차(예약 단축키 감사): Alt·⌘·Ctrl과 함께인 키는 브라우저 몫 — Alt+←/→·⌘+←/→(뒤로·앞으로)·Alt+Home(첫 페이지)을 막았다(도움말은 수정 키 없는 화살표·Home·End)
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const ws = this.els.workspace.getBoundingClientRect();
      const step = e.shiftKey ? 64 : 16;
      // 263차: 한 걸음은 보이는 크기(지금 창 안으로 자른 값)에서 — 전에는 창보다 큰 기억 값에서 세어 몇 번 눌러도 그대로였다
      if (this.narrow && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
        const cur = clampSheetFraction(this.layout.sheet ?? SHEET_DEFAULT, ws.height) * ws.height;
        moveTo(0, ws.bottom - (cur + (e.key === 'ArrowUp' ? step : -step)));
        keySave(e.repeat);
      } else if (!this.narrow && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        const cur = clampPanelWidth(this.layout.panelWidth ?? PANEL_WIDTH_DEFAULT, window.innerWidth);
        moveTo(ws.right - (cur + (e.key === 'ArrowLeft' ? step : -step)), 0);
        keySave(e.repeat);
      } else if (e.key === 'Enter' || e.key === ' ' || e.key === 'Home' || e.key === 'End') {
        // 누르기와 같은 크기 단계(Enter·Space), 가장 작게(Home)·크게(End). 294차: 누른 채 되풀이는 막기만(Home·End 되풀이가 같은 크기를 되풀이마다 저장소에 썼다 —
        // Enter·Space 되풀이는 창 키가 먼저 버린다)
        e.preventDefault();
        if (!e.repeat) this.stepPanelSize(e.key === 'Home' ? 'min' : e.key === 'End' ? 'max' : undefined);
      }
    });
  }

  /** 그림 저장 창(크기·투명 배경·글 넣기, 저장·공유·인쇄). 이미 열려 있으면 닫는다 */
  savePng(): void {
    if (!this.viewer || !this.doc) return;
    const x = this.exportDialog;
    if (x?.isOpen) x.close();
    else if (x) {
      this.closeMenu();
      this.meshDialog?.close();
      x.open();
    } else if (!this.exportLoading && this.stageEl) {
      // 처음: 그림 저장 조각을 받아 창을 만든다(오프라인 앱은 서비스 워커가 미리 담아 둔다)
      const notify = (e: unknown): boolean => this.showNotice('error', '그림을 저장하지 못했습니다', errorParts(e));
      const stage = this.stageEl;
      this.exportLoading = true;
      void import('./exporter')
        .then(
          (m) => {
            // 229차: 받았다(메뉴·다시 시도) — 떠 있는 그림 저장 받기 실패 알림을 닫는다
            this.loadDone('그림 저장');
            this.exportDialog ??= new m.ExportDialog({ docName: () => this.doc?.name ?? 'model', context: () => this.exportContext(), notify, track: () => trackExport('png') }, stage);
            if (this.viewer && this.doc) this.savePng();
          },
          // 228차: 받지 못하면 「그림 저장을(를) 불러오지 못했습니다.」와 다시 시도(전에는 브라우저의 영어 글이 알림 글에 들었다)
          (e: unknown) => this.loadFailed('그림 저장', () => this.savePng(), e),
        )
        .finally(() => (this.exportLoading = false));
    }
  }

  /** 559차: 3D 파일 저장 창(STL·OBJ·GLB — 화면에 보이는 것만·고른 것만). 그림 저장 창과 한 자리라 하나만 띄운다 */
  saveMesh(): void {
    const x = this.meshDialog;
    if (!this.doc || !this.stageEl) return;
    if (x?.isOpen) x.close();
    else if (x) {
      this.closeMenu();
      this.exportDialog?.close();
      x.open();
    } else {
      const stage = this.stageEl;
      void import('./exportmesh').then(
        (m) => {
          this.loadDone('3D 파일 저장');
          // 받는 사이 또 눌렀으면 창은 하나, 이미 열려 있다
          if (this.meshDialog) return;
          this.meshDialog = new m.MeshDialog(
            { doc: () => this.doc, cuts: () => (this.viewer && this.doc && fileSections?.meshCuts(this.viewer, this.doc)) || [], view: () => this.viewer?.getCamera(), home: () => this.viewer?.canvas, notify: (e) => this.showNotice('error', '3D 파일을 저장하지 못했습니다', e), track: (f) => f !== 'glb' && trackExport(f) },
            stage,
          );
          this.saveMesh();
        },
        (e: unknown) => this.loadFailed('3D 파일 저장', () => this.saveMesh(), e),
      );
    }
  }

  /** 561차: 고른 SKP(앞 판)와 지금 문서를 견준다(compareview.ts — 파일을 고른 뒤 받는다) */
  compare(file: File): void {
    const d = this.doc;
    void import('./compareview').then(
      (m) => {
        this.loadDone('앞 판과 견주기');
        // 받는 사이 다른 문서를 열었으면 그만둔다
        if (!d || this.doc !== d) return;
        d.compare?.stop();
        d.compare = new m.CompareView(
          {
            viewer: () => this.viewer,
            doc: () => this.doc,
            select: (sel) => this.applySelection(sel, false),
            refresh: () => this.refreshItemVisibility(),
            show: (open) => {
              if (this.doc !== d) return;
              if (open) d.panelTab = 'cmp';
              this.panel.show(d);
              if (open) this.setPanelOpen(true);
            },
            fly: (c) => (this.viewTouched(true), this.animateCamera(c)),
            camera: (box) => this.viewer && sceneCamera!.cameraForBox(this.viewer.getCamera(), box, this.viewAspect(this.viewer)),
            scene: (name) => {
              const v = this.viewer;
              const p = d.pages.find((x) => x.name === name);
              return (v && p?.camera && sceneCamera!.pagePlan(p, { sectionPlanes: d.sectionPlanesRaw, cuts: d.cuts, viewerFovY: this.sceneBaseFov(v), viewAspect: this.viewAspect(v) }).camera) || null;
            },
            mode: (r) => (r && this.setRenderMode(r), this.renderMode),
            notify: (kind, title, text) => this.showNotice(kind, title, text, kind === 'info'),
            other: (f) => this.compare(f),
          },
          d,
          file,
        );
        d.plates?.hold();
        void d.compare.start();
      },
      (e: unknown) => this.loadFailed('앞 판과 견주기', () => this.compare(file), e),
    );
  }

  /** 563차: 판 부품 목록(platesview.ts — 누를 때 받는다). 이미 열었으면 그 탭으로 */
  plates(): void {
    const d = this.doc;
    if (!d) return;
    const show = (open?: boolean): void => {
      if (this.doc !== d) return;
      if (open) d.panelTab = 'plates';
      this.panel.show(d);
      if (open) this.setPanelOpen(true);
    };
    if (d.plates) return show(true);
    void import('./platesview').then(
      (m) => {
        this.loadDone('판 부품 목록');
        if (this.doc !== d || d.plates) return;
        d.plates = new m.PlatesView({ viewer: () => this.viewer, overlay: () => this.overlay, doc: () => this.doc, select: (sel) => this.applySelection(sel, false), show, notify: (kind, title, text) => this.showNotice(kind, title, text, kind === 'info'), track: trackExport, refresh: () => this.refreshItemVisibility(), fly: (c) => (this.viewTouched(true), this.animateCamera(c)), camera: (box) => this.viewer && sceneCamera!.cameraForBox(this.viewer.getCamera(), box, this.viewAspect(this.viewer)), theme: () => this.applyTheme(), measuring: () => this.measuring, stage: () => this.els.viewHost, modal: (back) => (this.shopBack = back), reveal: () => { if (this.phoneQuery?.matches) this.setPanelOpen(false); }, print: () => this.docPrint, cuts: () => (this.viewer && fileSections?.meshCuts(this.viewer, d)) || [], loaded: (name) => this.loadDone(name), failed: (name, again, e) => this.loadFailed(name, again, e) }, d);
        void d.plates.start();
      },
      (e: unknown) => this.loadFailed('판 부품 목록', () => this.plates(), e),
    );
  }

  /** 600차: 장면들을 도면 한 벌로(sheetsview.ts — 누를 때 받는다). 이미 열었으면 그 탭으로 */
  sheets(): void {
    const d = this.doc;
    if (!d || !this.viewer) return;
    const show = (): void => {
      d.panelTab = 'sheets';
      this.panel.show(d);
      this.setPanelOpen(true);
    };
    if (d.sheets) return show();
    void import('./sheetsview').then(
      (m) => {
        this.loadDone('도면 한 벌');
        if (this.doc !== d || d.sheets) return;
        d.sheets = new m.SheetsView(
          {
            viewer: () => this.viewer,
            cuts: () => (this.viewer && fileSections?.meshCuts(this.viewer, d)) || [],
            restore: () => {
              if (this.doc !== d) return;
              this.viewer?.setRenderMode(this.renderMode);
              this.applyTagVisibility(false);
              this.refreshItemVisibility();
              this.lineContrast.reset();
              this.applyTheme();
              this.applyLighting();
              this.setColorByTag(this.colorByTag);
              this.applySelection(d.selection, false);
            },
            track: (kind) => trackExport(kind === 'print' ? 'png' : kind),
          },
          d,
        );
        show();
      },
      (e: unknown) => this.loadFailed('도면 한 벌', () => this.sheets(), e),
    );
  }

  /** 그림 내보내기 맥락: 뷰어·덧그림·라벨과 3D 테마 밝기(투명 배경 두 장은 배경만 바꾼다) */
  private exportContext(): ExportContext | null {
    const v = this.viewer;
    if (!v || !this.doc) return null;
    const bg = this.backdrop;
    return {
      viewer: v,
      overlay: this.overlay,
      labels: this.labels,
      base: bg ? (isLightBackground(bg) ? 'light' : 'dark') : this.theme,
      restoreTheme: () => this.applyTheme(),
      doc: this.doc,
      settle: () => (this.labels?.settle(), this.marks?.settle()),
    };
  }

  private toggleViewMenu(btn: HTMLButtonElement): void {
    if (this.menu) {
      this.menuBack();
      return;
    }
    if (!this.viewer || !this.doc) return;
    // 318차: 항목(표준 뷰·확대·축소)은 장면 카메라 조각이 만든다(첫 화면 JS 여유 — 뷰어가 있으면 그 조각은 늘 있다)
    this.openMenu(btn, '표준 뷰', sceneCamera!.viewMenu(this));
  }

  /** 좁은 화면의 단면 메뉴: 끔 · X · Y · Z · 뒤집기(넓은 화면은 도구 막대 단추) */
  private toggleSectionMenu(): void {
    const btn = this.els.secMenuBtn;
    if (this.menu) {
      const same = this.menuBtn === btn;
      this.menuBack();
      if (same) return;
    }
    if (!this.viewer || !this.doc) return;
    // 323차: 항목은 장면 카메라 조각이 만든다(318차 표준 뷰 메뉴 꼴 — 첫 화면 조각에 건너뛰기 링크 자리, 뷰어가 있으면 그 조각은 늘 있다)
    this.openMenu(btn, '단면 보기', sceneCamera!.sectionMenu(this));
  }

  /** 좁은 화면의 보기 설정 메뉴: 넓은 화면 도구 막대에만 있는 단추(이전·다음 보기, 투영, 그리기 방식, 격자·뷰 큐브·좌표축, PNG) */
  private toggleMoreMenu(): void {
    const btn = this.els.moreBtn;
    if (this.menu) {
      const same = this.menuBtn === btn;
      this.menuBack();
      if (same) return;
    }
    if (!this.viewer || !this.doc) return;
    // 332차: 항목은 장면 카메라 조각이 만든다(318차 표준 뷰·323차 단면 메뉴 꼴 — 첫 화면 JS 덜기, 뷰어가 있으면 그 조각은 늘 있다).
    // 휴대폰은 넓은 화면 도구 막대에만 있는 단추(이전·다음 보기, 투영, 그리기 방식, 격자·뷰 큐브·좌표축·배경, 그림 저장)도
    this.openMenu(btn, '보기 설정', sceneCamera!.moreMenu(this, !!this.phoneQuery?.matches, !!this.coarseQuery?.matches, RENDER_MODES));
  }

  /** 테마 메뉴: 시스템 설정 따르기 · 밝게 · 어둡게 */
  private toggleThemeMenu(): void {
    const btn = this.els.themeBtn;
    if (this.menu) {
      const same = this.menuBtn === btn;
      this.menuBack();
      if (same) return;
    }
    const cur = themeChoiceOf(this.themeStored);
    this.openMenu(
      btn,
      '앱 설정',
      [...THEME_CHOICES.map((c) => ({
        label: c.choice === 'system' ? `${c.label}(지금 ${systemPrefersDark() ? '어두움' : '밝음'})` : c.label,
        icon: c.icon,
        checked: c.choice === cur,
        run: () => this.setThemeChoice(c.choice),
      })), { label: '키보드 바로 가기', icon: 'keyboard', kbd: '?', sep: true, run: () => this.openShortcuts() },
      // 178차: 한 글자 단축키를 끄는 길(WCAG 2.1.4 — 음성 입력이 친 글자가 명령으로 가지 않게). 끄면 3D 보기 밖 초점의 글자 키는 브라우저 몫
      { label: '3D 보기 밖에서도 한 글자 단축키(F·1~7·T·? 등)', checked: this.charKeysAnywhere, toggle: true, run: () => this.setCharKeysAnywhere(!this.charKeysAnywhere) },
      // 다른 웹페이지에 넣은 화면(iframe)에서는 방문 통계를 켜지 않으므로 그 설정도 두지 않는다
      ...(isFramed() ? [] : [{ label: '방문 통계 설정', icon: 'lock', run: showAnalyticsSettings }]),
      // 312차: 홈 화면 앱(독립 창 — 주소창·새로 고침 단추가 없다)은 앱 안에서 다시 읽는 길(그래픽 장치를 되찾지 못한 채 멈춘 화면 등). 보통 탭은 브라우저 단추
      ...(media('(display-mode: standalone)')?.matches || (navigator as { standalone?: boolean }).standalone ? [{ label: '새로 고침', sep: true, run: () => location.reload() }] : [])],
    );
  }

  /** 178차: 한 글자 단축키를 3D 보기 밖 초점에서도 받을지(기억한다) */
  setCharKeysAnywhere(on: boolean): void {
    this.charKeysAnywhere = on;
    storeCharKeysAnywhere(safeStorage(), on);
  }

  /** 키보드 바로 가기 안내(닫으면 연 곳에 초점) */
  private shortcutsClose: (() => void) | null = null;

  /** 바로 가기 안내 조각을 받는 중(두 번 열지 않게) */
  private shortcutsLoading = false;

  /** 유입 ④-1: 열린 파일 주소 창(다른 사이트 확인 창·「주소로 열기」 창 — openurl.ts 모달)의 「취소」 */
  private urlDialog: (() => void) | null = null;
  /** 601차: 작업장 화면이 열려 있으면 그 Esc가 할 일 */
  private shopBack: (() => void) | null = null;

  openShortcuts(): void {
    if (this.shortcutsClose || this.shortcutsLoading) return;
    const b = this.menuBtn;
    this.closeMenu();
    focusIfLost(b);
    this.pickList?.dismiss();
    // 162차: 겹친 것 목록도 앞에서 닫고 3D 보기로(안내가 초점을 가져가면 목록이 닫혀 안내를 닫을 때 돌아갈 항목이 떼어진다).
    // 안내 글은 열 때 받는다(44차 — 첫 화면 JS에서 빼서 키보드 이동 코드 자리를 만든다. 오프라인 앱은 서비스 워커가 미리 담아 둔다)
    this.shortcutsLoading = true;
    void import('./shortcuts')
      .then(
        (m) => {
          // 229차: 받았다(메뉴·?·다시 시도) — 떠 있는 바로 가기 받기 실패 알림을 닫는다
          this.loadDone('키보드 바로 가기');
          if (!this.shortcutsClose) this.shortcutsClose = m.openShortcutsDialog(document.body, () => (this.shortcutsClose = null));
        },
        // 228차: 받지 못하면 알림과 다시 시도(전에는 콘솔에만 남아 창이 말없이 열리지 않았다)
        (e: unknown) => this.loadFailed('키보드 바로 가기', () => this.openShortcuts(), e),
      )
      .finally(() => (this.shortcutsLoading = false));
  }

  /** 전체 화면(Fullscreen API — 앱 전체를, 지원하지 않는 브라우저는 메뉴에 없다) */
  get fullscreenOn(): boolean {
    return !!document.fullscreenElement;
  }

  toggleFullscreen(): void {
    if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => {});
    else void document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
  }

  private menuBtn: HTMLButtonElement | null = null;

  private openMenu(btn: HTMLButtonElement, label: string, items: MenuItem[]): void {
    // 메뉴 너비로 자리를 정하므로 글은 지금 화면 언어로 옮겨 넣고 번역층에서 뺀다(31차 — 번역층이 나중에 바꾸면 한국어 너비로 놓여
    // 휴대폰에서 다른 언어 메뉴가 화면 오른쪽 끝에 붙어 좁아지고 긴 항목이 두 줄로 접혔다). 메뉴는 열 때마다 새로 만든다
    const menu = h('div', { class: 'menu', role: 'menu', 'aria-label': uiText(label), 'data-i18n-skip': '' });
    for (const it of items) {
      if (it.sep && menu.firstChild) menu.append(h('div', { class: 'menu-sep', role: 'separator' }));
      const role = it.checked === undefined ? 'menuitem' : it.toggle ? 'menuitemcheckbox' : 'menuitemradio';
      // 항목은 Tab 차례에서 빼고 화살표로 오간다(APG Menu Button)
      const item = h(
        'button',
        { class: `menu-item${it.checked ? ' checked' : ''}`, role, tabindex: '-1', disabled: !!it.disabled, 'aria-checked': it.checked === undefined ? null : it.checked ? 'true' : 'false' },
        it.checked !== undefined ? h('span', { class: 'menu-check', html: it.checked ? icon('check', 15) : '' }) : null,
        it.icon ? h('span', { class: 'menu-ico', html: icon(it.icon, 16) }) : null,
        h('span', { class: 'menu-label' }, uiText(it.label)),
        // 279차: 단축키 글은 브라우저 쪽 번역도 옮기지 않게(바로 가기 안내 kbd와 같게)
        it.kbd ? h('kbd', { translate: 'no' }, it.kbd) : null,
      );
      item.addEventListener('click', () => {
        // 고른 뒤 초점은 메뉴 단추로(지운 항목과 함께 body로 사라지지 않게 — 여는 창·띠는 그 단추를 연 곳으로 기억한다)
        const b = this.menuBtn;
        this.closeMenu();
        focusIfLost(b);
        it.run();
      });
      menu.append(item);
    }
    menu.addEventListener('keydown', (e) => {
      // Tab·Shift+Tab: 메뉴를 닫고 Tab은 버튼 다음 칸, Shift+Tab은 메뉴 버튼으로(163차 — 전에는 버튼 앞 칸으로 건너뜀)
      if (!menuTab(e, this.menuBtn, () => this.closeMenu())) listKeys(e, [...menu.querySelectorAll<HTMLElement>('.menu-item')], 'ArrowUp', 'ArrowDown', true, 0);
    });
    document.body.append(menu);
    this.menu = menu;
    this.menuBtn = btn;
    this.placeMenu();
    btn.setAttribute('aria-expanded', 'true');
    ((menu.querySelector('.menu-item.checked') ?? menu.querySelector('.menu-item:not(:disabled)')) as HTMLElement | null)?.focus();
    // 바깥을 누르거나 초점이 메뉴·버튼 밖으로 나가면 닫는다(162차 — Tab 밖의 길로 열린 채 남으면 그 칸의 Esc를 아래 onKey가 메뉴 닫기로 먼저 가져갔다).
    // 290차: 뒤로 버튼·뒤로 몸짓은 Esc와 같게(닫고 메뉴 버튼으로 초점 — onKey). 357차: 같은 menuBack(숨은 버튼이면 3D 보기·스크롤 없이)
    this.menuOff = closeOutside([menu, btn], () => this.closeMenu(), () => this.menuBack());
  }

  private menuOff: (() => void) | null = null;

  /**
   * 357차(초점 복귀 감사 — NC 343 꼴): 메뉴를 닫고 사라진 초점(떼어진 항목)은 연 버튼으로, 그 버튼이 숨었으면 3D 보기로(296차 폭 바뀜 꼴 — 스크롤 없이).
   * 연 버튼 다시 누르기·Esc·뒤로 몸짓이 이 한 길이다 — 누름에 버튼 초점을 주지 않는 사파리·맥 파이어폭스에서 다시 눌러 닫으면 초점이 숨은 항목과 함께 문서로 빠졌다.
   * 이미 다른 곳에 간 초점은 그대로(바깥 누르기·초점 나감은 closeMenu만 — 초점을 옮기지 않는다)
   */
  private menuBack(): void {
    const b = this.menuBtn;
    this.closeMenu();
    for (const t of [b, this.viewer?.canvas]) focusIfLost(t);
  }

  /** 열린 메뉴 자리: 버튼 아래, 창 안(낮은 화면 — 휴대폰 가로 등 — 에서는 창 안에서 굴린다). 연 때와 높이만 바뀔 때(263차) */
  private placeMenu(): void {
    const menu = this.menu;
    if (!menu || !this.menuBtn) return;
    const r = this.menuBtn.getBoundingClientRect();
    const w = menu.offsetWidth;
    menu.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, r.left))}px`;
    menu.style.top = `${r.bottom + 4}px`;
    menu.style.maxHeight = `${Math.max(120, window.innerHeight - r.bottom - 12)}px`;
  }

  private closeMenu(): void {
    if (!this.menu) return;
    this.menu.remove();
    this.menu = null;
    this.menuOff?.();
    this.menuOff = null;
    this.menuBtn?.setAttribute('aria-expanded', 'false');
    this.menuBtn = null;
  }

  setView(v: ViewName): void {
    this.viewTouched(false);
    this.viewer?.setView(v);
  }

  /**
   * 508차: 사람이 보기(카메라)를 바꾸는 길은 모두 여기를 지난다 — 장면 재생을 멈추고(SketchUp처럼 — 안 멈추면 다음 장면이 곧 덮는다) 「보기를 움직였음」을 적는다.
   * moved가 거짓(전체 보기·표준 뷰·뷰 큐브 고르기)이면 넓힌 시야각도 되돌린다(그 뒤 시트 높이가 바뀌면 다시 전체 보기). 전에는 길마다 따로라 키만 재생을 멈췄다
   */
  viewTouched(moved: boolean): void {
    this.stopSlideshow();
    this.userMoved = moved;
    if (!moved) this.unwidenScene();
  }

  // ───────────────────────── 키 ─────────────────────────

  private onKey(ev: KeyboardEvent): void {
    // 바로 가기 안내(모달)가 열려 있으면 키는 그 상자 것(뒤 3D 보기로 보내지 않는다 — Esc는 상자가 닫는다).
    // 160차: 상자는 뒤 문서를 inert로 만들지 않아(showModal 아님) 초점이 상자 밖(주소 막대에서 Tab으로 들어온 뒤 버튼·3D 보기 캔버스, 상자 제목을 눌러 문서 몸)에 있을 수 있다 —
    // 그 키는 전파를 막아 코어 캔버스 키(F·1~7 보기·가상 커서 Enter 고르기·걷기)와 뒤 위젯 키가 듣지 않게 하고(기본 동작은 그대로), Esc는 상자를 닫는다(APG dialog).
    // 165차부터 상자가 뒤 문서를 inert로 두어(shortcuts.ts) 뒤 버튼·캔버스 초점은 inert를 모르는 브라우저에서만 — 문서 몸 초점은 그대로 이 줄 몫
    if (this.shortcutsClose) {
      if (!inModal(ev.target)) {
        ev.stopPropagation();
        if (ev.key === 'Escape') {
          ev.preventDefault();
          this.shortcutsClose();
        }
      }
      return;
    }
    // 유입 ④-1: 파일 주소 창(openurl.ts 모달)도 같은 규칙 — 상자 안 키는 상자 것, 상자 밖 키는 뒤로 보내지 않고 Esc는 「취소」
    if (this.urlDialog) {
      if (!inModal(ev.target)) {
        ev.stopPropagation();
        if (ev.key === 'Escape') {
          ev.preventDefault();
          this.urlDialog();
        }
      }
      return;
    }
    // 601차: 작업장 화면(shopview.ts 모달)도 같은 규칙 — Esc는 부품에서 목록으로, 아니면 닫기
    if (this.shopBack) {
      if (!inModal(ev.target)) {
        ev.stopPropagation();
        if (ev.key === 'Escape') {
          ev.preventDefault();
          this.shopBack();
        }
      }
      return;
    }
    // 265차: 라틴 밖 자판(한글·かな·키릴)의 글자 키는 물리 키(code)의 라틴 글자로 읽는다(T·F·Ctrl/⌘+O — 코어 규칙에도 그 글자로 넘긴다. 라틴 자판은 적힌 글자 그대로)
    ev = latinKeyEvent(ev);
    // 272차: 누른 채 되풀이는 재생을 멈추지 않는다(Enter로 ▶를 누른 채면 첫 되풀이가 곧 멈췄다 — 새 누름은 그대로 멈춤)
    // 490차: AltGr(AltGraph)도 수정 키(UI Events key 값 §3.2) — 그것만 눌러도 재생이 멈췄다
    // 540차: 장면 탭 줄이 스스로 쓰는 키(keys.ts sceneRowKey)는 그 누름이 멈춘다 — 여기서 먼저 멈추면 누르는 사이 줄을 새로 지어, ■의 Enter가 새 ▶를 눌러 곧 다시 재생했다
    if (this.sliding && !ev.repeat && !sceneRowKey(ev) && !['Shift', 'Control', 'Alt', 'AltGraph', 'Meta'].includes(ev.key)) this.stopSlideshow();
    if (this.menu && ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      this.menuBack();
      return;
    }
    // 겹친 것 목록(57차)이 열려 있으면 Esc는 목록만 닫고 3D 보기로 돌아간다(고른 것을 지우지 않는다 — 목록에 초점이 가면 코어 가상 커서는 이미 꺼졌다)
    if (this.pickList?.escape(ev)) return;
    // 157차: 그 밖의 메뉴(공용 언어 고르기 메뉴 — role=menu) 안의 Esc·이동 키는 그 메뉴 것(걷기·방향 잠금·측정 지우기로 가져가 메뉴가 움직이지도 닫히지도 않았다).
    // 158차: 대화 상자(그림 저장 창 — role=dialog) 안의 Esc도 그 창 것(잰 결과를 지우거나 걷기를 끝내고 창은 열린 채였다).
    // 164차: 메뉴 안의 글자·숫자 키(조합 키 없이)도 메뉴 것(F·1~7·T·걷기·?·측정값 칸 숫자로 가져가 메뉴가 열린 채 뒤 3D 보기·도구가 바뀌었다)
    if (menuKey(ev.target, ev.key, ev.ctrlKey || ev.metaKey || ev.altKey)) return;
    // 178차: 앱 설정 「3D 보기 밖에서도 한 글자 단축키」를 껐으면 3D 보기 밖 초점의 글자·숫자·기호 키(수정 키 없이)는 받지 않는다(WCAG 2.1.4 — 브라우저 몫, 기본 동작도 그대로)
    if (!this.charKeysAnywhere && charKeyOutside(ev, this.els.viewHost)) return;
    // 272차: 누른 채 되풀이는 켜고 끄기·한 번만 할 일의 키(keys.ts onceKey)면 버린다 — 기본 동작(버튼 누름)과 뒤 칸·3D 보기 키 처리까지 막는다. 글 칸 안은 글 넣기 그대로.
    // 294차: 글 칸 안의 Enter 되풀이도(조합 중 빼고) — 한 줄 칸의 Enter는 글을 넣지 않고 브라우저 암묵 제출이라, 못 넣는 측정값 칸에서 누르고 있으면 되풀이마다 다시 넣어
    // 못 넣은 까닭 알림이 1초에 약 30번 거듭 읽혔다
    if (ev.repeat && onceKey(ev) && (!isEditableTarget(ev.target) || (ev.key === 'Enter' && !composing(ev)))) {
      ev.preventDefault();
      ev.stopPropagation();
      return;
    }
    // 273차: 여는 중 Esc는 맨 먼저 그만 열기(keys.ts Esc 차례 — 취소가 맨 앞). 전에는 측정 도구·키 고르기·고른 안내가 먼저 받아
    // 앞 문서의 측정 점·결과·고른 안내를 지우고 두세 번째 Esc에야 그만 열었다(글 칸 안 Esc는 그 칸 것)
    if (this.busy && ev.key === 'Escape' && !isEditableTarget(ev.target) && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      ev.preventDefault();
      ev.stopPropagation();
      this.cancelOpen();
      return;
    }
    const v = this.viewer;
    const tool = this.measureTool;
    // 안내 되돌리기·다시 하기(Ctrl·⌘+Z, Ctrl+Y·Ctrl·⌘+Shift+Z — 도구를 끈 동안에도, 입력 칸은 브라우저 몫)
    if (tool?.undoKey(ev)) {
      ev.stopPropagation();
      return;
    }
    // 줄자 시작점·각도기 기준 방향을 찍은 뒤 숫자를 치면 측정값 칸으로(SketchUp처럼 — 그동안 1~7 보기 키는 칸이 받는다. 132차: 띠 안 칸도 그동안 보인다 — tool.vcbInBand)
    const typing = tool?.typing;
    if (typing && !isEditableTarget(ev.target) && vcbStartKey(ev) && this.vcb.shown && !this.busy) {
      ev.preventDefault();
      ev.stopPropagation();
      this.vcb.begin(ev.key);
      return;
    }
    // 줄자·각도기를 켠 동안(입력 칸 밖)의 측정 도구 키(화살표는 SketchUp 방향 잠금 — 패널 목록·메뉴·슬라이더에 초점이 있으면 그쪽 것)와
    // Enter로 켠 가상 커서의 점 찍기(59차 — 켠 동안 화살표는 커서 옮기기): keypick.ts handleKey(코어와 함께 받는다 — 측정 도구가 있으면 있다)
    if (this.keyPick?.handleKey(ev)) {
      ev.stopPropagation();
      return;
    }
    // 줄자·각도기를 켠 동안 지울 것이 없는 Esc: 도구를 끈다
    if (tool?.active && !isEditableTarget(ev.target) && ev.key === 'Escape' && !this.busy) {
      ev.preventDefault();
      ev.stopPropagation();
      this.setMeasureMode(null);
      return;
    }
    // 고르기 도구로 고른 안내(줄자·각도기를 끈 동안): Delete·Backspace로 지우고 Esc로 푼다. Ctrl+A·⌘A는 안내 모두 고르기, Ctrl+T·Shift+⌘A는 모두 풀기
    if (tool?.selectKey(ev)) {
      ev.stopPropagation();
      return;
    }
    const act = keyAction({
      key: ev.key,
      ctrl: ev.ctrlKey,
      meta: ev.metaKey,
      alt: ev.altKey,
      shift: ev.shiftKey,
      editable: isEditableTarget(ev.target),
      hasDoc: !!this.doc && !!v && !this.busy,
      measurePoints: tool?.pointCount ?? 0,
      measureMode: !!tool?.active || !!this.measureFirstUse.wanted,
      busy: this.busy,
      hasPages: !!this.doc?.pages.length,
      walking: this.walking,
      inList: inList(ev.target, ev.key),
      keyCursor: !!v?.keyboardCursor,
    });
    if (!act) return;
    if (act.kind === 'help') {
      ev.preventDefault();
      ev.stopPropagation();
      this.openShortcuts();
      return;
    }
    if (act.kind === 'open') {
      ev.preventDefault();
      ev.stopPropagation();
      this.chooseFile();
      return;
    }
    if (act.kind === 'cancelOpen') {
      ev.preventDefault();
      ev.stopPropagation();
      this.cancelOpen();
      return;
    }
    if (!v) return;
    if (act.kind === 'clearSelection') {
      // 단추의 Esc 기본 동작 등은 그대로 두고 고른 것만 지운다
      this.applySelection(null, false);
      return;
    }
    if (act.kind === 'measureOff') {
      // 측정 점을 지운 뒤 한 번 더 누른 Esc: 측정을 끈다(다른 두 앱과 같게)
      ev.preventDefault();
      ev.stopPropagation();
      this.toggleMeasure(false);
      return;
    }
    if (act.kind === 'grid') {
      ev.preventDefault();
      ev.stopPropagation();
      this.toggleGrid();
      return;
    }
    if (act.kind === 'page') {
      ev.preventDefault();
      ev.stopPropagation();
      this.stepPage(act.delta);
      // 548차: 장면 탭에 있던 초점은 고른 탭을 따라간다(다음 누름·←→가 지금 장면에서 이어지게)
      if (document.activeElement?.matches('.scene-tab')) this.els.sceneTabs.querySelector<HTMLElement>('.scene-tab.on')?.focus({ preventScroll: true });
      return;
    }
    if (act.kind === 'tape') {
      ev.preventDefault();
      ev.stopPropagation();
      this.toggleMeasure();
      return;
    }
    if (act.kind === 'walkOff') {
      ev.preventDefault();
      ev.stopPropagation();
      this.setWalk(false);
      return;
    }
    // F·1~7·Esc(측정 지우기)는 뷰어 규칙대로. 캡처 단계에서 처리했으면 캔버스의 같은 키 처리까지 가지 않게 막는다.
    // 전체 보기·표준 뷰 키는 그 전에 넓힌 시야각을 되돌린다. 가상 커서 키(화살표·Tab·Enter — 56차)는 카메라를 옮기지 않아 보기를 움직인 것으로 둔다
    const viewKey = isViewKey({ key: ev.key, ctrl: ev.ctrlKey, meta: ev.metaKey, alt: ev.altKey });
    if (viewKey) this.unwidenScene();
    if (v.handleKey(ev)) {
      ev.stopPropagation();
      // 508차: 걷기 키는 보기를 움직인 것 — 전에는 지워 걷다가 시트를 열면 전체 보기로 덮었다
      if (viewKey || this.walking) this.userMoved = !viewKey;
    }
  }

  // ───────────────────────── 테마 ─────────────────────────

  /** 테마 고르기(시스템이면 기억을 지우고 시스템 설정을 따른다) */
  setThemeChoice(choice: ThemeChoice): void {
    const r = applyThemeChoice(choice, systemPrefersDark());
    this.themeStored = r.stored;
    this.theme = r.theme;
    storeTheme(r.stored);
    this.applyTheme();
  }

  /** 밝게 ↔ 어둡게(기억한다) */
  toggleTheme(): void {
    this.setThemeChoice(this.theme === 'dark' ? 'light' : 'dark');
  }

  /** 3D 보기에 쓰는 파일 배경(설정이 꺼졌거나 스타일에 없으면 null) */
  private get backdrop(): Rgb | null {
    return this.fileBg && this.doc ? this.styleBg : null;
  }

  /** 파일·장면 스타일의 배경 색으로 볼지(기억한다) */
  setFileBackground(on: boolean): void {
    this.fileBg = on;
    storeFileBackground(safeStorage(), on);
    this.applyTheme();
    this.refreshToolbar();
  }

  private applyTheme(): void {
    document.documentElement.dataset.theme = this.theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', this.theme === 'dark' ? '#1b2027' : '#f4f5f7');
    this.viewer?.setTheme(viewerTheme(this.theme, this.backdrop));
    // 하늘·지면은 파일 배경을 쓸 때만
    this.viewer?.setBackground(this.fileBg && this.doc ? this.styleSky : null);
    // 297차: 덧그림(측정 선·점·안내의 테두리 — 그릴 때 글자 색과 반대 밝기를 SVG 속성에 박는다)도 새 테마로 다시 그린다(그림 틀 하나로 모임).
    // 전에는 치수 끝 표시 조각의 곁길(refreshMarks → invalidate)에만 기대어, 그 조각을 받지 못하면 카메라를 움직일 때까지 옛 테마 테두리가 남았다
    this.overlay?.invalidate();
    this.applyLineContrast();
    if (this.els) {
      const choice = themeChoiceOf(this.themeStored);
      const label = THEME_CHOICES.find((c) => c.choice === choice)!.label;
      const b = this.els.themeBtn;
      b.innerHTML = `${icon(choice === 'system' ? 'system' : this.theme === 'dark' ? 'moon' : 'sun')}<span class="lbl">설정</span>`;
      b.title = `앱 설정 · 테마: ${label}${choice === 'system' ? `(지금 ${this.theme === 'dark' ? '어두움' : '밝음'})` : ''} — 눌러서 바꾸기`;
      b.setAttribute('aria-label', '앱 설정');
    }
  }

  /**
   * 와이어프레임·숨은 선·X-ray에서 선 뒤는 배경(숨은 선은 배경 색으로 채운 면)이다. 모서리·주석 선 색이 그 색과 대비가 3:1보다
   * 모자라면(어두운 테마의 검은 모서리) 테마 선 색으로 그린다. 테마·그리기 방식·파일 배경·문서가 바뀔 때마다 다시 맞춘다
   */
  private applyLineContrast(): void {
    const v = this.viewer;
    const d = this.doc;
    if (!v) return;
    const want = d
      ? lineColorOverrides(
          [...d.scene.lines, ...(d.scene.points ?? [])],
          { mode: this.renderMode, theme: this.theme, backdrop: this.backdrop, sky: this.fileBg ? this.styleSky : null },
          (id) => d.annotationKind.get(id) === 'sectionPlanes',
          this.styleEdge,
          !!d.edgeColoring && this.styleEdgeMode === d.edgeColoring,
        )
      : new Map();
    this.lineContrast.apply(v, want);
    this.labels?.setGround(this.fileBg && this.styleSky ? '' : cssHex(viewBackground(this.theme, this.backdrop)));
    this.lineColorWant = want;
    this.refreshMarks();
    this.applyEdgeLooks();
  }

  // ───────────────────────── 화면 갱신 ─────────────────────────

  private setBusy(name: string | FileText | null, fraction = 0, stage = ''): void {
    const e = this.els;
    // 247차: 덮개가 이미 떠 있었는지(제목 알림 칸 — 아래)
    const was = this.busy;
    // 덮개를 숨기는 한 자리(「취소」 누름·Esc·다 열림·실패 — 194차): 초점이 덮개 안(「취소」)이었으면 알림 ✕와 같은 곳(3D 보기, 문서 전이면 「파일 열기」 — 44차)으로
    // (WCAG 2.4.3, STEP 189차 꼴 — 전에는 숨은 버튼과 함께 문서로 빠졌다). 덮개 밖 초점은 그대로, 보이게 하거나 단계만 바꾸는 부름은 보지 않는다
    const keep = name === null ? keepBarFocus(e.busy, this.viewer && this.doc ? this.viewer.canvas : e.start.querySelector('button')) : null;
    this.busy = name !== null;
    e.busy.hidden = name === null;
    keep?.();
    // 261차: 여는 일이 끝났다(다 열림·실패·「취소」·뒤 열기가 앞 열기를 밀어낸 뒤 받지 못함) — 열기가 멈춘 지금 문서의 다시 손질을 잇는다
    // (새 문서면 setSource가 이미 거둬 아무 일 없음. 전에는 openBlob 끝에서만 이어 「취소」·밀린 뒤 실패에 멈춘 채 남았다)
    if (name === null) this.ctxWatch?.resume();
    // 273차: 받던 주소 파일(openUrl)은 덮개를 숨기거나(「취소」·Esc·다른 열기가 끝남) 다른 열기가 덮개를 띄우면 끊는다 — 받는 동안 이 부름은 그 둘뿐이다(진척은 차례 번호로 거름).
    // 전에는 그만둔 뒤에도 파일을 끝까지 받았다. 다 받은 뒤의 abort는 아무 일 없음
    this.urlAbort?.abort();
    if (name !== null) {
      // 293차: 여는 일이 닫는 메뉴 안 초점은 메뉴 단추로(전에는 메뉴를 연 채 끌어 놓은 파일을 열면 닫힌 메뉴와 함께 문서로 빠졌다 — 263차 폭 바꿈 꼴).
      // 332차(WCAG 2.2.4 — 331차 D1): 덮개가 새로 뜰 때 한 번만 닫는다 — 진척 알림(해석 40 ms·올리기 묶음)마다 닫아 여는 동안 연 메뉴가 곧 닫히고 초점이 메뉴 단추로 갔다
      if (!was) {
        const b = this.menuBtn;
        this.closeMenu();
        focusIfLost(b);
      }
      // 353차(진행 감사 ③): fraction < 0은 길이를 모르는 단계(주소 받기·최근 문서 읽기·공유 꺼내기·예제 만들기 — 진행을 재지 않음) — 정해진 1% 대신 모름 꼴
      // (aria-valuenow 없음·단계 글에 % 없음). 지금 값을 쥔다(큰 모형 올리기가 해석이 닿은 이 자리부터 잇는다 — openBlob ①)
      this.busyAt = fraction;
      // 453차: 다 열기 전(fraction < 1)은 99%까지 — 전에는 0.995 이상을 반올림해 아직 여는 중인데 「100%」(큰 모형 올리기 60묶음 가운데 45~59번째)
      const pct = fraction < 0 ? -1 : Math.min(Math.round(Math.min(1, fraction) * 100), fraction < 1 - 1e-9 ? 99 : 100);
      // 파일 이름은 그대로(52차 — "무늬 · 이.skp 여는 중…"이 "Texture · Opening 이.skp…"로 바뀌었다), 앱이 지은 이름(예제)은 앱 글 조각 그대로
      const head = mix`${typeof name === 'string' ? fileText(name) : name} 여는 중…`;
      // 247차(WCAG 4.1.3): 제목은 알림 칸 — 덮개가 새로 뜰 때·제목이 바뀔 때만 넣고, 떠 있는 덮개의 같은 제목은 마디를 그대로 둔다(진행 알림 — 해석 40 ms·올리기 묶음마다 — 에 거듭 읽히지 않게).
      // 단계·%는 너무 자주 바뀌어 알림 칸 밖(보이는 글과 진행 막대 값 aria-valuenow)
      if (!was || JSON.stringify(head) !== JSON.stringify(this.busyHead)) e.busyTitle.replaceChildren(...mixNodes((this.busyHead = head)));
      // 291차: 새로 뜬 덮개의 제목은 한 박자 뒤 다시 붙인다(덮개와 함께 트리에 든 제목은 읽히지 않았다 — 같은 파일 다시 열기도, sayShown)
      if (!was) sayShown(e.busyTitle);
      // 353차(④): 실제로 바뀐 것만 쓴다 — 전에는 진행 알림(해석 40 ms·큰 모형 올리기 프레임마다)마다 같은 %·같은 글을 다시 넣었다(aria-valuenow·너비·단계 글)
      const bar = e.busyBar.parentElement!;
      const now = pct < 0 ? null : String(pct);
      if (bar.getAttribute('aria-valuenow') !== now) {
        if (now === null) bar.removeAttribute('aria-valuenow');
        else bar.setAttribute('aria-valuenow', now);
      }
      const width = `${Math.max(2, pct)}%`;
      if (e.busyBar.style.width !== width) e.busyBar.style.width = width;
      const text = pct < 0 ? stage : `${stage} · ${pct}%`;
      if (text !== this.busyText) e.busyStage.textContent = this.busyText = text;
      // 491차: 나눠 올리는 단계(앞 문서로 돌아갈 수 없음)의 단추는 「닫기」 — 덮개만 걷는다(cancelOpen; Microsoft 지침 「change the button label … in the middle of the operation」)
      const label = this.uploadSeq && this.uploadSeq === this.openSeq ? '닫기' : '취소';
      if (label !== this.busyLabel) e.busyCancel.textContent = this.busyLabel = label;
    }
    // 503차(MDN progressbar role 「set the aria-busy attribute to true on the region」·MDN aria-busy — 둘 다 권고): 여는 동안 갈아 끼워지는 영역
    // (3D 보기·옆 패널 — 모델 트리는 문서마다 새로 지으므로 늘 있는 패널)은 aria-busy·진행 막대 aria-describedby, 끝나면 거둔다. 덮개(제목 알림 칸)는 두 영역의 형제라
    // 그 밖(247차 알림이 막히지 않음). 덮개가 뜨고 숨을 때만 쓴다(진행 알림마다 쓰지 않음)
    if (was !== this.busy) {
      const mark = (r: HTMLElement): void => {
        if (this.busy) {
          r.setAttribute('aria-busy', 'true');
          r.setAttribute('aria-describedby', 'busy-bar');
        } else {
          r.removeAttribute('aria-busy');
          r.removeAttribute('aria-describedby');
        }
      };
      mark(e.viewHost);
      mark(this.panel.el);
    }
    // 290차: 떠 있는 동안 뒤로 버튼·뒤로 몸짓은 「취소」·Esc와 같은 그만 열기(전에는 앱을 떠나 열던 파일과 앞 문서를 모두 잃었다), 숨기면 거둔다
    if (name !== null) this.busyBack ??= closeWatch(() => this.cancelOpen());
    else {
      this.busyBack?.();
      this.busyBack = null;
    }
  }

  /**
   * 알림 띠. 53차: 제목·글은 섞은 글(filetext.ts)로 받아 파일 이름·꾸러미 항목 이름은 그대로, 앱 글만 지금 언어로 옮겨 넣는다
   * (번역층이 건너뛰게 data-i18n-skip — 사전 틀이 맞지 않아 글을 조각내 옮길 때 이름 조각까지 바뀌던 것을 막는다). 언어를 바꾸면 다시 옮긴다(noticeText).
   * 159차: light(가벼운 글 — 복사 결과·2점 투시 거절·문맥 잃음·되찾는 중 안내)는 상자가 비었거나 안내(info)·앞 가벼운 글이 떠 있을 때만 띄운다(154차 복사 결과 규칙을 한 자리로).
   * 상자는 한 칸이라 떠 있는 경고·오류(해석 경고·열기 오류 등 — 다시 열기 전에는 다시 볼 수 없는 글)를 덮으면 잃으므로 두고 false. 무거운 글(light 아님)은 지금처럼 늘 띄운다
   */
  private showNotice(kind: NoticeKind, title: string | Mixed, text: string | Mixed, light = false): boolean {
    const n = this.els.notice;
    if (light && !noticeFree(n, this.notice?.kind, !!this.notice?.light)) return false;
    // 499차: 덮는 알림 — 앞 알림이 쥔 것(최근 문서 되돌리기 시계·바이트)을 거둔다
    this.notice?.drop?.();
    this.notice = { kind, title: typeof title === 'string' ? [title] : title, text: typeof text === 'string' ? [text] : text, light };
    // 229차: 새 알림은 다시 시도 알림이 아니다(retryNote가 띄운 뒤 다시 적는다 — loadDone이 남의 알림을 닫지 않게)
    this.failKey = '';
    n.className = `notice ${kind}`;
    // 291차(WCAG 4.1.3): role=alert(하던 말을 끊음)는 오류·경고만 — 안내(복사함·2점 투시 거절·문맥 잃음·되찾음·빈 장면)는 status
    n.setAttribute('role', kind === 'info' ? 'status' : 'alert');
    n.innerHTML = '';
    const close = h('button', { class: 'icon-btn', title: '알림 닫기', 'aria-label': '알림 닫기', html: icon('close') });
    close.addEventListener('click', () => this.closeNotice());
    // 316차: 제목(b)에 id — 다시 시도·새로 고침의 설명(retryNote)
    const box = h('div', { class: 'notice-text', 'data-i18n-skip': '' }, h('b', { id: 'notice-title' }), h('span', {}));
    n.append(h('span', { class: 'notice-icon', html: icon(kind === 'info' ? 'info' : 'warn', 22) }), box, close);
    this.noticeText();
    // 291차: status(안내)는 숨었다 뜨거나 떼었다 붙인 칸의 글을 읽지 않으므로 한 박자 뒤 글을 다시 붙인다(sayShown)
    if (kind === 'info') sayShown(box);
    // 229차(WCAG 4.1.3): 떠 있는 알림을 바꿔 띄우면 상자(role=alert)를 떼고 그 자리에 새로 붙인다(NC 211차 같은 글 하나 규칙 — 알림은 하나).
    // 같은 버튼을 거듭 눌러 같은 글이면 안 마디만 바꿔서는 화면 읽기 프로그램이 다시 읽지 않을 수 있다(다른 글은 붙여도 같게 읽힌다). 숨었다 뜨는 alert는 뜰 때 읽힌다
    if (!n.hidden) n.before(n);
    n.hidden = false;
    return true;
  }

  /** 알림 제목·글을 지금 언어로(파일 글 자리는 그대로) */
  private noticeText(): void {
    const nt = this.notice;
    const box = this.els.notice.querySelector('.notice-text');
    if (!nt || !box) return;
    // 제목(b)·글(span)은 상자의 두 자식 — 제목 안에도 파일 글 span이 들므로 자식 차례로 고른다
    box.children[0]?.replaceChildren(...mixNodes(nt.title));
    box.children[1]?.replaceChildren(...mixNodes(nt.text));
  }

  private closeNotice(): void {
    const n = this.els.notice;
    // 499차: 닫는 알림이 쥔 것(최근 문서 되돌리기 시계·바이트)을 거둔다
    this.notice?.drop?.();
    this.notice = null;
    n.hidden = true;
    // 숨는 알림 안 초점은 3D 보기로(문서가 없으면 처음 화면의 첫 단추로 — 44차). 332차(WCAG 2.2.4·2.4.3 — 331차 D2): ✕ 누름만이 아니라 닫는 길 모두 —
    // 다 열림(setDoc)·문맥 되찾음이 닫는 알림의 ✕·다시 시도에 있던 초점이 문서로 빠졌다(초점이 상자 밖이면 그대로)
    focusIfLost(this.viewer && this.doc ? this.viewer.canvas : this.els.start.querySelector('button'), n);
  }

  /**
   * 228차: 처음 쓸 때 받는 조각(창·예제)·언어 사전(main.ts가 번역층 onFail로 넘긴다 — 첫 사전이면 한국어로 세운 뒤)을 받지 못했다(WCAG 3.3.1·4.1.3):
   * 알림 「{0}을(를) 불러오지 못했습니다.」(무거운 글)와 ✕ 앞 다시 시도 — 까닭 글(브라우저의 영어 오류 글)은 콘솔에만.
   * 다시 시도는 ✕처럼 닫고(초점도 ✕와 같은 곳) 다시 받는다 — 또 받지 못하면 숨은 상자가 다시 떠 새로 알린다
   */
  loadFailed(name: string, retry: () => unknown, error: unknown, key = name): void {
    console.error(error);
    // 252차: 언어 사전이면(번역층이 넷째 인자로 언어 코드를 넘긴다 — 이름은 그 언어 원어 이름) 이름 조각에 그 언어를(WCAG 3.1.2).
    // 313차: 글 칸은 연결이 끊겼으면 그 까닭(offlineText — 전에는 끊긴 동안에도 빈 글)
    this.showNotice('error', loadFailText(name, key === name ? undefined : key), offlineText());
    this.retryNote(key, retry);
  }

  /**
   * 229차: 막 띄운 받기 실패 알림의 ✕ 앞에 다시 시도(누르면 ✕처럼 닫고 retry — 228차). 다시 시도를 누른 열쇠가 또 받지 못했으면 버튼만 새로 고침(글은 그대로 —
   * 새 판과 옛 캐시가 엇갈리면 브라우저가 같은 문서에서 실패한 모듈 받기를 기억해 다시 시도도 받지 못할 수 있다, 새로 고침은 다시 시도를 부르지 않는다).
   * 셈은 사용자가 누른 다시 시도뿐이고 받으면 지운다(loadDone). 열쇠를 쥐어 다른 길로 받으면 loadDone이 그 알림을 닫는다(다른 알림을 띄우면 showNotice가 비움)
   */
  private retryNote(key: string, retry: () => unknown): void {
    this.failKey = key;
    // 313차: 끊긴 동안 받지 못한 것은 다시 시도 셈에서 뺀다 — 새로 고침을 권하면 서비스 워커가 맡지 않은 쪽은 브라우저의 연결 없음 쪽이 되어 연 문서를 잃는다.
    // 이어진 뒤 다시 시도가 다시 받고, 그때도 받지 못해야 새로 고침(229차 — 탭 몸통 셈 panel.ts needTabs와 같게)
    if (navigator.onLine === false) this.retried.delete(key);
    const x = this.els.notice.lastElementChild as HTMLElement;
    const b = this.retried.has(key) ? reloadButton() : retryButton(() => (this.retried.add(key), x.click(), retry()));
    // 316차: 설명은 이 알림 제목(무엇을 받지 못했는지) — 패널 몸통 받기 실패의 다시 시도와 이름이 같아 로터·음성 제어에서 가르지 못했다(WCAG 2.4.6)
    b.setAttribute('aria-describedby', 'notice-title');
    x.before(b);
  }

  /** 229차: 그 열쇠의 조각·사전을 받았다(다시 시도·다른 길 — 메뉴·다시 열기·버튼): 다시 시도 셈을 지우고, 떠 있는 그 실패 알림이면 ✕처럼 닫는다(초점도 ✕와 같은 곳) */
  private loadDone(key: string): void {
    this.retried.delete(key);
    if (this.failKey === key && this.notice) (this.els.notice.lastElementChild as HTMLElement).click();
  }

  private refreshChrome(): void {
    const e = this.els;
    const d = this.doc;
    // 처음 화면 단추(예제 열기 등)로 열었으면 숨는 처음 화면 대신 3D 보기로 초점을 옮긴다(44차 — body로 사라지지 않게)
    if (d && e.start.contains(document.activeElement)) focusIfLost(this.viewer?.canvas, e.start);
    e.start.hidden = !!d;
    e.docName.textContent = d ? d.name : '';
    e.docName.title = d ? `${isolateText(d.name)} (${docLabel(d.info)})` : '';
    const open = this.panelOpen && !!d;
    this.panel.el.hidden = !open;
    e.resizer.hidden = !open;
    this.root.classList.toggle('panel-open', open);
    this.refreshToolbar();
    this.refreshStatus();
  }

  private refreshToolbar(): void {
    const e = this.els;
    if (!e) return;
    const has = !!this.doc;
    for (const b of e.toolbar.querySelectorAll('button')) b.disabled = !has;
    for (const [p, b] of e.projBtns) press(b, this.projection === p);
    for (const [m, b] of e.modeBtns) press(b, this.renderMode === m);
    press(e.gridBtn, this.gridOn);
    press(e.bgBtn, this.fileBg);
    press(e.cubeBtn, this.cubeOn);
    press(e.axesBtn, this.axesOn);
    const mode = this.measureModeNow;
    // 키보드 고르기는 고르기 도구에서, 줄자·각도기는 Enter로 켜는 가상 커서 점 찍기(59차 — 받는 중인 도구는 끈다)
    this.keyPick?.follow(mode);
    this.pickList?.set(!mode);
    press(e.measureBtn, mode === 'tape');
    press(e.protractorBtn, mode === 'protractor');
    // 측정 도구 조각을 받는 동안 켤 단추(누르면 거둔다)
    const loading = this.measureFirstUse.wanted;
    for (const [b, m] of [[e.measureBtn, 'tape'], [e.protractorBtn, 'protractor']] as const) {
      if (loading === m) b.setAttribute('aria-busy', 'true');
      else b.removeAttribute('aria-busy');
    }
    press(e.panelBtn, this.panelOpen && has);
    e.backBtn.disabled = !has || !this.history.canBack();
    e.fwdBtn.disabled = !has || !this.history.canForward();
    // 키보드로 누른 이전(다음) 보기가 끝 칸에 닿아 막히면 초점을 반대쪽 버튼으로, 그것도 막혔으면 3D 보기로(148차 — 문서로 빠지지 않게, NC 120차 꼴)
    const cv = this.viewer?.canvas;
    leaveDisabled(e.backBtn, e.fwdBtn, cv);
    leaveDisabled(e.fwdBtn, e.backBtn, cv);
    const sec = this.viewer?.section ?? null;
    const axis = this.sectionAxis;
    for (const [k, b] of e.secBtns) press(b, k === 'off' ? !sec : axis === k);
    press(e.secMenuBtn, !!sec);
    // 파일 단면은 축 방향 평면이어도 표시 글 없이 눌림만(532차)
    e.secBadge.hidden = !axis;
    e.secBadge.textContent = axis ? axis.toUpperCase() : '';
    e.secRange.parentElement?.classList.toggle('sec-on', !!sec);
    e.secRange.disabled = !has || !sec;
    e.secFlip.disabled = !has || !sec;
    press(e.secFlip, !!sec?.flip);
    e.secFill.disabled = !has || !sec;
    press(e.secFill, this.sectionFill);
    // 화면 읽기 값은 속 수(0~1000) 대신 장면 범위 안 자리 %(155차 — 옆에 값 글이 없어 손잡이 자리 그대로, 0.1% 한 칸. 끄면 막대 값 그대로)
    const pos = sec ? Math.round(Math.min(1, Math.max(0, sec.t)) * 1000) : Number(e.secRange.value);
    setRange(e.secRange, pos, `${pos / 10}%`);
  }

  private refreshStatus(): void {
    const e = this.els;
    if (!e) return;
    const d = this.doc;
    if (!d) {
      e.stMain.title = e.stMain.textContent = '파일을 열면 여기에 모형 정보가 보입니다 · SketchUp 3~2027(.skp)';
      e.stWarn.hidden = true;
      e.stSel.textContent = e.stSel.title = '';
      return;
    }
    const info = d.info;
    const parts = [
      docLabel(info),
      `단위 ${unitSummary(info, d.scene.units)}`,
      formatBytes(d.size),
      // 233차: 모르는 수(null)는 조각째 뺀다(정보 탭 줄·태그 줄 수 칩 꼴) — 「면 — · 모서리 —」의 「—」 둘레 빈칸이 번역층 조각 가름 「 — 」가 되어 「모서리」가 한국어로 남았다
      [info.faces === null ? '' : `면 ${fmtCount(info.faces)}`, info.edges === null ? '' : `모서리 ${fmtCount(info.edges)}`].filter(Boolean).join(' · '),
      `읽기 ${formatMs(d.ms)}`,
    ].filter(Boolean);
    e.stMain.textContent = parts.join('  |  ');
    e.stMain.title = parts.join(' · ');
    const w = (d.scene.warnings?.length ?? 0) + d.coreIssues.length;
    e.stWarn.hidden = !w;
    // 356차: 셈 수 꼴(fmtCount — 천 단위 쉼표)로 — 날 수면 같은 값의 정보 탭 경고 칸 머리(「경고 1,008개」)·같은 막대의 「면 1,234,567」과 갈렸다(「경고 1008」)
    e.stWarn.textContent = `경고 ${fmtCount(w)}`;
    let sel = '';
    let picked: Mixed = [];
    if (d.measure) sel = measureText(d.measure, d.units, mmPerSceneUnit(d.scene.units));
    else if (this.measuring) sel = this.measureHint ?? '측정: 점을 누르세요';
    else if (this.measureFirstUse.wanted) sel = '측정 도구를 받는 중…';
    else {
      const guide = this.measureTool?.guidePickText(!!this.coarseQuery?.matches);
      picked = guide ? [guide] : selectionParts(d, d.selection, d.pick);
    }
    // 측정 잠금 안내는 안내 글과 따로 둔다(번역이 안내 글 전체를 한 덩어리로 찾게)
    const lock = this.measuring ? this.measureLockHint() : null;
    // "고른 것"과 설명은 따로 옮긴다: 한 글로 두면 다른 언어에서 "고른 것: {0}"이 설명 전체를 그대로 잡아 한국어로 남는다.
    // 설명의 이름·태그 같은 파일 글은 그대로, 앱 글만 지금 언어로(52차 — 언어를 바꾸면 다시 그린다).
    // 240차: 틀 머리(쌍점까지)도 사전 틀로 옮긴다 — 「고른 것」·「: 」 마디로 이으면 쌍점이 어느 언어든 반각(중국어 상태 줄 묶음은 「：」)
    // 468차: 같은 글은 같은 마디로(putLive — 이 칸이 알림 칸이 될 때 refreshStatus마다 같은 글을 거듭 읽지 않게, 251차 꼴)
    if (picked.length) putLive(e.stSel, h('span', { 'data-i18n-skip': '' }, ...frameNodes('고른 것: {0}', picked)));
    else if (lock) putLive(e.stSel, h('span', {}, sel), ' · ', h('span', { class: 'st-lock' }, lock));
    else putLive(e.stSel, sel);
    // title은 보이는 글 그대로 — 말줄임이면 잠금 안내도 여기서 본다(181차, 고른 것은 측정 중이 아닐 때만이라 잠금 안내와 함께 오지 않음)
    e.stSel.title = statusTitle(picked.length ? picked : [sel], lock);
    e.stSel.setAttribute('data-i18n-keep', 'title');
    this.refreshMeasureBar();
    this.refreshSelBar();
  }

  /** 고른 것 카드: 측정 중이 아니고 패널이 닫혀 있을 때, 고른 그룹·컴포넌트·재질의 이름과 크기·태그 */
  private refreshSelBar(): void {
    const e = this.els;
    const d = this.doc;
    // 카메라 띠가 열려 있으면 그 자리를 쓴다. 고르기 도구로 고른 안내는 패널을 열었거나 넓은 화면이어도 띄운다(지우기 단추 — 측정 도구 조각이 붙임)
    const guide = !!d && !this.measuring && e.camBar.hidden ? (this.measureTool?.guidePickText(true) ?? null) : null;
    const on = !!guide || (!!d && !!d.selection && !this.measuring && !this.panelOpen && e.camBar.hidden);
    // 468차(WCAG 4.1.3 — STEP 475차 꼴): 카메라 띠가 이 카드 자리를 쓰고 패널도 닫혔으면 고른 결과가 상태 줄에만 보여 어느 알림 칸에도 들지 않았다 —
    // 그때만 상태 줄 고른 것 칸이 알린다(카드·패널 아래 띠·측정 띠가 보이면 그 칸이 알리므로 끔 — 거듭 읽지 않게).
    // 469차: 띠 화면이 아니면(넓은 화면·마우스) 카드는 CSS로 숨는다(styles.css `.measure-bar` — 고르기 도구 안내 카드만 보임) — 그때도 이 칸이 알린다
    // 470차: 측정 띠도 같은 CSS로 숨는다 — 측정 중이면 띠 화면이 아닐 때(패널 닫힘) 이 칸이 측정 결과·안내를 알린다(띠 화면은 측정 띠, 패널은 패널 아래 띠)
    const band = !!this.bandQuery?.matches;
    e.stSel.setAttribute('aria-live', !!d && !this.panelOpen && (this.measuring ? !band : !e.camBar.hidden || (!band && !guide)) ? 'polite' : 'off');
    // 291차: 카드가 새로 뜨면(처음 고름) 카드 글을 한 박자 뒤 다시 붙인다(카드와 함께 트리에 든 글은 읽히지 않았다 — sayShown)
    if (e.selBar.hidden && on) sayShown(e.selText);
    // 숨는 카드 안 초점(✕·Esc·자세히 — 189차)은 3D 보기로(44차 ✕와 같은 곳), 카드 밖 초점은 그대로
    const back = keepBarFocus(e.selBar, this.viewer?.canvas);
    e.selBar.hidden = !on;
    back();
    e.selBar.classList.toggle('is-guide', !!guide);
    // 251차: 카드 글은 같은 마디를 그대로 두고(putLive — 장면·안내 수·틀 갱신 등이 같은 글을 새 마디로 넣었다), 숨는 카드는 비운다(다시 뜰 때 새로 — 지금처럼 읽힘)
    if (guide) {
      putLive(e.selText, h('b', { class: 'mb-value' }, guide));
      e.selPart.hidden = true;
      return;
    }
    if (!on) putLive(e.selText);
    if (!on || !d) return;
    const info = entityInfo(selectionEntity(d), d.units, mmPerSceneUnit(d.scene.units));
    const name = cardName(info);
    // 이름·태그 같은 파일 글은 번역하지 않는다(이름 칸의 앱 자리 글과 "3개" 같은 앱 글 값은 옮긴다 — 52차)
    // 279차: 파일 글 이름은 브라우저 쪽 번역도 옮기지 않게(앱 자리 글 「(이름 없음)」 등은 둔다)
    const head = h('b', { class: 'mb-value' }, info.title, name ? h('span', { class: 'mb-name', 'data-i18n-skip': '', translate: isAppName(name) ? null : 'no' }, uiName(name)) : null);
    // 342차: 파일 글 값(태그·재질)은 가둠 글자 짝을 맞춘다 — 짝 없는 PDI 뒤 덮어쓰기가 뒤 사실(「재질 …」)까지 뒤집었다
    const facts = cardRows(info).map((r) => h('span', { class: 'mb-fact' }, h('span', { class: 'mb-k' }, r.label), h('span', { translate: r.file ? 'no' : null }, r.file ? bidiEdges(r.value) : r.value)));
    putLive(e.selText, head, ...(facts.length ? [h('span', { class: 'mb-sub' }, ...facts)] : []));
    const part = partOfPick(d);
    e.selPart.hidden = !part;
    // 키보드로 누른 「면만」이 면을 골라 스스로 숨으면 같은 카드의 「자세히」로(190차 — 150차 꼴, 카드째 숨으면 위 189차 길), 초점이 그 버튼 밖이면 그대로
    leaveDisabled(e.selPart, e.selMore, this.viewer?.canvas);
    const label = e.selPart.querySelector('.mb-part');
    if (label) label.textContent = part === 'edge' ? '모서리만' : '면만';
    e.selPart.title = part === 'edge' ? '누른 모서리 하나의 길이(곡선이면 곡선 전체)만 보기' : '누른 면 하나의 넓이만 보기';
  }

  /**
   * 측정값 칸 자리·보이기: 줄자(길이)·각도기(각도)에서. 넓은 화면은 3D 보기 오른쪽 아래에 늘(SketchUp 측정값 칸처럼 지금 값을 보인다),
   * 측정 띠를 쓰는 화면은 띠 안 둘째 줄에 그 도구의 결과·안내가 있을 때만(커서가 없어 결과의 방향으로 넣는다 — 그 전에는 띠를 작게).
   * 132차: 좁은 창의 마우스·키보드는 친 숫자가 칸으로 가는 차례(시작점 뒤)에도 — 판정은 측정 조각(tool.vcbInBand)
   */
  private placeVcb(): void {
    const tool = this.measureTool;
    const band = !!this.bandQuery?.matches;
    const host = band ? this.els.measureBar : this.els.measureBar.parentElement;
    // 263차: 칸에 초점이 있던 채 옮기면(창 폭이 측정 띠 경계를 넘음) 초점이 문서로 갔다 — 옮긴 칸(숨으면 3D 보기)으로 되돌린다
    let had = false;
    if (host && this.vcb.el.parentElement !== host) {
      had = this.vcb.el.contains(document.activeElement);
      // 띠 안에서는 결과 줄 다음, 기록·알림 앞. 332차(WCAG 3.2.3·2.4.3): 넓은 화면은 처음 붙인 자리(카메라 띠 뒤 — mount의 stage 차례)로
      // (전에는 측정 띠 바로 뒤라 좁은 창을 지난 뒤 칸이 고른 것 카드·카메라 띠 앞으로 와 측정과 카메라 띠를 함께 연 Tab 차례가 창 폭 이력에 따라 바뀌었다)
      if (band) host.insertBefore(this.vcb.el, this.els.measureLog);
      else host.insertBefore(this.vcb.el, this.els.camBar.nextSibling);
    }
    const mode = this.doc ? (tool?.mode ?? null) : null;
    if (mode) this.vcb.setKind(mode === 'protractor' ? 'angle' : 'length');
    // 492차(WCAG 1.4.10 — F102 「content disappearing … when content has reflowed」): 친 글이 남은 칸은 창을 좁혀도 띠 안에 둔다(전에는 숨기며 버렸다)
    const show = !!mode && (!band || tool!.vcbInBand || this.vcb.editing);
    this.vcb.show(show);
    this.vcb.setGuides(tool?.guides.length ?? 0, tool?.guideLines.length ?? 0);
    this.vcb.setSelected(mode ? (tool?.selectedGuide ?? null) : null);
    this.els.measureBar.classList.toggle('has-vcb', band && show);
    // 넓은 화면 칸은 카메라 띠가 열린 동안 띠 위에(184차 — 띠가 칸을 덮었다, vcb.ts liftAbove)
    this.vcb.liftAbove(this.els.camBar);
    if (had) focusIfLost(show ? this.vcb.el.querySelector('input') : this.viewer?.canvas);
  }

  /** 측정값 칸에 친 값(길이 mm · 각도 도) 넣기 → 못 넣었으면 알릴 글 */
  private submitValue(value: number, kind: VcbKind): string | null {
    const d = this.doc;
    const tool = this.measureTool;
    if (!d || !tool) return null;
    // 넣기와 못 넣은 까닭 글은 측정 도구 조각에(첫 화면 JS를 늘리지 않게)
    const err = tool.applyValue(value, kind === 'angle', mmPerSceneUnit(d.scene.units));
    if (!err) this.refreshStatus();
    return err;
  }

  /** 측정 띠: 결과(거리와 축별 길이·각도)나 다음에 누를 곳 안내 */
  private refreshMeasureBar(): void {
    const e = this.els;
    const d = this.doc;
    const tool = this.measureTool;
    const on = !!d && !!tool?.active;
    const was = e.measureBar.hidden;
    e.measureBar.hidden = !on;
    this.placeVcb();
    // 251차: 숨는 띠의 결과 글은 비운다(다시 뜰 때 모두 새로 넣어 지금처럼 읽힘)
    if (!on) putLive(e.measureText);
    if (!on || !d || !tool) return;
    const t = e.measureText;
    // 291차: 측정을 켜 띠가 새로 뜨면 첫 안내를 한 박자 뒤 다시 붙인다(띠와 함께 트리에 든 글은 읽히지 않았다 — sayShown).
    // 패널이 보이는 동안은 패널 아래 띠가 같은 안내·결과를 알리므로 이 칸은 알림을 끈다(고른 것 카드가 패널을 열면 숨는 것과 같은 꼴 — 전에는 두 칸이 거듭 읽었다)
    if (was) sayShown(t);
    t.setAttribute('aria-live', this.panel.el.hidden ? 'polite' : 'off');
    // 251차: 같은 마디는 그대로(putLive — 안내 수·잠금·고르기·장면·펼침·패널 등 refreshStatus 18곳이 같은 글을 새 마디로 넣어 거듭 읽혔다)
    if (d.measure) {
      const mm = mmPerSceneUnit(d.scene.units);
      const axes = measureAxes(d.measure, d.units, mm);
      // 축마다 한 덩어리로 줄을 바꾼다("dz ~" / "-171 mm"로 갈리지 않게).
      // 330차: 약어 dx·dy·dz 풀이(title)는 패널 아래 띠 결과 줄에만이었다 — 494차(WCAG 3.1.4 — 같은 뜻 약어는 나오는 곳마다 풀이)부터 이 칸에도 같은 글
      const sub = axes ? [h('span', { class: 'mb-sub', title: this.measureTool?.axesNote }, ...axes.split(' · ').map((x) => h('span', { class: 'mb-fact mb-axis' }, x)))] : [];
      putLive(t, h('b', { class: 'mb-value' }, measureText(d.measure, d.units, mm)), ...sub);
    } else {
      const hint = h('span', { class: 'mb-hint' }, this.measureHint ?? '');
      const lock = this.measureLockHint();
      putLive(t, hint, ...(lock ? [h('span', { class: 'mb-sub mb-lock-hint' }, lock)] : []));
    }
    // 다시 재기: 진행 중 점·결과·끌어온 점이 있으면(지울 것을 측정 조각이 정한다 — 결과는 d.measure와 같다)
    e.measureClear.disabled = !tool.clearable;
    // 키보드로 누른 「다시 재기」가 지워 막히면 초점을 3D 보기로(148차 — 다시 재는 키보드 길이 3D 보기의 가상 커서, 측정값 칸 returnFocus와 같은 곳)
    leaveDisabled(e.measureClear, this.viewer?.canvas);
    e.measureCopy.disabled = !d.measure;
    // 복사 버튼에서 친 Esc가 결과를 지워 그 버튼이 꺼지면 초점을 3D 보기로(203차 — 148차 「다시 재기」와 같은 곳, 측정을 끄면 띠째 숨어 위에서 끝나 189차 길), 초점이 그 버튼 밖이면 그대로
    leaveDisabled(e.measureCopy, this.viewer?.canvas);
    // 방향을 잡는 동안은 복사(결과가 없다) 자리에 잠금 단추
    const directing = tool.directing;
    const locked = !!tool.inferenceLock;
    e.measureLock.hidden = !directing;
    // 방향 잠금 버튼에서 친 Esc(점 취소) 등으로 방향을 잡지 않게 되어 그 버튼이 숨으면 초점을 3D 보기로(196차 — 195차 줄 안 Esc·148차 「다시 재기」와 같은 곳), 초점이 그 버튼 밖이면 그대로
    leaveDisabled(e.measureLock, this.viewer?.canvas);
    e.measureCopy.hidden = directing;
    press(e.measureLock, locked);
    e.measureLock.title = locked ? '방향 잠금 풀기' : '지금 방향 잠그기(다시 누르면 풀기)';
    press(e.measureGuide, tool.guideMode);
    e.measureLogBtn.disabled = !this.measureLog.length;
    e.measureLogBtn.title = this.measureLog.length ? `최근 측정 기록 ${this.measureLog.length}개` : '최근 측정 기록';
    if (!this.measureLog.length) disclose(e.measureLogBtn, e.measureLog, false);
    this.renderMeasureLog();
  }

  // ───────────────────────── 자동 확인용 ─────────────────────────

  snapshot(): AppSnapshot {
    const d = this.doc;
    return {
      ready: this.ready,
      busy: this.busy,
      parsed: !!d && !!this.viewer && this.viewer.scene === d.scene,
      docName: d?.name ?? null,
      version: d?.info.version ?? null,
      units: d ? unitSummary(d.info, d.scene.units) : null,
      faces: d?.info.faces ?? null,
      edges: d?.info.edges ?? null,
      triangles: d?.info.triangles ?? null,
      warnings: d?.scene.warnings?.length ?? 0,
      sceneIssues: d?.coreIssues.length ?? 0,
      tags: d?.tags.length ?? 0,
      materials: d?.materials.length ?? 0,
      outline: d?.outline.length ?? 0,
      notice: this.notice ? { kind: this.notice.kind, title: plainText(this.notice.title), text: plainText(this.notice.text) } : null,
      theme: this.theme,
      panelOpen: this.panelOpen,
      renderMode: this.renderMode,
      projection: this.projection,
      selection: d ? selectionText(d, d.selection, d.pick) : '',
      themeChoice: themeChoiceOf(this.themeStored),
      measuring: this.measuring,
      treeNodes: d?.tree?.count ?? 0,
      expanded: d?.expanded.size ?? 0,
      pickMode: d?.pickMode ?? 'open',
      showSoft: d?.showSoft ?? false,
      showHidden: d?.showHidden ?? false,
      showHiddenObjects: d?.showHiddenObjects ?? false,
      images: d?.images ? (d.images.model ? 1 : 0) + d.images.materials.size + d.images.components.size + d.images.scenes.length : 0,
      panelWidth: this.panel.el.getBoundingClientRect().width,
      sheet: this.layout.sheet ?? SHEET_DEFAULT,
      // 533차: 축은 화면 단추와 같은 판단(파일 단면이 켜져 있으면 null — 전에는 코어 값이라 축 방향 파일 단면에도 그 축)
      section: (() => {
        const sec = this.viewer?.section;
        return sec ? { axis: this.sectionAxis, t: sec.t, flip: sec.flip } : null;
      })(),
      camera: this.viewer?.getCamera() ?? null,
      pages: d?.pages.length ?? 0,
      page: d?.page ?? null,
      fileSection: d?.fileSections[0] ?? null,
      fileSections: d ? [...d.fileSections] : [],
      sectionPlanes: this.viewer?.sections.length ?? 0,
      hiddenTags: d ? d.tags.filter((t) => tagHidden(d, t.name)).map((t) => t.name) : [],
      hiddenNodes: d?.hiddenNodes.size ?? 0,
      labels: this.labels?.size ?? 0,
      labelsOccluded: this.labels?.occludedCount ?? 0,
      measureMode: this.measureTool?.mode ?? null,
      measureLoading: this.measureFirstUse.wanted,
      measureGuides: this.measureTool?.guides.length ?? 0,
      measureGuideLines: this.measureTool?.guideLines.length ?? 0,
      measureLock: this.measureTool?.lockName ?? null,
      measureGuideMode: !!this.measureTool?.guideMode,
      measureGuideSelected: this.measureTool?.selectedGuide ?? null,
      measureGuidePicked: this.measureTool?.selectedGuideCount ?? 0,
      measureGuidesHidden: this.measureTool?.hiddenGuideCount ?? 0,
      measureGuideDelete: this.vcb.shown && this.vcb.selectedShown,
      vcb: { shown: this.vcb.shown, value: this.vcb.input.value, inBand: this.vcb.el.parentElement === this.els.measureBar, kind: this.vcb.kind },
      selectionKind: d?.selection?.kind ?? null,
      slideshow: this.sliding,
      fileBackground: this.fileBg,
      background: this.backdrop ? cssHex(this.backdrop) : null,
      lineContrast: this.lineContrast.size,
      sectionFill: this.sectionFill,
      sky: !!this.viewer?.background,
      shadows: this.shadowsOn,
      fog: this.fogOn,
      lit: !!this.viewer?.lighting,
      ambientOcclusion: (this.viewer?.ambientOcclusion?.moving as 'off' | 'keep' | undefined) ?? null,
      walking: this.walking,
      navigation: this.viewer?.navigation ?? 'orbit',
      fov: this.viewer ? Math.round(this.viewer.fov * 10) / 10 : null,
      twoPoint: this.twoPointShown,
      camBar: !this.els.camBar.hidden,
      joystick: !this.stick.el.hidden,
      sun: (() => {
        const sun = sunLight?.sunForShadow(sunLight.shadowOrDefault(this.activeShadow));
        return sun ? { elevation: sun.elevation, azimuth: sun.azimuth } : null;
      })(),
      profiles: this.profilesOn,
      backEdges: this.backEdgesOn,
      colorByTag: this.colorByTag,
      graphics: this.ctxWatch?.state ?? 'ok',
      released: !!this.ctxWatch?.released,
      restore: this.ctxWatch?.last ? { ...this.ctxWatch.last } : null,
    };
  }

  get viewer3d(): Viewer3d | null {
    return this.viewer;
  }

  /**
   * 유입 ④-1: 시작 주소 ?open=이 다른 사이트의 https 파일 — 받기 전에 확인 창(사이트 이름·주소, openurl.ts). 「열기」면 받고, 「취소」면 처음 화면 그대로 두고
   * 주소의 ?open을 지운다(새로 고침해도 다시 묻지 않게 — 아래 launch의 ?shared 지우기와 같은 꼴: 다른 인자·해시는 쓴 글 그대로, 이름은 대소문자를 가리지 않는다)
   */
  private async openRemote(req: { url: string; name: string; host: string }): Promise<void> {
    // 주소로 바로 열면 화면 언어 사전을 받기 전일 수 있다 — 창 글을 그 언어로(?sample 예제 이름 53차 꼴). main.ts는 launch를 부른 뒤 같은 차례에 번역층을 건다
    // (installLocalization이 사전 받기 약속을 그때 세운다) — 한 박자 넘긴 뒤 그 약속을 기다린다(전에는 처음 약속을 잡아 언어 쪽에서도 본문이 한국어였다)
    await Promise.resolve();
    await uiReady();
    const ok = await new Promise<boolean>((done) => (this.urlDialog = confirmRemoteOpen(document.body, req.host, req.url, done)));
    this.urlDialog = null;
    if (ok) {
      await this.openUrl(req.url, req.name, true);
      return;
    }
    this.dropArgs(['open']);
    // 연 곳이 없던 창(시작 — 문서 몸)이면 처음 화면 첫 단추로
    focusIfLost(this.els.start.querySelector('button'));
  }

  /** 주소에서 그 이름(소문자 — ?open·484차 ?sample)의 인자를 뺀다(다른 인자·해시는 쓴 글 그대로, 이름은 대소문자를 가리지 않는다 — 기록 항목은 늘리지 않음) */
  private dropArgs(names: readonly string[]): void {
    const all = location.search.slice(1).split('&');
    const rest = all.filter((p) => ![...new URLSearchParams(p).keys()].some((k) => names.includes(k.toLowerCase())));
    if (rest.length === all.length) return;
    try {
      history.replaceState(history.state, '', location.pathname + (rest.join('&') ? `?${rest.join('&')}` : '') + location.hash);
    } catch {
      /* 주소를 못 바꾸면 그대로 */
    }
  }

  /** 처음 화면 「주소로 열기」(유입 ④-1): 창에 넣은 주소의 파일을 받는다 — 사용자가 직접 넣은 주소라 다른 사이트도 확인 창 없이 */
  openAddress(): void {
    if (this.urlDialog) return;
    this.urlDialog = askOpenAddress(document.body, document.baseURI, (t) => {
      this.urlDialog = null;
      // 연 곳(누른 단추)이 초점을 받지 않았으면(사파리는 누른 단추에 초점을 주지 않는다) 그 단추로 — 초점이 문서로 빠지지 않게
      focusIfLost(this.els.start.querySelector<HTMLElement>('.dz-url'));
      if (t) void this.openUrl(t.url, urlName(t.url), t.crossOrigin);
    });
  }

  /** 유입 ④-1: 주소로 연 파일을 이 앱으로 여는 공유 링크(앱 쪽 주소 — 언어 주소 그대로 — 의 다른 인자를 빼고 ?open=<파일 주소>)를 복사한다(정보 탭 「링크 복사」) */
  copyLink(): void {
    const url = this.doc?.url;
    if (!url) return;
    void copyText(openUrlLink(location.href, url)).then((ok) => this.showNotice(ok ? 'info' : 'error', ok ? '링크를 복사했습니다' : '링크를 복사하지 못했습니다', '', true));
  }

  /**
   * 유입 ④-2: 공유용 HTML로 저장(정보 탭 「파일」 절) — 연 원본 SKP 바이트 그대로·이름 그대로 품은 HTML 한 파일을 내려받는다(받는 사람은 아무 브라우저에서 바로 본다).
   * 공유 조각(sharehtml.ts — 요소 원문 약 30 KB)은 누를 때 받는다(받지 못하면 「공유용 HTML을(를) 불러오지 못했습니다.」와 다시 시도 — 228차 꼴).
   * 저장이 끝나면 방문 통계 내보내기(html). 빈 파일·200 MB 넘음은 그 까닭, 그 밖은 저장 실패 글
   */
  saveShareHtml(): void {
    const d = this.doc;
    if (!d || this.shareSaving) return;
    this.shareSaving = true;
    void import('./sharehtml')
      .then(
        async (m) => {
          // 229차: 받았다(단추·다시 시도) — 떠 있는 공유용 HTML 받기 실패 알림을 닫는다
          this.loadDone('공유용 HTML');
          try {
            await m.saveShareHtml(d.name, d.source, d.size);
            trackExport('html');
          } catch (e) {
            this.showNotice('error', '공유용 HTML을 저장하지 못했습니다', m.shareFailText(e) ?? errorParts(e));
          }
        },
        (e: unknown) => this.loadFailed('공유용 HTML', () => this.saveShareHtml(), e),
      )
      .finally(() => (this.shareSaving = false));
  }

  /** 558차: 구성 탭 정의 표의 「CSV 받기」 — 컴포넌트 목록(정의·개수·크기·태그·재질)을 CSV로 내려받는다(partscsv.ts는 누를 때 받는다). 저장이 끝나면 방문 통계 내보내기(csv) */
  saveParts(rows: (() => PartRow[]) | null): void {
    const d = this.doc;
    if (!d) return;
    void import('./partscsv').then(
      (m) => {
        this.loadDone('CSV');
        try {
          if (rows) m.savePartsCsv(d, rows());
          else m.saveMaterialsCsv(d);
          trackExport('csv');
        } catch (e) {
          this.showNotice('error', 'CSV를 저장하지 못했습니다', errorParts(e));
        }
      },
      (e: unknown) => this.loadFailed('CSV', () => this.saveParts(rows), e),
    );
  }

  /** 처음 주소 인자 처리 */
  async launch(req: LaunchRequest): Promise<void> {
    // 열다 멈춘 탭이 남긴 공유 받은 큰 파일 사본은 지운다(지금 열 것은 둔다)
    void this.recent.sweepShared(req.kind === 'shared' ? req.key : null);
    // 주소의 ?shared는 한 번 쓰는 인자라 지운다(다시 읽어도 또 열지 않게). 260차: 빈 값(알림만)도 지우고 다른 인자·해시는 쓴 글 그대로 —
    // URLSearchParams로 다시 쓰면 ?sample이 ?sample=로, %20이 +로 바뀌어 물음 조각만 걸러 잇는다(사이트 키트 withoutLaunchQuery 꼴).
    // 304차: 이름은 parseLaunch처럼 대소문자를 가리지 않는다(?Shared=도 읽고 지운다)
    const all = location.search.slice(1).split('&');
    // 526차: 함께 온 파일 수(&files= — 서비스 워커가 ?shared와 함께 붙임)도 같이 지운다
    const rest = all.filter((p) => ![...new URLSearchParams(p).keys()].some((k) => k.toLowerCase() === 'shared' || (req.kind === 'shared' && k.toLowerCase() === 'files')));
    if (rest.length < all.length) {
      try {
        history.replaceState(history.state, '', location.pathname + (rest.join('&') ? `?${rest.join('&')}` : '') + location.hash);
      } catch {
        /* 주소를 못 바꾸면 그대로 */
      }
    }
    if (req.kind === 'sample') await this.openSample();
    else if (req.kind === 'url') await this.openUrl(req.url, req.name);
    else if (req.kind === 'remote') await this.openRemote(req);
    else if (req.kind === 'shared') await this.openShared(req.key, req.files);
    else if (req.kind === 'error') this.showNotice('error', '주소의 파일을 열 수 없습니다', req.message);
  }

  /**
   * 홈 화면 앱이 공유 받은 파일(서비스 워커가 이 브라우저의 최근 문서에 넣었다)을 연다. 주소의 ?shared는 launch가 지운다(다시 읽어도 또 열지 않게).
   * 526차: 한 번에 공유한 파일이 여럿이면(files — 서비스 워커는 첫 파일만 넣음) 연 뒤 끌어 놓기·설치 앱 파일 열기와 같은 알림(onlyFirst)
   */
  async openShared(key: string, files = 1): Promise<void> {
    if (key === ':none' || key === ':error') {
      this.showNotice(
        'error',
        '공유 받은 파일을 열지 못했습니다',
        key === ':none' ? '공유에 파일이 없었습니다. .skp 파일을 공유해 주세요.' : '이 브라우저에 파일을 저장하지 못했습니다(저장 공간 부족·비공개 창 등). 파일을 저장한 뒤 "열기"로 골라 주세요.',
      );
      return;
    }
    const name = nameOfRecentId(key);
    if (!key.startsWith('shared:')) {
      if (await this.openRecent({ id: key, name })) this.onlyFirst(files, name);
      return;
    }
    // 60 MB보다 커서 최근 목록에 넣지 않은 파일: 한 번 꺼내 열고 지운다
    const attempt = beginOpen('local', 'skp');
    const seq = this.stopParse(++this.openSeq);
    this.setBusy(name, -1, '파일 읽는 중');
    const data = await this.recent.take(key);
    if (seq !== this.openSeq) return;
    if (!data) {
      this.setBusy(null);
      attempt.error('read_error');
      this.showNotice('error', mix`"${fileText(name)}" 파일을 찾지 못했습니다`, '공유 받은 사본이 지워졌습니다. 다시 공유하거나 "열기"로 골라 주세요.');
      return;
    }
    if (await this.openBlob(name, data, seq, attempt)) this.onlyFirst(files, name);
  }

  /** 새 판 알림(서비스 워커): 새로 고치면 새 판으로 다시 읽는다(열어 둔 파일은 최근 문서에서 다시 연다) */
  offerUpdate(apply: () => void): void {
    const n = this.els.updateBar;
    n.hidden = false;
    // 291차: 띠와 함께 트리에 든 글은 읽히지 않으므로 글(버튼 밖 첫 칸)을 한 박자 뒤 다시 붙인다(sayShown — 새 판을 다시 알려도 한 번 더)
    sayShown(n.firstElementChild!);
    const ok = n.querySelector<HTMLButtonElement>('.upd-apply')!;
    // 303차: 알릴 때 이 쪽을 맡은 워커를 쥔다 — 다른 탭이 먼저 새로 고침을 골라 새 판이 이 쪽까지 맡았으면(clients.claim — site-kit은 남이 고른 바뀜이라 다시 읽지 않는다)
    // 기다리는 워커가 없어 SKIP_WAITING에 바뀜 알림이 다시 오지 않으므로 곧바로 다시 읽는다(전에는 단추만 꺼지고 아무 일도 없었다).
    // 다시 알리면(판 A→B→C — 누른 B가 C 설치로 버려짐) 단추를 다시 켠다
    const sw = navigator.serviceWorker;
    const was = sw?.controller;
    ok.disabled = false;
    ok.onclick = () => {
      ok.disabled = true;
      if (sw?.controller !== was) location.reload();
      else apply();
    };
  }
}

/** 문서가 쓰던 그림 Blob 주소와 워커가 넘긴 무늬 ImageBitmap을 푼다(뷰어는 이미 다음 장면으로 바꿨다). 262차: 문서로 보이지 않고 끝낸 해석 결과의 무늬도(주소 없이 — openBlob) */
function revokeImages(d: Pick<SkpDoc, 'scene' | 'images'>): void {
  for (const u of d.images?.urls ?? [])
    try {
      URL.revokeObjectURL(u);
    } catch {
      /* 이미 풀렸다 */
    }
  if (d.images) d.images.urls.length = 0;
  for (const t of d.scene.textures ?? [])
    try {
      t.bitmap?.close();
    } catch {
      /* 이미 닫혔다 */
    }
}

/** 켜고 끄는 단추(도구 막대·카메라 띠·측정 띠)의 눌림: 강조와 aria-pressed */
function press(b: HTMLElement, on: boolean): void {
  b.classList.toggle('on', on);
  b.setAttribute('aria-pressed', String(on));
}
