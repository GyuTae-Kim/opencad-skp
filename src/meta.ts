/**
 * 해석기가 Scene3d.meta에 더 적는 것의 꼴(화면과 해석기의 계약). 모두 선택 칸이다 — 파일에 없거나 읽지 못하면 넣지 않는다.
 *
 * 좌표는 장면 좌표(세계, Scene3d.units 단위, 그물 origin을 더한 값)다. 색은 0~1 RGB(A).
 * "노드"는 meta.tree의 노드 차례(모형 바로 아래 요소는 -1)다.
 * 이 꼴의 형식 지식(꼬리표·뜻)은 비공개 참조 해석기(SketchUp C API를 비교 기준으로 맞춘 해석기)의 SketchUp 2021+ 해석 코드와 문서에서 옮겼다.
 */

export type Vec3 = [number, number, number];
export type Rgb = [number, number, number];

/** 단위 표시 설정(UnitsOptions) — 앱 src/app/units.ts의 UnitsDisplay와 같은 꼴 */
export interface SkpUnitsMeta {
  lengthUnit: 'inch' | 'feet' | 'yard' | 'mm' | 'cm' | 'm';
  lengthFormat: 'decimal' | 'architectural' | 'engineering' | 'fractional';
  lengthPrecision: number;
  anglePrecision: number;
  /** 'square_inch' · 'square_feet' · 'square_mm' · 'square_cm' · 'square_m' · 'square_yard' (없으면 null) */
  areaUnit: string | null;
  areaPrecision: number | null;
  /** 'cubic_*' · 'liter' · 'us_gallon' (없으면 null) */
  volumeUnit: string | null;
  volumePrecision: number | null;
  suppressUnits: boolean;
}

/** 카메라(장면 좌표). SketchUp의 위 벡터는 시선과 직교로 저장된다 */
export interface SkpCameraMeta {
  eye: Vec3;
  target: Vec3;
  up: Vec3;
  perspective: boolean;
  /** 세로 시야각(도), 원근만 — 종횡비를 고정한 카메라는 파일의 가로 시야각에서 바꾼 값(554차) */
  fovY?: number;
  /** 평행 투영 화면 전체 높이(장면 단위), 평행만 */
  height?: number;
  /** 고정 종횡비(가로/세로, 없으면 창을 따름) */
  aspect?: number;
  twoPoint?: boolean;
}

/** 면 스타일 */
export type SkpFaceStyle = 'wireframe' | 'hiddenLine' | 'shaded' | 'textured' | 'monochrome';

/** 모서리 색 방식(SketchUp 스타일 "모서리 색"): 재질별 · 축별. 모두 같게는 값이 없다(edgeColor 한 색) */
export type SkpEdgeColorMode = 'material' | 'axis';

/** 스타일(렌더링 설정 + style.xml을 합친 값). 모르는 값은 빠진다 */
export interface SkpStyleMeta {
  name?: string;
  faceStyle?: SkpFaceStyle;
  /** X-ray(ModelTransparency) */
  xray?: boolean;
  /** 모서리 보이기(EdgeDisplayMode) */
  edges?: boolean;
  profiles?: boolean;
  /** 윤곽선 굵기(화소, SilhouetteWidth) */
  profileWidth?: number;
  backEdges?: boolean;
  background?: Rgb;
  /** 하늘·지면(켜져 있을 때만 색, 꺼져 있으면 null) */
  sky?: Rgb | null;
  ground?: Rgb | null;
  front?: Rgb;
  back?: Rgb;
  edgeColor?: Rgb;
  /**
   * 모서리 색 방식(EdgeColorMode — 레코드 7348·style.xml 1002): 'material' 재질별(모서리 재질, 없으면 감싼 인스턴스 재질, 그것도 없으면 edgeColor),
   * 'axis' 축별(그리기 축과 나란한 모서리는 축 색, 나머지는 edgeColor). 모두 같게(1)·모름이면 없다
   */
  edgeColorMode?: SkpEdgeColorMode;
  hiddenGeometry?: boolean;
  /** 552차: 숨긴 개체 보기가 따로 없던 판(2020 전)은 hiddenGeometry와 같다 */
  hiddenObjects?: boolean;
  axes?: boolean;
  texts?: boolean;
  dimensions?: boolean;
  guides?: boolean;
  sectionPlanes?: boolean;
  sectionCuts?: boolean;
  sectionFill?: boolean;
  colorByTag?: boolean;
  /** 안개 켜짐(DisplayFog)·색(FogColor, 배경 색을 쓰면 fogUseBackground)·시작·끝 거리(장면 단위, −1 = SketchUp 기본 — 모형 크기를 따름) */
  fog?: boolean;
  fogColor?: Rgb;
  fogUseBackground?: boolean;
  fogStart?: number;
  fogEnd?: number;
}

