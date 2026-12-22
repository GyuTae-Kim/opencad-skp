/**
 * 중간 모형(SkpModel)의 뿌리 절 → 화면용 meta 꼴(src/meta.ts) 바꾸기. 순수 함수만 둔다(시험하기 좋게).
 *
 * - 단위: UnitsOptions/LengthUnit → 장면 단위와 인치에서의 배율(unitsFor).
 * - 카메라: 위치·평행 투영 높이는 인치 → 장면 단위(× scale), 위 벡터·시야각(도)·종횡비는 그대로(cameraMeta).
 * - 장면: use 깃발(0x1 카메라, 0x2 스타일, 0x4 그림자, 0x20 숨긴 태그, 0x40 단면, 0x80 숨긴 형상, 0x100 숨긴 개체)이 켜진 것만 그 칸을 적는다(pagesMeta —
 *   숨긴 형상은 장면 만들기가 정한 맨 위 주석 묶음으로).
 * - 위치·그림자·그리기 축: 그림자 설정(0204·CShadowInfo)과 모형 속성 GeoReference → 위치(locationMeta), 축 원점은 장면 단위(axesMeta).
 *   숨긴 개체 목록은 영구 번호라 나무 노드로 바꾼다: 정의 안 인스턴스 하나의 번호는 그 정의가 놓인 모든 자리의 노드가 된다.
 *   활성 단면 번호는 meta.sectionPlanes 차례(배치마다 하나)로 바꾼다.
 * - 속성 사전: 형 있는 값을 화면에 보일 글·수로 푼다(attrDictsMeta).
 * 형식 지식은 비공개 참조 해석기(SketchUp C API를 비교 기준으로 맞춘 해석기)의 뿌리 절 해석에서 옮겼다.
 */
import type { Scene3d } from 'opencad-viewer3d/types';
import type { SkpAttrDictsMeta, SkpAttrValueMeta, SkpAxesMeta, SkpCameraMeta, SkpEdgeColorMode, SkpLocationMeta, SkpPageMeta, SkpShadowMeta, SkpStyleMeta, Vec3 } from './meta';
import { pointOk, type SkpAttr, type SkpAttrDicts, type SkpAxes, type SkpCamera, type SkpModel, type SkpRenderingRaw, type SkpShadowInfo } from './model';
import { resolveStyle } from './styles';
import { attrLengthText, attrNumberText, DEFAULT_UNITS, type UnitsDisplay } from './app/units';

/** 장면 use 깃발 */
export const PAGE_USE_CAMERA = 0x001;
export const PAGE_USE_STYLE = 0x002;
export const PAGE_USE_HIDDEN_TAGS = 0x020;
export const PAGE_USE_SECTIONS = 0x040;
/** 숨긴 형상: 맨 위(모형에 바로 놓인) 요소 가운데 인스턴스가 아닌 것의 보임(공개 Ruby API Page#hidden_entities) */
export const PAGE_USE_HIDDEN_GEOMETRY = 0x080;
export const PAGE_USE_HIDDEN_OBJECTS = 0x100;
export const PAGE_USE_SHADOW = 0x004;
/** 그리기 축(SketchUp 장면 속성 "Axes Location" — 공개 Ruby API Page#use_axes?, C API FLAG_USE_AXES) */
export const PAGE_USE_AXES = 0x008;

/** 위치·그림자 설정 → meta(그대로 옮기고 북쪽은 사본) */
export function shadowMeta(s: SkpShadowInfo): SkpShadowMeta {
  const out: SkpShadowMeta = { ...s };
  if (s.north) out.north = [s.north[0], s.north[1], s.north[2]];
  return out;
}

/** 북쪽 방향 → 북쪽 각(도, +Y에서 +X 쪽으로 0~360). 수평 성분이 없으면 undefined */
export function northAngleOf(north: readonly number[] | undefined): number | undefined {
  if (!north || !(Math.hypot(north[0]!, north[1]!) > 1e-12)) return undefined;
  const a = (Math.atan2(north[0]!, north[1]!) * 180) / Math.PI;
  return Math.round(((a % 360) + 360) % 360 * 1e6) / 1e6;
}

/**
 * 모형 위치: 그림자 설정의 도시·나라·위경도·시간대·북쪽 각과 지리 참조 여부(모형 속성 GeoReference.UsesGeoReferencing).
 * 2020 이하는 GeoReference 사전에 위경도가 있으면 그 값(참조 해석기와 같다). 아무 칸도 없으면 undefined
 */