/**
 * 위치·그림자 설정(Model Info > 위치, 그림자 창 — 참조 해석기와 같은 칸). time은 그곳 시각을 UTC 초처럼 적은 것(시간대 tz를 빼면 실제 UTC).
 * north는 모형 축에서 북쪽 방향((0, 1, 0) = 북쪽 각 0). 읽지 못한 칸은 빠진다(2020 이하는 useSun이 없다 — 509차부터 나머지 깃발은 읽는다)
 */
export interface SkpShadowMeta {
  time?: number;
  city?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
  tz?: number;
  north?: Vec3;
  light?: number;
  dark?: number;
  display?: boolean;
  onFaces?: boolean;
  onGround?: boolean;
  useSun?: boolean;
}

/** 모형 위치(정보 탭): 그림자 설정의 도시·나라·위경도·시간대·북쪽과, 모형이 지리 참조를 쓰는지(GeoReference.UsesGeoReferencing) */
export interface SkpLocationMeta {
  city?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
  tz?: number;
  /** 북쪽 각(도, 초록 축에서 빨강 축 쪽으로) */
  northAngle?: number;
  georeferenced: boolean;
}

/** 그리기 축(원점은 장면 단위, 축은 단위 벡터). 기본 축이면 없다 */
export interface SkpAxesMeta {
  origin: Vec3;
  x: Vec3;
  y: Vec3;
  z: Vec3;
}

/** 장면(페이지). 각 칸은 그 장면이 그 속성을 기억할 때만 있다(use 깃발) */
export interface SkpPageMeta {
  name: string;
  description?: string;
  camera?: SkpCameraMeta;
  /** 이 장면에서 숨긴 태그 이름(숨긴 태그를 기억하는 장면만) */
  hiddenTags?: string[];
  /**
   * 이 장면에서 숨긴 태그 폴더(meta.tagFolders 차례 — 그 안쪽 폴더·태그도 숨는다, 목록에 없는 폴더는 보인다).
   * 숨긴 태그를 기억하는 장면이고 모형에 태그 폴더가 있으며 장면 기록이 폴더 목록을 가질 때만(2021+). 없으면 폴더 보임을 모른다(그대로 둔다)
   */
  hiddenFolders?: number[];
  /** 숨길 나무 노드(숨긴 개체를 기억하는 장면만). 정의 안 인스턴스 하나를 숨기면 그 정의가 놓인 모든 자리의 노드 */
  hiddenNodes?: number[];
  /**
   * 이 장면이 숨기는 맨 위 주석 묶음 k(오름차순 — 묶음 k의 문자·치수 라벨과 주석 선분 구간·끝 표시의 노드는 −2 − k, 목록에 없는 묶음은 보인다).
   * 숨긴 형상(use 깃발 0x80 — 맨 위 요소 가운데 인스턴스가 아닌 것)을 기억하는 장면이고, 모형에서는 보이는데 그런 장면이 숨기는
   * 맨 위 문자·치수·단면 평면이 있을 때만. 없으면 그 보임을 그대로 둔다
   */
  hiddenAnnotations?: number[];
  /** 활성 단면(meta.sectionPlanes 차례, 단면을 기억하는 장면만) */
  sectionPlanes?: number[];
  style?: SkpStyleMeta;
  /** 전환·지연 시간(초) */
  transition?: number;
  delay?: number;
  /** 장면 미리보기 그림의 ZIP 경로(readSkpImages의 scenes[].name과 같음) */
  thumbnail?: string;
  /** 장면 재생(슬라이드 쇼)에서 뺀 장면이면 false(넣는 장면은 칸이 없다) */
  includeInAnimation?: boolean;
  /** 이 장면이 기억하는 그림자 설정 */
  shadow?: SkpShadowMeta;
  /**
   * 이 장면이 기억하는 그리기 축(73차 — 장면 속성 "Axes Location", 원점은 장면 단위). null이면 기본 축(세계 축), 칸이 없으면 기억하지 않음.
   * 화면은 이 칸이 있는 장면을 고르면 그리기 축(줄자·각도기의 축 고정·기본 평면·축 성분)을 이것으로 바꾸고, 없는 장면은 그대로 둔다
   */
  axes?: SkpAxesMeta | null;
}