export function locationMeta(model: Pick<SkpModel, 'shadowInfo' | 'properties'> & { root?: Pick<SkpModel['root'], 'attrs'> }): SkpLocationMeta | undefined {
  const s = model.shadowInfo;
  // GeoReference 사전은 모형 속성 절에 있거나(2021+) 뿌리 요소 묶음 머리 사전에 있다(meta.attributes의 모형 속성은 둘을 합친 것)
  const geo = model.properties?.['GeoReference'] ?? model.root?.attrs?.['GeoReference'];
  const uses = geo?.['UsesGeoReferencing'] === true;
  if (!s && !uses) return undefined;
  const out: SkpLocationMeta = { georeferenced: uses };
  if (s?.city) out.city = s.city;
  if (s?.country) out.country = s.country;
  // 지리 참조를 쓰는 모형이면 GeoReference의 위경도(2020 이하 참조 해석기와 같다), 아니면 그림자 설정의 위경도(GeoReference에는 기본값이 남아 있을 수 있다)
  const lat = uses && typeof geo?.['Latitude'] === 'number' ? (geo['Latitude'] as number) : s?.latitude;
  const lon = uses && typeof geo?.['Longitude'] === 'number' ? (geo['Longitude'] as number) : s?.longitude;
  if (lat !== undefined && Number.isFinite(lat) && Math.abs(lat) <= 90) out.latitude = lat;
  if (lon !== undefined && Number.isFinite(lon) && Math.abs(lon) <= 360) out.longitude = lon;
  if (s?.tz !== undefined && Number.isFinite(s.tz)) out.tz = s.tz;
  const na = northAngleOf(s?.north);
  if (na !== undefined) out.northAngle = na;
  return out;
}

/** 그리기 축 → meta(원점은 장면 단위) */
export function axesMeta(a: SkpAxes | undefined, scale: number): SkpAxesMeta | undefined {
  if (!a) return undefined;
  return { origin: [a.origin[0] * scale, a.origin[1] * scale, a.origin[2] * scale], x: [...a.x], y: [...a.y], z: [...a.z] };
}

/** UnitsOptions/LengthUnit(0 인치, 1 피트, 2 mm, 3 cm, 4 m, 5 야드) → 장면 단위와 인치에서의 배율, 옛 meta.lengthUnit 글 */
export function unitsFor(lengthUnit: number | undefined): { units: Scene3d['units']; scale: number; label: string } {
  switch (lengthUnit) {
    case 2:
      return { units: 'mm', scale: 25.4, label: 'mm' };
    case 3:
      return { units: 'mm', scale: 25.4, label: 'cm' };
    case 4:
      return { units: 'm', scale: 0.0254, label: 'm' };
    case 1:
      return { units: 'inch', scale: 1, label: 'ft' };
    case 5:
      // 장면 단위에 야드가 없어 피트처럼 인치 장면으로 두고 표시만 야드로 한다
      return { units: 'inch', scale: 1, label: 'yd' };
    default:
      return { units: 'inch', scale: 1, label: 'inch' };
  }
}

/**
 * 세 칸이 모두 그릴 수 있는 좌표인지(model.ts pointOk — 388차부터, 전에는 유한만. 상한은 388차 2^64, 395차부터 코어 좌표 한도 ÷ 25.4 ≈ 3.94e13:
 * 장면 카메라 눈이 그 사이 값이면 그 장면을 고를 때 모형을 못 봤다)
 */
const point3 = (v: readonly number[] | undefined): v is Vec3 => !!v && v.length >= 3 && pointOk(v[0]!, v[1]!, v[2]!);
/** 평행 높이·종횡비가 그릴 수 있는 값인지(2^-64 ~ 2^64 — 388차, 전에는 유한한 양수) */
const sizeOk = (v: number): boolean => v >= 2 ** -64 && v <= 2 ** 64;

/**
 * 위 벡터가 시선(눈 − 목표)과 나란한지(420차) — 사이각의 사인이 1e-9 이하면 위가 화면 위를 정하지 못한다
 * (app/scenecam.ts가 굴림 0·위에서 본 보기의 yaw 기본으로 그려 위 [0,0,1]과 같은 보기 — 파일의 위를 잃음). 파일 값끼리 견준다(배율과 무관)
 */
function upAlongSight(up: Vec3, d: readonly number[]): boolean {
  const x = up[1] * d[2]! - up[2] * d[1]!;
  const y = up[2] * d[0]! - up[0] * d[2]!;
  const z = up[0] * d[1]! - up[1] * d[0]!;
  return Math.hypot(x, y, z) <= 1e-9 * Math.hypot(up[0], up[1], up[2]) * Math.hypot(d[0]!, d[1]!, d[2]!);
}

/**
 * 모형·장면 카메라 → 장면 좌표 카메라. 눈 = 목표이거나 비유한이면 없음.
 * onLostUp(418차): 남긴 카메라의 위 벡터가 있는데 그릴 수 없어 기본 [0,0,1]로 바꿀 때 부른다 — 부른 쪽이 알린다
 * (420차부터 시선과 나란한 위도 — 보기를 정하지 못해 기본 위와 같은 보기)
 */
export function cameraMeta(c: SkpCamera | undefined, scale: number, onLostUp?: () => void): SkpCameraMeta | undefined {
  // 388차(값 칸 셈 — 카메라): 눈·대상·위가 나올 수 없는 값(유한하지 않거나 2^64 인치 넘음 — model.ts pointOk)이면 깨진 카메라·위와 같다
  // (1e300 × 배율이 화면 거리·대상점을 Float32 밖으로 — 그림이 사라짐), 평행 높이·종횡비는 2^-64 ~ 2^64 밖이면 없는 것과 같다(아주 작은 높이는 화면을 한 점으로)
  if (!c || !point3(c.eye) || !point3(c.target) || !(Number.isFinite(scale) && scale !== 0)) return undefined;
  const eye: Vec3 = [c.eye[0] * scale, c.eye[1] * scale, c.eye[2] * scale];
  const target: Vec3 = [c.target[0] * scale, c.target[1] * scale, c.target[2] * scale];
  // 389차(값 칸 셈 — 2020 이하 장면 카메라 눈 1e-300): 눈–대상 거리·위 길이도 평행 높이와 같은 아래 한도(2^-64 인치) — 0보다 크기만 하면
  // 1e-300 거리가 Float32에서 0이 되어 화면 행렬이 NaN(그림이 사라짐). 거리는 눈 = 목표처럼 카메라 없음, 위는 기본
  if (!(Math.hypot(c.eye[0] - c.target[0], c.eye[1] - c.target[1], c.eye[2] - c.target[2]) >= 2 ** -64)) return undefined;
  if (!(Math.hypot(eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]) > 0)) return undefined;
  // 420차: 시선과 나란한 위(사인 ≤ 1e-9)도 쓸 수 없는 위와 같다 — 그리는 보기가 기본 위와 같으니 같은 길로 알린다
  const upOk = point3(c.up) && Math.hypot(c.up[0], c.up[1], c.up[2]) >= 2 ** -64 && !upAlongSight(c.up, [c.eye[0] - c.target[0], c.eye[1] - c.target[1], c.eye[2] - c.target[2]]);
  // 418차: 위를 [0,0,1]로 바꾸면 굴린 보기·내려다본 보기가 다르게 기울어 보인다 — 그리되 말없이 두지 않는다(칸이 아예 없으면 그대로)
  if (!upOk && c.up) onLostUp?.();
  const up: Vec3 = upOk ? [c.up[0], c.up[1], c.up[2]] : [0, 0, 1];
  const out: SkpCameraMeta = { eye, target, up, perspective: c.perspective !== false };
  if (out.perspective) {
    if (c.fov !== undefined && Number.isFinite(c.fov) && c.fov > 0 && c.fov < 180) out.fovY = c.fov;
  } else if (c.height !== undefined && sizeOk(c.height)) out.height = c.height * Math.abs(scale);
  if (c.aspect !== undefined && sizeOk(c.aspect)) {
    out.aspect = c.aspect;
    // 554차: 종횡비를 고정한 카메라의 시야각은 가로로 잰 것이다. 공개 Ruby API Camera#fov_is_height?는 시야각을 세로로 재는지 가로로 재는지 알려 준다고 적고,
    // SketchUp이 공개한 Ruby API 시험(testup-2 TC_Sketchup_Camera.rb)은 종횡비 0이면 참·3이면 거짓이다(README "개발"의 554차). 전에는 그대로 세로로 써
    // 2.35:1로 고정한 60° 장면이 가로 94°로 열려 모형이 훨씬 작고 멀어 보였다
    if (out.fovY !== undefined) {
      const v = (360 / Math.PI) * Math.atan(Math.tan((out.fovY * Math.PI) / 360) / c.aspect);
      if (v > 0 && v < 180) out.fovY = v;
    }
  }
  if (c.twoPoint) out.twoPoint = true;
  return out;
}