/** 태그 폴더 */
export interface SkpTagFolderMeta {
  name: string;
  visible: boolean;
  /** 부모 폴더 차례(-1 = 뿌리 바로 아래) */
  parent: number;
}

export interface SkpFontMeta {
  face: string;
  pointSize?: number;
  bold: boolean;
  italic: boolean;
  /** 세계 크기 글의 높이(장면 단위). 없으면 화면 크기(pointSize) */
  worldHeight?: number;
}

export type SkpArrowMeta = 'none' | 'slash' | 'dot' | 'closed' | 'open';

/** 문자(배치마다 하나) */
export interface SkpTextMeta {
  text: string;
  /** 붙는 점(세계). 화면 고정 글이면 없다 */
  point?: Vec3;
  /** 지시선 글의 글 자리(세계, = 붙는 점 + 지시선 벡터) */
  textPoint?: Vec3;
  leaderType: 'none' | 'view_based' | 'pushpin';
  /** 화면 고정 글: 화면 비율 0~1(왼쪽 위 원점) */
  screen?: [number, number];
  arrow?: SkpArrowMeta;
  font?: SkpFontMeta;
  color?: Rgb;
  /** 태그 이름 */
  tag: string;
  /** 요소 자신이나 감싼 인스턴스가 숨김 */
  hidden: boolean;
  /** 552차: 숨은 까닭(SkpExtraItems.hiddenWhy) — 감싼 인스턴스가 숨김이면 2, 자신까지면 3. 없으면 자신만 */
  hiddenWhy?: number;
  /** 이 글이 든 배치의 나무 노드(-1 = 모형 바로 아래, −2 − k = 모형 바로 아래이고 장면이 숨기는 주석 묶음 k — SkpPageMeta.hiddenAnnotations) */
  node: number;
}

/** 치수 글(배치마다 하나). 치수선·연장선·끝 표시는 meta.annotationItems.dimensions의 선분 묶음에 들어 있다 */
export interface SkpDimensionMeta {
  kind: 'linear' | 'radial' | 'diameter';
  /** 파일에 적힌 글(비었거나 '<>'가 들어 있으면 앱이 value로 채운다) */
  text: string;
  /** 잰 값(장면 단위: 선형은 길이, 반지름·지름은 그 길이) */
  value: number;
  /** 글 자리(세계) */
  textPoint: Vec3;
  /** 치수선 방향(세계 단위 벡터) — 글을 선에 맞춰 돌릴 때 */
  direction?: Vec3;
  alignedText?: boolean;
  /** 552차: 치수선에 맞춘 글을 선 위에 놓는다(글 자리 「위」). 없으면 선 가운데 */
  textAbove?: boolean;
  /** 553차: 치수선에 맞춘 글을 잰 것에서 먼 쪽에 놓는다(글 자리 「바깥」, 선형만 — 치수선에 수직인 세계 단위 벡터) */
  textOut?: Vec3;
  /** 553차: 반지름·지름 — 글 자리에서 치수선이 direction 반대쪽·direction 쪽으로 뻗는 길이(장면 단위). 글이 선 위에 없으면 없다. 선형은 value의 반씩 */
  lineSpan?: [number, number];
  font?: SkpFontMeta;
  color?: Rgb;
  tag: string;
  hidden: boolean;
  hiddenWhy?: number;
  /** SkpTextMeta.node와 같다 */
  node: number;
}