/** 렌더링 레코드 + 꾸러미 style.xml 모음(폴더 = 스타일 이름) → 화면용 스타일. 레코드도 스타일 글도 없거나 빈 결과면 없음 */
export function styleFor(raw: SkpRenderingRaw | undefined, styles: ReadonlyMap<string, Map<number, string>> | undefined, scale = 1): SkpStyleMeta | undefined {
  const items = raw?.styleName !== undefined ? styles?.get(raw.styleName) : undefined;
  if (!raw && !items) return undefined;
  const s = resolveStyle(raw, items, scale);
  return s && typeof s === 'object' && Object.keys(s).length ? s : undefined;
}

/**
 * 모서리 묶음에 정점 색으로 칠할 모서리 색 방식: 모형 스타일이 재질별·축별이면 그것, 아니면 스타일을 쓰는 첫 장면의 것(없으면 없음 — 모두 같게).
 * 장면마다 방식이 다르면 화면은 이 방식의 정점 색과 한 색(모두 같게) 사이만 바꾼다
 */
export function edgeColoringFor(
  model: Pick<SkpModel, 'pages'>,
  modelStyle: SkpStyleMeta | undefined,
  styles: ReadonlyMap<string, Map<number, string>> | undefined,
  scale = 1,
): SkpEdgeColorMode | undefined {
  if (modelStyle?.edgeColorMode) return modelStyle.edgeColorMode;
  for (const p of model.pages ?? []) {
    if (!(Number.isFinite(p.flags) && p.flags & PAGE_USE_STYLE)) continue;
    const m = styleFor(p.rendering, styles, scale)?.edgeColorMode;
    if (m) return m;
  }
  return undefined;
}

export interface PagesContext {
  /** 꾸러미의 styles/<폴더>/style.xml을 푼 것(폴더 이름 → 항목) */
  styles?: ReadonlyMap<string, Map<number, string>>;
  /** 나무 노드마다 인스턴스 영구 번호(없으면 undefined) — 없으면 장면의 숨긴 개체를 노드로 바꾸지 않는다 */
  nodePids?: readonly (number | undefined)[];
  /** meta.sectionPlanes 차례마다 단면 영구 번호 */
  sectionPids?: readonly (number | undefined)[];
  /** 장면 차례마다 그 장면이 숨기는 맨 위 주석 묶음(숨긴 형상을 기억하지 않는 장면은 undefined — 장면 만들기가 정한다) */
  hiddenAnnotations?: readonly (readonly number[] | undefined)[];
  /** 417차: 카메라를 기억하는 장면의 읽힌 카메라를 그릴 수 없어(cameraMeta) 버릴 때마다 부른다 — 부른 쪽이 알린다 */
  onLostCamera?: () => void;
  /** 418차: 카메라를 기억하는 장면의 위 벡터를 그릴 수 없어(cameraMeta) 기본 [0,0,1]로 바꿀 때마다 부른다 — 부른 쪽이 알린다 */
  onLostUp?: () => void;
}

/** 전환·지연 시간(초)으로 쓸 수 있는 값(0 이상)만 그대로 — 539차부터 길이로 자르지 않는다(전에는 전환 60초·지연 3,600초) */
const timeOf = (v: number | undefined): number | undefined => (v !== undefined && Number.isFinite(v) && v >= 0 ? v : undefined);

/** 번호 → 그 번호를 가진 차례들 */
function indexByPid(pids: readonly (number | undefined)[] | undefined): Map<number, number[]> | null {
  if (!pids) return null;
  const map = new Map<number, number[]>();
  for (let i = 0; i < pids.length; i++) {
    const p = pids[i];
    if (p === undefined) continue;
    const list = map.get(p);
    if (list) list.push(i);
    else map.set(p, [i]);
  }
  return map;
}

/** 장면 목록 → 화면용 장면(장면 좌표). 장면이 없으면 빈 목록 */
export function pagesMeta(model: SkpModel, scale: number, ctx: PagesContext = {}): { pages: SkpPageMeta[]; activePage?: number } {
  const src = model.pages ?? [];
  const nodesOf = indexByPid(ctx.nodePids);
  const sectionsOf = indexByPid(ctx.sectionPids);
  const pages: SkpPageMeta[] = [];
  for (const p of src) {
    const flags = Number.isFinite(p.flags) ? p.flags : 0;
    const out: SkpPageMeta = { name: typeof p.name === 'string' ? p.name : '' };
    if (p.description) out.description = p.description;
    if (flags & PAGE_USE_CAMERA) {
      const cam = cameraMeta(p.camera, scale, ctx.onLostUp);
      if (cam) out.camera = cam;
      // 417차: 파일 칸으로는 읽힌 카메라(유한 · 눈 ≠ 목표)를 그릴 수 없는 값이라 버리면 장면 탭이 보기를 바꾸지 않는다 — 말없이 두지 않는다
      else if (p.camera) ctx.onLostCamera?.();
    }
    if (flags & PAGE_USE_STYLE) {
      const st = styleFor(p.rendering, ctx.styles, scale);
      if (st) out.style = st;
    }
    if (flags & PAGE_USE_HIDDEN_TAGS && model.tags) {
      const names: string[] = [];
      for (const i of p.hiddenTags ?? []) {
        const t = model.tags[i];
        if (t && !names.includes(t.name)) names.push(t.name);
      }
      out.hiddenTags = names;
    }
    const folderCount = model.tagFolders?.length ?? 0;
    if (flags & PAGE_USE_HIDDEN_TAGS && folderCount && p.hiddenFolders)
      out.hiddenFolders = [...new Set(p.hiddenFolders.filter((i) => Number.isInteger(i) && i >= 0 && i < folderCount))].sort((a, b) => a - b);
    if (flags & PAGE_USE_SECTIONS && sectionsOf) {
      const set = new Set<number>();
      for (const id of p.sectionIds ?? []) for (const k of sectionsOf.get(id) ?? []) set.add(k);
      out.sectionPlanes = [...set].sort((a, b) => a - b);
    }
    if (flags & PAGE_USE_HIDDEN_OBJECTS && nodesOf) {
      const set = new Set<number>();
      for (const id of p.hiddenIds ?? []) for (const k of nodesOf.get(id) ?? []) set.add(k);
      out.hiddenNodes = [...set].sort((a, b) => a - b);
    }
    const annotations = ctx.hiddenAnnotations?.[pages.length];
    if (annotations) out.hiddenAnnotations = [...annotations];
    // 장면 값이 없으면 모형 기본(Model Info > Animation). 장면 전환을 끈 모형은 0초
    const anim = model.animation;
    const tr = anim?.showTransition === false ? 0 : (timeOf(p.transition) ?? timeOf(anim?.transitionTime));
    if (tr !== undefined) out.transition = tr;
    const dl = timeOf(p.delay) ?? timeOf(anim?.sceneDelay);
    if (dl !== undefined) out.delay = dl;
    if (p.thumbnail) out.thumbnail = p.thumbnail;
    // 장면 재생(슬라이드 쇼)에서 뺀 장면만 적는다
    if (p.includeInAnimation === false) out.includeInAnimation = false;
    if (flags & PAGE_USE_SHADOW && p.shadowInfo) out.shadow = shadowMeta(p.shadowInfo);
    // 73차: 장면이 기억하는 그리기 축(원점은 장면 단위, 기본 축이면 null — 화면은 그 장면을 고르면 그리기 축을 이것으로 바꾼다)
    if (flags & PAGE_USE_AXES && p.axes !== undefined) out.axes = p.axes ? axesMeta(p.axes, scale)! : null;
    pages.push(out);
  }
  const res: { pages: SkpPageMeta[]; activePage?: number } = { pages };
  const a = model.activePage;
  if (a !== undefined && Number.isInteger(a) && a >= 0 && a < pages.length) res.activePage = a;
  return res;
}

// 531차: 점·벡터 성분과 목록 안의 수는 선택 탭이 홀로 있는 수에 쓰는 꼴과 같다(attrNumberText — 전에는 점은 1e-9 반올림, 목록은 날 String이라
// 같은 값이 「0.3」·「[0.30000000000000004]」로 갈렸다)
const triple = (v: readonly number[], text: (n: number) => string): string => `(${text(v[0]!)}, ${text(v[1]!)}, ${text(v[2]!)})`;