/** 주석 선분 묶음 하나의 화면 크기 표시(meta.annotationMarks 한 칸). 표시 n개 */
export interface SkpAnnotationMarks {
  /** 표시마다 9개(세계): 끝점 xyz, 바깥 방향 xyz(단위 — 화살이 가리키는 쪽, 넘침은 이쪽으로 긋는다), 치수 평면에서 선에 수직 xyz(단위) */
  geom: Float64Array;
  /** 표시마다 꼴: 1 빗금 · 2 점 · 3 닫힌 화살 · 4 열린 화살 · 5 연장선 넘침 */
  kind: Uint8Array;
  /** 표시마다 그 표시가 붙은 선(치수선·지시선·반지름)의 세계 길이 — 화면에서 짧은 선은 표시를 줄인다 */
  span: Float64Array;
  /** 표시마다 놓인 나무 노드(-1 = 모형에 바로, −2 − k = 장면이 숨기는 주석 묶음 k) — 숨긴 그룹·컴포넌트 안 표시는 숨긴다 */
  node: Int32Array;
}

/** 단면 평면(배치마다 하나). plane = [a, b, c, d]: a·x+b·y+c·z+d ≥ 0 쪽이 남는다(세계) */
export interface SkpSectionPlaneMeta {
  name: string;
  plane: [number, number, number, number];
  /** 그 요소 묶음의 활성 단면인지 */
  active: boolean;
  tag: string;
  hidden: boolean;
  hiddenWhy?: number;
  /** 이 단면이 든 배치의 노드(-1 = 모형 단면 = 모형 전체를 자른다). 노드 단면은 그 노드 안쪽만 자른다 */
  node: number;
  /** 단면이 든 묶음 상자의 반 대각선(장면 단위 — 기호 화살 길이의 기준, 544차부터 기호 사각형은 그 상자를 평면에 옮긴 크기). 기호 선분은 annotationItems.sectionPlanes */
  size: number;
  /** 518차: 기호 글(SketchUp 2018+ 단면 평면의 「기호」 — 2018 전 파일은 SketchUp처럼 번호). 기호 선분을 그리는 단면만, 비면 없음 */
  symbol?: string;
  /** 518차: 기호 글 자리 둘(세계 — 기호 화살 둘의 끝 너머, scene-annotations.ts sectionSymbolLabels) */
  symbolAt?: [Vec3, Vec3];
  /** 518차: 기호 글이 놓인 노드(기호 선분과 같다 — 장면이 숨기는 주석 묶음이면 −2 − k) */
  symbolNode?: number;
}

/** 주석을 그린 장면 항목 id(코어의 setItemVisible로 한꺼번에 켜고 끄기용, 묶음의 group = 태그 이름) */
export interface SkpAnnotationItems {
  /** 치수선(LineSet3d) */
  dimensions: string[];
  /** 지시선(LineSet3d) */
  leaders: string[];
  /** 보조선(LineSet3d, 점선)과 보조점(PointSet3d) */
  guides: string[];
  /** 단면 기호(LineSet3d) */
  sectionPlanes: string[];
}

/** 속성 사전 값(화면용으로 풀어 둔 글) */
export type SkpAttrValueMeta = string | number | boolean | null;
/** 사전 이름 → 열쇠 → 값 */
export type SkpAttrDictsMeta = Record<string, Record<string, SkpAttrValueMeta>>;

/** 나무 노드·정의의 더 많은 정보(meta.tree와 같은 차례) */
export interface SkpTreeInfo {
  /** 노드마다 인스턴스 GUID('' = 없음) */
  guid: string[];
  /** 노드마다 meta.attributes 차례(-1 = 없음) */
  attrs: Int32Array;
  /** 노드마다 정의 로컬 범위 크기 × 배치 변환의 축 배율(가로·세로·높이, 장면 단위 — 545차부터 바깥 그룹의 배율까지) — count×3 */
  size: Float32Array;
  /**
   * 547차: size가 어림인 노드들 — 안쪽에 비스듬히 돌려 놓은 것이 있어 그 상자의 여덟 꼭짓점으로 셌다(둥근 것은 실제보다 큼). 없으면 두 칸 모두 없다.
   * looseAxes는 노드마다 9칸: 세 벡터와 세계 점의 내적이 그 노드의 가로·세로·높이 자리(장면 단위) — 화면이 고를 때 정점으로 다시 센다(app/tree.ts nodeSize). 셀 수 없으면 0
   */
  looseNodes?: Uint32Array;
  looseAxes?: Float32Array;
  /** 노드마다 그 안쪽 전부의 보통 면 넓이 합(세계, 장면 단위² — 숨긴 노드도 tree.faces처럼 제 것을 센다) */
  area: Float64Array;
  /** 노드마다 잠김(인스턴스 깃발 0x20) */
  locked: Uint8Array;
  /** 정의마다(tree.definitionNames 차례) 설명·GUID·속성(meta.attributes 차례, -1 = 없음)·항상 카메라 보기 */
  definitionDescription: string[];
  definitionGuid: string[];
  definitionAttrs: Int32Array;
  /** 정의마다 항상 카메라 보기(동작 0x1B5D, 1 = 켜짐) */
  definitionFaceCamera?: Uint8Array;
  /** 정의마다 불러온 파일 경로('' = 없음). 경로를 가진 정의가 하나도 없으면 칸이 없다 */
  definitionPath?: string[];
  /** 정의마다 미리보기 그림의 꾸러미 안 경로('' = 없음, readSkpImages의 components[].path와 같은 글). 하나도 없으면 칸이 없다 */
  definitionThumbnail?: string[];
  /**
   * 노드마다 SketchUp 입체(닫힌 껍질이고 떠 있는 모서리·안쪽 그룹이 없음 — 뒤집힌 면은 섞여도 된다)면 부피(장면 단위³), 아니면 NaN.
   * 입체 노드가 하나도 없으면 칸이 없다
   */
  volume?: Float64Array;
  /** 558차: 노드마다 인스턴스 배치 행렬 16칸(윗단계 기준, 열 우선, 인치 — 파일 그대로). SkpOptions.placements를 켰을 때만 */
  matrix?: Float64Array;
}

/**
 * Scene3d.meta에 더하는 칸(SkpOptions에 따라). 기존 칸(version·lengthUnit·tagStats·materialStats·outline·tree·extraItems 등)은 그대로다.
 * tagStats 항목에는 visible(태그 자신의 보임)·color·folder(tagFolders 차례)·dashed(선 종류가 실선이 아님)·lineStyle이 더해진다.
 * materialStats·outline 항목에는 area(보통 면 넓이 합, 장면 단위²)가 더해진다.
 * materialStats 항목에는 재질 속성 사전이 있으면 attrs(meta.attributes 차례)가 더해진다.
 */