/** 550차: 길이(인치) → 모형 단위 글. 수가 아닌 점 성분은 그 글(NaN) */
const lengthText = (inch: number, units: UnitsDisplay): string => (Number.isFinite(inch) ? attrLengthText(inch * 25.4, units) : String(inch));

/**
 * 형 있는 값 하나 → 화면용 값. 길이·점은 모형 단위 글로(550차 — 전에는 장면 단위로 바꾼 수만이라 단위를 알 수 없었다. 점 성분도 길이: Ruby API Point3d#x),
 * 색은 rgba 글, 시각은 ISO 글(UTC)
 */
export function attrValueMeta(v: SkpAttr, units: UnitsDisplay = DEFAULT_UNITS, depth = 0): SkpAttrValueMeta {
  if (v === null || typeof v === 'boolean' || typeof v === 'string') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? v : String(v);
  if (Array.isArray(v)) {
    // 512차: 원소 수·깊이로 자르지 않는다(전에는 256개 뒤 「, …」·9겹부터 「[…]」라 선택 탭에서도 볼 길이 없었다 — 사용자 원칙). 깊이는 해석기 한도(32겹 —
    // vffcommon.ts·mfcstate.ts·materials.ts)라 해석기가 낸 값은 닿지 않는다(직접 부른 값의 막음만). 긴 글은 해석 워커가 떼어 「전체 값 보기」로(47·146차)
    if (depth > 32) return '[…]';
    return `[${v
      .map((x) => {
        const s = attrValueMeta(x, units, depth + 1);
        // 531차: 따옴표는 글 값에만(전에는 수가 아닌 수 NaN·Infinity도 글로 바뀐 뒤 「"NaN"」 — 홀로는 「NaN」)
        return typeof x === 'string' ? JSON.stringify(s) : typeof s === 'number' ? attrNumberText(s) : String(s);
      })
      .join(', ')}]`;
  }
  if (typeof v !== 'object') return null;
  switch (v.kind) {
    case 'color':
      return `rgba(${v.rgba.join(', ')})`;
    case 'time': {
      const d = new Date(v.epoch * 1000);
      return Number.isFinite(d.getTime()) ? d.toISOString().replace(/\.000Z$/, 'Z') : String(v.epoch);
    }
    case 'length':
      return Number.isFinite(v.inch) ? lengthText(v.inch, units) : null;
    case 'point':
      return triple(v.xyz, (n) => lengthText(n, units));
    case 'vector':
      return triple(v.xyz, attrNumberText);
    default:
      return null;
  }
}

/** 속성 사전에 넣기(__proto__ 같은 이름도 제 칸으로 — 350차: 해석기가 put으로 지킨 칸을 화면용으로 옮길 때 잃었다) */
function put<T>(o: Record<string, T>, k: string, v: T): void {
  Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });
}

/** 속성 사전들 → 화면용(사전 이름 → 열쇠 → 값) */
export function attrDictsMeta(d: SkpAttrDicts, units?: UnitsDisplay): SkpAttrDictsMeta {
  const out: SkpAttrDictsMeta = {};
  for (const [name, dict] of Object.entries(d)) {
    if (!dict || typeof dict !== 'object') continue;
    const o: Record<string, SkpAttrValueMeta> = {};
    for (const [k, v] of Object.entries(dict)) put(o, k, attrValueMeta(v, units));
    put(out, name, o);
  }
  return out;
}

/** 속성 사전 모음(같은 내용은 한 번만) — meta.attributes와 그 차례 */
export class AttrPool {
  readonly list: SkpAttrDictsMeta[] = [];
  private readonly byKey = new Map<string, number>();
  private readonly byRef = new WeakMap<object, number>();
  constructor(private readonly units?: UnitsDisplay) {}
  /** 사전들의 차례(없거나 비었으면 -1) */
  add(d: SkpAttrDicts | undefined): number {
    if (!d || typeof d !== 'object') return -1;
    const known = this.byRef.get(d);
    if (known !== undefined) return known;
    const m = attrDictsMeta(d, this.units);
    if (!Object.keys(m).length) {
      this.byRef.set(d, -1);
      return -1;
    }
    const key = JSON.stringify(m);
    let i = this.byKey.get(key);
    if (i === undefined) {
      i = this.list.length;
      this.list.push(m);
      this.byKey.set(key, i);
    }
    this.byRef.set(d, i);
    return i;
  }
}