export interface SkpMetaExtras {
  units?: SkpUnitsMeta;
  camera?: SkpCameraMeta;
  pages?: SkpPageMeta[];
  /** 활성 장면(pages 차례) */
  activePage?: number;
  /** 모형 스타일 */
  style?: SkpStyleMeta;
  tagFolders?: SkpTagFolderMeta[];
  modelName?: string;
  modelDescription?: string;
  texts?: SkpTextMeta[];
  dimensions?: SkpDimensionMeta[];
  sectionPlanes?: SkpSectionPlaneMeta[];
  annotationItems?: SkpAnnotationItems;
  /**
   * 주석 선분 묶음(annotationItems의 선분 묶음 id)마다 나무 노드 구간: 선분 차례 start[k]부터 다음 구간 전까지가 노드 node[k](-1 = 모형에 바로,
   * −2 − k = 모형에 바로 놓였고 장면이 숨기는 주석 묶음 k) 안의 주석. 나무(outline)가 있고 그룹·컴포넌트 안에 주석이 있거나, 장면이 숨기는 주석 묶음이 있을 때만.
   * 화면은 숨긴 노드의 구간을 숨긴다(문자·치수 라벨과 같게)
   */
  annotationRuns?: Record<string, { start: Uint32Array; node: Int32Array }>;
  /**
   * 치수·지시선 선분 묶음(annotationItems의 id)마다 화면 크기로 그릴 끝 표시(화살·빗금·점)와 연장선 넘침. 선분 묶음에는 선만 있고,
   * 화면은 이 표시를 그 묶음이 보일 때(같은 태그·숨김·노드·단면) 덧그림 층에 같은 화소 크기로 그린다(확대·축소해도 크기가 그대로)
   */
  annotationMarks?: Record<string, SkpAnnotationMarks>;
  /**
   * 그물마다(scene.meshes 차례) 면 경계: 면 k의 삼각형은 [runs[k], runs[k + 1])(마지막 면은 그물 끝까지).
   * 해석기가 면마다 삼각형을 이어 붙이므로 고른 삼각형(Pick3d.raw)이 든 SketchUp 면 하나를 구간으로 찾는다
   */
  faceRuns?: Uint32Array[];
  /**
   * 모서리 묶음마다(scene.lines 차례) 선분의 놓인 곡선 번호(-1 = 곡선 아님, 같은 수 = 같은 곡선의 한 배치). 곡선이 없는 묶음·주석은 null.
   * 546차: 홀수면 원·호(호 자료가 있고 다각형 도구가 아닌 것), 짝수면 다각형·자유 곡선
   */
  segmentCurves?: (Int32Array | null)[];
  /**
   * 모형 모서리 묶음(skp-edges-*·skp-reveal-edges-*)이 정점 색(LineSet3d.colors)으로 띤 모서리 색 방식(SketchUp "모서리 색: 재질별·축별").
   * 모형 스타일이 그 방식이거나(아니면) 스타일을 쓰는 장면이 그 방식일 때만. 화면은 지금 스타일이 모두 같게면 묶음 색(color) 한 색으로 덮는다
   */
  edgeColoring?: SkpEdgeColorMode;
  /** 불러온 분류 체계 이름(정보 탭 — SketchUp Model Info > 분류, 예: IFC 2x3). 2021+만 */
  classifications?: string[];
  /** 위치(정보 탭)·그림자 설정·그리기 축 */
  location?: SkpLocationMeta;
  shadow?: SkpShadowMeta;
  axes?: SkpAxesMeta;
  /** Model Info > Animation: 장면 재생을 되풀이할지(loop) */
  animation?: { loop?: boolean };
  /**
   * 모형에서 숨겼지만 어떤 장면(숨긴 개체를 기억하는)에서는 보이는 인스턴스: 나무 노드마다 그 안쪽을 보통 색으로 그린 항목 id.
   * 화면은 처음에 숨기고, 그 노드를 숨기지 않는 장면을 고르면 보인다(숨긴 형상 보기의 반투명 그물과는 따로).
   * 516차부터 항목은 노드마다 따로가 아니라 (태그, 재질) 묶음이라 여러 노드가 같은 id를 함께 쓰고, 항목 안 노드 몫은 나무 구간(tree.runItem·runStart·runNode)이다
   */
  revealItems?: { node: number; ids: string[] }[];
  /** 546차: revealItems의 그물 가운데 앞과 다른 재질을 뒷면에 칠한 것: 그물 id → 뒷면 재질 이름(선택 탭 「뒷면 재질」 — 앞면은 그물 이름에). 547차: 숨긴 형상(skp-hidden-*)의 그물도 */
  revealBacks?: Record<string, string>;
  /** 속성 사전 모음(같은 것은 한 번만): 모형 속성은 modelAttrs 차례, 재질 속성은 materialStats[].attrs 차례(모형·나무·정의 뒤에 더한다) */
  attributes?: SkpAttrDictsMeta[];
  modelAttrs?: number;
  treeInfo?: SkpTreeInfo;
}
