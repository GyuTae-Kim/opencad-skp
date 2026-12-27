/**
 * SKP 중간 모형 → Scene3d. 그룹·컴포넌트 인스턴스를 변환을 곱해 펼치고(세계 좌표),
 * 면(바깥 고리 + 구멍)은 평면 법선의 가장 큰 축을 버린 2D 투영으로 earcut 삼각화한다.
 * 그물은 (태그, 재질)마다 하나로 모으고, 모서리는 태그마다 LineSet3d 하나로 모은다.
 *
 * outline 선택을 켜면 화면이 그룹·컴포넌트를 하나씩 고르고 강조·숨기기할 수 있게 한다.
 *   - 나무(meta.tree): 인스턴스 배치마다 노드 하나. 넓이 우선으로 단계를 내려가며 노드 한도(MAX_TREE_NODES)까지 넣는다.
 *   - 나누기: 그리기 호출 수가 터지지 않게, 항목 수 어림이 한도(MAX_SPLIT_ITEMS) 안인 가장 깊은 단계(splitDepth)까지만
 *     노드마다 그물·모서리를 따로 모은다. 그보다 깊은 노드는 그 단계 조상의 그물에 함께 들어간다.
 *     모형 바로 아래 단계(1)는 예전처럼 늘 나눈다(윗단계가 MAX_OUTLINE_ENTRIES를 넘으면 나누지 않는다).
 *     숨긴 인스턴스(와 안쪽)는 나누지 않는다(517차 — 숨긴 형상 묶음이 개체 수만큼 생기지 않게, 노드 몫은 구간으로).
 *   - 구간(runs): 펼치기는 깊이 우선이라 한 노드의 안쪽 전부가 각 그물·모서리 묶음 안에서 이어진 구간이 된다.
 *     덧붙일 때마다 (항목, 시작 삼각형·선분, 노드)를 적어 두면, 화면이 고른 삼각형에서 가장 안쪽 노드를 찾고
 *     나누지 않은 깊은 노드도 그 구간으로 강조·맞춰 보기할 수 있다.
 * extras 선택을 켜면 부드러운·매끈한 모서리와 숨긴 형상(숨긴 면·모서리·인스턴스)을 따로 묶어 낸다(화면에서 켜고 끄기용).
 *
 * smooth 선택을 켜면 매끈한 모서리(0x10)로 이어진 면의 꼭짓점 법선을 평균해 Mesh3d.normals로 낸다(scene-smooth.ts).
 *   인스턴스 변환은 역전치(여인수 행렬)로 곱하고, 이어 칠한 면이 든 그물만 법선을 갖는다(나머지는 예전처럼 평면 음영).
 *
 * 주석(문자·치수·보조선·단면)도 배치마다 변환을 곱해 모은다: 선분은 종류·태그마다 LineSet3d(장면 범위에는 넣지 않는다),
 * 보조점은 PointSet3d, 글·잰 값·단면 평면은 meta(texts·dimensions·sectionPlanes, src/meta.ts 꼴)로 낸다.
 * 숨긴 주석(깃발·감싼 숨긴 인스턴스)은 meta에 hidden: true로 넣고, 선분은 extras일 때만 따로 묶어 extraItems.hidden에도 적는다.
 *
 * 재질 물려받기(SketchUp 화면과 같게 잡은 규칙, 앞·뒤 따로): 앞면은 면 앞 재질 → 감싼 인스턴스 재질(안쪽부터) → 기본색(스타일 앞면 색),
 *   뒷면은 면 뒤 재질 → 감싼 인스턴스 재질 → 스타일 뒷면 색. 뒷면이 앞면과 다르면 그물에 backColor(뒷면 무늬면 backTexture·backUvs)를 단다.
 *   삼각형은 면 법선 쪽에서 반시계로 감는다(거울상 배치도 바로잡는다 — 코어가 시계 방향으로 보이는 쪽을 뒷면으로 칠한다).
 * 태그 물려받기: 요소 태그가 없거나 기본 태그면 감싼 인스턴스의 태그를 따른다.
 *
 * 무늬(textures 선택): 칠하는 재질이 무늬 재질이면 그물에 무늬 좌표(uvs)와 무늬 id를 둔다(projection.ts).
 *   - 면 자기 재질(앞, 또는 물려받을 것이 없어 뒤)로 칠하면 그쪽에 저장된 투영(없으면 기본 투영)과 그 재질의 무늬 크기.
 *   - 인스턴스 재질을 물려받아 칠하면 기본 투영(정의 원점·면 평면 틀)과 물려받은 재질의 무늬 크기 — 정의마다 평면 좌표(인치)를
 *     한 번 구해 두고 배치마다 무늬 크기로 나눈다. 무늬 좌표는 정의 좌표로 구하므로 인스턴스를 늘리면 무늬도 함께 늘어난다.
 *   - 원근 무늬(면 위에서 q가 바뀌는 투영)가 하나라도 든 그물은 (u·q, v·q, q) 3값, 아니면 (u, v) 2값.
 */

import earcut from 'earcut';
import type { Box3, LineSet3d, Mesh3d, PointSet3d, Rgba } from 'opencad-viewer3d/types';
import {
  FLAG_HIDDEN,
  FLAG_LOCKED,
  FLAG_SOFT_SMOOTH,
  pointOk,
  type SkpDefinition,
  type SkpEntities,
  type SkpInstance,
  type SkpModel,
  type SkpTag,
} from './model';
import type { SkpMaterialInfo } from './materials';
import type {
  Rgb,
  SkpAnnotationItems,
  SkpAnnotationMarks,
  SkpAttrDictsMeta,
  SkpDimensionMeta,
  SkpEdgeColorMode,
  SkpFontMeta,
  SkpSectionPlaneMeta,
  SkpTextMeta,
  SkpTreeInfo,
  Vec3,
} from './meta';
import * as A from './scene-annotations';
import { AttrPool, PAGE_USE_HIDDEN_GEOMETRY, PAGE_USE_HIDDEN_OBJECTS, unitsFor } from './scene-meta';
import { readUnits } from './app/units';
import { cornerNormals, faceUnitNormal } from './scene-smooth';
import { emptyEdges, emptyFaces, emptyPoints, MAP_STRIDE, opt, type SkpFaces } from './entities';
import { F32, F64, I32, U32, freeTyped } from './grow';
// 세 값의 길이 — Math.hypot과 비트까지 같은 셈을 인자 배열 없이(51차 앱 사본 → 54차 코어 0.51.0 hypot3)
import { hypot3 } from 'opencad-viewer3d/math';
import { applyFaceUvqAt, faceUvqInto, planeAxesInto } from './projection';
import { solidInfo, type SolidInfo } from './solid';

export const DEFAULT_FACE_COLOR: Rgba = [0.82, 0.82, 0.8, 1];
export const EDGE_COLOR: Rgba = [0.12, 0.12, 0.12, 1];
/** 모서리 색 "축별"의 빨강 X·초록 Y·파랑 Z(앱 측정 도구의 축 색과 같은 값) */
export const AXIS_EDGE_COLORS: readonly Rgba[] = [
  [212 / 255, 32 / 255, 32 / 255, 1],
  [26 / 255, 158 / 255, 51 / 255, 1],
  [32 / 255, 80 / 255, 220 / 255, 1],
];
/** 축별: 모서리와 축 사잇각의 사인² 한도(사인 1e-4 — 약 0.006°) 안이면 그 축과 나란하다 */
export const AXIS_PARALLEL_SIN2 = 1e-8;
/** 부드러운·매끈한 모서리 색(extras) — 보통 모서리보다 옅게 */
export const SOFT_EDGE_COLOR: Rgba = [0.52, 0.52, 0.52, 1];
/** 숨긴 모서리 색(extras, 점선으로 그린다) */
export const HIDDEN_EDGE_COLOR: Rgba = [0.45, 0.45, 0.52, 1];
/** 숨긴 면의 불투명도(extras) */
export const HIDDEN_FACE_ALPHA = 0.28;
/**
 * 형상 없이 이어지는 인스턴스 배치 수 한도(형상 없는 정의가 서로를 여러 번 품어 기하급수로 불어나는 파일 보호 — 넘으면 펼치기를 멈추고 알린다).
 * 528차: 배치 전체 수(200만)에서 형상 없이 이어진 배치 수로 바꿨다 — 형상(면·모서리·주석)을 내는 배치는 메모리가 한도라(못 잡으면 메모리 부족 알림 — oom.ts)
 * 수로 자르지 않고, 형상 없는 배치만 메모리를 늘리지 않고 시간만 들어 끝없이 불어날 수 있다. 같은 때 펼친 면 정점 1,200만·숨긴 면 정점 400만 한도도 뺐다
 * (넘는 배치부터 뒤 배치를 모두 건너뛰던 것 — README "개발"의 528차)
 */
export const MAX_PLACEMENTS = 2_000_000;
/** 인스턴스 겹 깊이 한도(자기 자신을 품는 깨진 파일 보호) */
const MAX_DEPTH = 64;
/** Float32 가장 큰 유한값(그물·선 좌표가 담기는 꼴 — 434차 placedOk) */
const F32_MAX = 3.4028234663852886e38;
/** outline으로 따로 나눌 윗단계 인스턴스 수 기본 한도(그리기 호출 수 보호) */
export const MAX_OUTLINE_ENTRIES = 1000;
/**
 * 나무에 넣는 노드 수 한도(넓이 우선, 단계 단위로 자른다). 504차: 5만에서 50만으로 — SketchUp Outliner는 모든 인스턴스를 보이는데(SketchUp 포럼 — 인스턴스 약 13만 모형),
 * 여기서는 단계째 잘라 360 × 360 겹 모형(노드 129,960)은 첫 단계 360줄만 남았다. 이제 서로 불어나는 깨진 파일 보호로만 둔다(펼침 한도 MAX_PLACEMENTS와 같은 뜻)
 * (잰 값: 노드 50만이면 만들기 +0.8초, 형식 배열 12 → 52 MB — 구간 수는 나무에 넣지 않아도 같다 — README 504차)
 */
export const MAX_TREE_NODES = 500_000;
/** 깊은 단계까지 나눌 때 그물·모서리 항목 수 어림 한도(= 그리기 호출 수 어림) */
export const MAX_SPLIT_ITEMS = 3000;
/**
 * 나눌 단계를 정하려고 삼각화한 정의를 펼치기까지 들고 있을 바이트 한도(넘는 정의는 놓고 장면에 옮길 때 다시 삼각화한다).
 * 165 MB 실제 파일에서 정의 삼각화가 모두 175 MB였고, 한꺼번에 들면 장면 만들기 최고치가 됐다
 */
export const SPLIT_PREP_BUDGET_BYTES = 64 * 1024 * 1024;
/** 구간(runs) 수 한도 — 넘으면 구간을 버린다(나무와 나눈 항목은 남는다) */
export const MAX_TREE_RUNS = 2_000_000;
/** "항상 카메라 보기" 컴포넌트를 따로 돌릴 그물로 낼 배치 수 한도(넘는 배치는 저장된 방향 그대로 다른 형상과 함께) */
export const MAX_BILLBOARDS = 500;
/**
 * 나누는 단계보다 깊어도 따로 나눌 나무 노드 수 한도: 단면 평면이 든 그룹·컴포넌트(그 그룹만 자르는 단면 — 코어 setSections의 items)와
 * "항상 카메라 보기" 컴포넌트(돌리는 그물·윤곽선을 항목째 숨기기)
 */
export const MAX_FORCED_SPLITS = 256;
/**
 * 한 칸 안에서 단면 채우기 묶음(capGroup)을 나눌 수 한도: 코어는 묶음 안을 홀짝으로 채워(겹친 두 입체의 겹친 곳이 비고 고르기도 지나간다),
 * 범위 상자가 겹치는 닫힌 입체 배치는 다른 묶음에 넣는다. 모두 겹치면 예전처럼 첫 묶음
 */
export const MAX_CAP_SPLITS = 4;
/** 채우기 묶음을 나눌 때 상자 비교 수 한도(넘으면 그 뒤 배치는 예전처럼 첫 묶음 — 아주 큰 모형의 시간 보호) */
export const MAX_CAP_TESTS = 4_000_000;

/**
 * 범위 상자(최소 xyz, 최대 xyz) 모음과 겹침 찾기: 크기 단계(상자보다 큰 2의 거듭제곱 칸)마다 격자에 넣어, 찾을 상자가 덮는 칸만 본다
 * (덮는 칸이 너무 많은 작은 단계는 그 단계 상자를 모두 본다). 닿기만 한 상자(맞붙은 벽·쌓은 상자)는 겹치지 않은 것으로 본다.
 * 칸 번호가 정확한 정수를 넘는 상자(깨진 파일의 1e270 같은 좌표 — 칸 번호에 1을 더해도 그대로라 칸 돌기가 끝나지 않는다)는 격자에 넣지 않고 늘 견준다
 */
export class BoxSet {
  private readonly boxes: number[] = [];
  private readonly seen: number[] = [];
  private query = 0;
  private readonly levels = new Map<number, { cells: Map<string, number[]>; members: number[]; loose: number[] }>();

  get size(): number {
    return this.boxes.length / 6;
  }

  private static level(b: ArrayLike<number>): number {
    const ext = Math.max(b[3]! - b[0]!, b[4]! - b[1]!, b[5]! - b[2]!, 1e-12);
    return Math.ceil(Math.log2(ext));
  }

  /** 칸 c 격자에서 상자가 덮는 칸 번호 범위(x0, x1, y0, y1, z0, z1). 정확한 정수가 아니면 null */
  private static cellRange(b: ArrayLike<number>, c: number): number[] | null {
    const r = [Math.floor(b[0]! / c), Math.floor(b[3]! / c), Math.floor(b[1]! / c), Math.floor(b[4]! / c), Math.floor(b[2]! / c), Math.floor(b[5]! / c)];
    return r.every(Number.isSafeInteger) ? r : null;
  }

  add(b: ArrayLike<number>): void {
    const id = this.boxes.length / 6;
    for (let k = 0; k < 6; k++) this.boxes.push(b[k]!);
    this.seen.push(0);
    const L = BoxSet.level(b);
    let lv = this.levels.get(L);
    if (!lv) this.levels.set(L, (lv = { cells: new Map(), members: [], loose: [] }));
    lv.members.push(id);
    const r = BoxSet.cellRange(b, 2 ** L);
    if (!r) {
      lv.loose.push(id);
      return;
    }
    for (let x = r[0]!; x <= r[1]!; x++)
      for (let y = r[2]!; y <= r[3]!; y++)
        for (let z = r[4]!; z <= r[5]!; z++) {
          const key = `${x},${y},${z}`;
          const list = lv.cells.get(key);
          if (list) list.push(id);
          else lv.cells.set(key, [id]);
        }
  }

  /** b와 부피가 겹치는 상자가 있는지. budget.left(비교 수)가 다 떨어지면 null(모른다) */
  overlaps(b: ArrayLike<number>, budget: { left: number }): boolean | null {
    const q = ++this.query;
    const B = this.boxes;
    const test = (id: number): boolean => {
      if (this.seen[id] === q) return false;
      this.seen[id] = q;
      budget.left--;
      const o = 6 * id;
      for (let k = 0; k < 3; k++) {
        const lo = Math.max(B[o + k]!, b[k]!);
        const hi = Math.min(B[o + 3 + k]!, b[3 + k]!);
        // 닿기만 한 것(겹친 길이가 작은 쪽 폭의 백만분의 1 또는 좌표 반올림 오차 안)은 겹치지 않은 것으로
        const ext = Math.min(B[o + 3 + k]! - B[o + k]!, b[3 + k]! - b[k]!);
        if (!(hi - lo > ext * 1e-6 + Math.max(Math.abs(lo), Math.abs(hi)) * 1e-13)) return false;
      }
      return true;
    };
    for (const [L, lv] of this.levels) {
      const r = BoxSet.cellRange(b, 2 ** L);
      const cells = r ? (r[1]! - r[0]! + 1) * (r[3]! - r[2]! + 1) * (r[5]! - r[4]! + 1) : Infinity;
      if (!r || !(cells <= 64) || cells > lv.members.length) {
        for (const id of lv.members) {
          if (budget.left <= 0) return null;
          if (test(id)) return true;
        }
        continue;
      }
      for (const id of lv.loose) {
        if (budget.left <= 0) return null;
        if (test(id)) return true;
      }
      const [x0, x1, y0, y1, z0, z1] = r as [number, number, number, number, number, number];
      for (let x = x0; x <= x1; x++)
        for (let y = y0; y <= y1; y++)
          for (let z = z0; z <= z1; z++) {
            const list = lv.cells.get(`${x},${y},${z}`);
            if (!list) continue;
            for (const id of list) {
              if (budget.left <= 0) return null;
              if (test(id)) return true;
            }
          }
    }
    return false;
  }
}

/**
 * 큰 좌표 기준(인치): 덧붙이는 형상(배치 하나의 한 묶음)의 첫 정점이 원점에서 이보다 멀면(어느 축이든),
 * 그 형상은 1 km 칸(기준 × 10)마다 따로 모은 묶음에 넣고, 묶음에 origin(처음 넣은 정점을 반올림)을 두어
 * positions를 그만큼 빼서 적는다(float32 떨림 방지, 코어 v0.4의 묶음 원점). 1e5 mm = 100 m.
 * 모든 형상이 이보다 가까운 모형은 묶음 열쇠·출력이 예전과 바이트까지 같다.
 */
export const LARGE_COORD_INCH = 1e5 / 25.4;

/*
 * 주석은 수로 자르지 않는다(사용자 원칙 「크기로 자르지 말 것」 — 기기가 못 잡으면 메모리 꼴 오류(oom.ts)). 513차: 단면 평면 1,000개 한도를 뺐다(그 뒤 단면은 목록·기호에 없고
 * 끝의 활성 단면도 빠져 열 때 자르지 않았다). 514차: 문자·치수·보조선(보조점 포함) 각 2만 개 한도를 뺐다 — 그 뒤 것은 라벨·장면 정보의 수·선 어디에도 없었고,
 * 보조선이 2만 개를 채우면 보조점은 하나도 담지 않았다(셈 .runtime/r514 — 각 30만 개 합성: 해석은 수에 비례하고 라벨은 한 그림에 LABEL_LIMIT개만 놓는다).
 * 529차: 주석 선분 전체 100만 한도를 뺐다(넘는 주석부터 뒤 주석은 선 없이 글·목록만 — 선분은 선형 치수 1~3·보조선 1·지시선 1이라 선형 치수 약 33만 개·보조선 100만 개에서 닿았다.
 * 같은 꼴이던 모서리 선분 한도 300만·200만은 520차에 뺐다)
 */
/** 주석 선 색(재질·모형 기본값이 없을 때) */
export const ANNOTATION_COLOR: Rgba = [0, 0, 0, 1];
export const GUIDE_COLOR: Rgba = [0.25, 0.25, 0.32, 1];
export const SECTION_COLOR: Rgba = [0.9, 0.45, 0.1, 1];

/** 주석 선분 묶음 id 머리(skp-<머리>-<scene.lines 차례>)와 이름 */
const ANNOTATION_ID: Record<keyof SkpAnnotationItems, string> = { dimensions: 'dims', leaders: 'leaders', guides: 'guides', sectionPlanes: 'sections' };
const ANNOTATION_LABEL: Record<keyof SkpAnnotationItems, string> = { dimensions: '치수', leaders: '지시선', guides: '보조선', sectionPlanes: '단면 기호' };

/** 나무 노드 깃발: 모형에서 숨긴 인스턴스(또는 그 안쪽) */
export const TREE_HIDDEN = 1;
/** 나무 노드 깃발: 안쪽 인스턴스가 있지만 노드 한도로 목록에 넣지 않음 */
export const TREE_MORE = 2;

/** 재질 열쇠(앞·뒤 따로): ≥0 면의 그쪽 재질, -1 물려받기(감싼 인스턴스 재질, 없으면 스타일 앞면·뒷면 색) */
type MatKey = number;

interface Batch {
  mat: MatKey;
  /** 뒷면 재질 열쇠 */
  back: MatKey;
  /** 태그 번호, -1이면 물려받기 */
  layer: number;
  pos: Float64Array;
  idx: Uint32Array;
  /** 삼각화한 면 수 */
  faces: number;
  /** 면 넓이 합(로컬 인치²) */
  area: number;
  /** 면마다 넓이와 단위 법선(배율이 축마다 다른 배치의 넓이를 셀 때) */
  fa: Float64Array;
  fn: Float32Array;
  /** smooth 선택일 때 꼭짓점 법선(로컬, 위치와 같은 차례)과 이어 칠한 면이 들었는지 */
  nrm?: Float32Array;
  smoothed?: boolean;
  /** 자기 앞 재질이 무늬 재질일 때 무늬 좌표(무늬 한 장 단위) */
  uv?: Float32Array;
  uvStride?: 2 | 3;
  /** 자기 뒷면 재질이 무늬 재질일 때 뒷면 무늬 좌표 */
  buv?: Float32Array;
  buvStride?: 2 | 3;
  /** 554차: 앞·뒤가 같은 무늬 재질로 칠해질 때 두 쪽의 무늬 자리가 다른 면이 있는지(한쪽만 위치를 옮김·돌림 — 그때는 뒷면 무늬 좌표를 따로 단다) */
  apart?: boolean;
  /** 물려받은 무늬 재질용 기본 투영 평면 좌표(인치, 정점마다 2값 — 무늬 크기로 나눠 쓴다) */
  plane?: Float32Array;
  /** 면마다 삼각형 수(면 차례 — 한 면의 삼각형은 idx 안에서 이어진다) */
  ft: Uint32Array;
}

/** 무늬 재질(model.dat 재질 번호 → 무늬 id·무늬 한 장 크기(인치)) */
export interface SceneTexture {
  id: string;
  w: number;
  h: number;
  /**
   * 56차: 색 무늬 없이 PBR 그림만 있는 재질 — 앞면 무늬 좌표만 만들고 그물에 무늬 id(texture)는 달지 않는다(PBR 그림이 그 좌표를 쓴다).
   * 뒷면에는 무늬 좌표를 만들지 않는다(코어 PBR은 앞면 재질만)
   */
  uvOnly?: boolean;
}

/**
 * 재질 하나의 그물 PBR 필드(코어 0.43.0): maps는 그림 id와 그 배율(앞면 무늬 좌표를 단 그물에만 — 그림은 색 무늬와 같은 무늬 좌표를 쓴다),
 * values는 그림 없이 값만 준 칸(그 재질 그물 모두). 그림이 있어야 할 칸에 그림을 받지 못했으면 둘 다에서 뺀다(배율을 값으로 쓰면 다른 재질이 된다).
 * 108차: 가림 그림과 세기(코어 0.102.0)도 maps에 — 세기는 그림이 있을 때만
 */
export interface ScenePbr {
  maps?: Pick<
    Mesh3d,
    'normalTexture' | 'normalScale' | 'normalFlipY' | 'roughnessTexture' | 'roughness' | 'roughnessInvert' | 'metallicTexture' | 'metallic' | 'occlusionTexture' | 'occlusionStrength'
  >;
  values?: Pick<Mesh3d, 'roughness' | 'metallic'>;
}

/** 정의 준비 때 무늬 맥락 */
interface PrepTex {
  tile: (mat: number) => SceneTexture | undefined;
  /** 물려받을 무늬 재질(인스턴스 재질)이 있어 평면 좌표가 필요한지 */
  plane: boolean;
  /** 원근 없이 칠한 면(Q 부호가 바뀌거나 소실점 가까이), 뒤집지 못한 투영 행렬 수 */
  flat: number;
  singular: number;
}

/** 모서리 갈래: 0 보통 · 1 부드러운·매끈한 · 2 숨긴 · 3 숨긴 인스턴스 안 · 4 숨긴 인스턴스 안의 숨긴(552차 — 2부터는 숨은 까닭 + 1) */
type LineCls = 0 | 1 | 2 | 3 | 4;

interface LineBatch {
  layer: number;
  pos: Float64Array;
  cls: LineCls;
  /** 선분마다 정의 안 곡선 차례 × 2, 원·호면 + 1(-1 = 곡선 아님 — 546차). 곡선 모서리가 없으면 없다 */
  curve?: Int32Array;
  /** 선분마다 모서리 재질 번호(NaN = 없음) — 모서리 색 "재질별"일 때 보통 모서리만 */
  mat?: Float64Array;
}

interface Prepared {
  /** 보통 면 */
  batches: Batch[];
  /** 보통 모서리 */
  lines: LineBatch[];
  /** 숨긴 면(extras일 때만) */
  hiddenBatches: Batch[];
  /** 부드러운·숨긴 모서리(extras일 때만) */
  extraLines: LineBatch[];
  /** 보통 면이 닫힌 껍질(숨긴 면·삼각화 못 한 면 없음) — 단면 채우기 묶음(capGroup)에 넣는다 */
  closed: boolean;
  /** SketchUp 입체면 부피(로컬 인치³, solid.ts) */
  volume?: number;
}

/** Prepared 배열 바이트 합 */
function preparedBytes(p: Prepared): number {
  let n = 0;
  for (const b of [...p.batches, ...p.hiddenBatches])
    n += b.pos.byteLength + b.idx.byteLength + b.fa.byteLength + b.fn.byteLength + b.ft.byteLength + (b.nrm?.byteLength ?? 0) + (b.uv?.byteLength ?? 0) + (b.buv?.byteLength ?? 0) + (b.plane?.byteLength ?? 0);
  for (const l of [...p.lines, ...p.extraLines]) n += l.pos.byteLength + (l.curve?.byteLength ?? 0) + (l.mat?.byteLength ?? 0);
  return n;
}

/** 다 쓴 Prepared의 배열 버퍼를 곧바로 놓는다(grow.ts freeTyped — 그 버퍼는 이 Prepared만 지닌다). 놓은 뒤에는 그 Prepared를 쓰지 않는다 */
function freePrepared(p: Prepared): void {
  for (const b of [...p.batches, ...p.hiddenBatches]) {
    freeTyped(b.pos);
    freeTyped(b.idx);
    freeTyped(b.fa);
    freeTyped(b.fn);
    freeTyped(b.ft);
    freeTyped(b.nrm);
    freeTyped(b.uv);
    freeTyped(b.buv);
    freeTyped(b.plane);
  }
  for (const l of [...p.lines, ...p.extraLines]) {
    freeTyped(l.pos);
    freeTyped(l.curve);
    freeTyped(l.mat);
  }
}

/**
 * 다 놓은 정의의 중간 모형 표(정점·면·모서리와 면 무늬 투영) 배열 버퍼를 곧바로 놓는다(freeTyped — GC를 기다리지 않는다).
 * 표의 배열은 모형을 읽을 때 표마다 꼭 맞게 낸 것이라(grow.ts done·Float64Array.from) 다른 표·삼각화·장면과 버퍼를 함께 쓰지 않는다(빈 표·빈 정점 좌표만
 * 함께 쓰는 빈 배열 — 530차, 아래에서 건너뛴다).
 * 놓은 뒤에는 그 표를 쓰지 않는다(releaseModel이 곧바로 빈 표로 바꾼다)
 */
function freeTables(e: SkpEntities): void {
  freeTyped(e.points);
  // 530차: 면·모서리가 없는 표는 함께 쓰는 빈 칸이다(entities.ts emptyFaces·emptyEdges) — 놓을 것이 없고, 면 0개 표의 고리 시작 [0]은 다른 표도 쓴다
  const f = e.faces;
  if (f.length) for (const a of [f.loopStart, f.cornerStart, f.vertex, f.edge, f.normal, f.flags, f.front, f.back, f.layer, f.pid, f.frontMaps?.at, f.frontMaps?.data, f.backMaps?.at, f.backMaps?.data]) freeTyped(a);
  const g = e.edges;
  if (g.length) for (const a of [g.a, g.b, g.flags, g.layer, g.material, g.pid, g.curve]) freeTyped(a);
}

/**
 * 면 표의 면 k를 삼각화해 (위치, 삼각형)을 쌓기에 더한다. 실패하면 false(쌓기는 그대로).
 * earcut 입력(2D 좌표·구멍 시작)은 면마다 꼭 맞는 길이로 새로 잡는다(51차 — 36차의 다시 쓰는 배열은 면마다 length = 0으로 비울 때 V8이
 * 뒷받침 저장소를 놓아 push가 다시 잡았다. 165 MB 표본에서 비우기·채우기가 earcut 자신보다 오래 걸렸다). 넘기는 값·차례는 같다.
 * (53차에 다시 쓰는 Float64Array의 보기(subarray)로 넘겨 보았지만 같은 값에 165 MB 표본 면 돌기가 28 ms 느려 그대로 둔다)
 */
export function triangulateFace(points: Float64Array, faces: SkpFaces, k: number, pos: F64, idx: U32): boolean {
  const N = faces.normal;
  const ax = Math.abs(N[3 * k]!);
  const ay = Math.abs(N[3 * k + 1]!);
  const az = Math.abs(N[3 * k + 2]!);
  // 버릴 축: 법선이 가장 큰 축
  const drop = az >= ax && az >= ay ? 2 : ax >= ay ? 0 : 1;
  const u = drop === 0 ? 1 : 0;
  const v = drop === 2 ? 1 : 2;
  const base = pos.n / 3;
  const L0 = faces.loopStart[k]!;
  const L1 = faces.loopStart[k + 1]!;
  const C = faces.cornerStart;
  const V = faces.vertex;
  // 고리마다 꼭짓점 수의 합(표는 늘어나는 차례지만, 손으로 만든 표에서도 쓰는 자리를 넘지 않게 고리마다 센다)
  let corners = 0;
  for (let li = L0; li < L1; li++) if (C[li + 1]! > C[li]!) corners += C[li + 1]! - C[li]!;
  const flat: number[] = new Array(2 * corners);
  // 구멍(둘째 고리부터)이 있을 때만 시작 차례 배열
  const holes: number[] | undefined = L1 - L0 > 1 ? new Array(L1 - L0 - 1) : undefined;
  pos.reserve(3 * corners);
  const P = pos.a;
  let w = pos.n;
  let f = 0;
  for (let li = L0; li < L1; li++) {
    if (li > L0) holes![li - L0 - 1] = f / 2;
    for (let c = C[li]!; c < C[li + 1]!; c++) {
      const o = 3 * V[c]!;
      flat[f++] = points[o + u]!;
      flat[f++] = points[o + v]!;
      P[w++] = points[o]!;
      P[w++] = points[o + 1]!;
      P[w++] = points[o + 2]!;
    }
  }
  pos.n = w;
  const tri = earcut(flat, holes, 2);
  if (tri.length === 0) {
    pos.n = base * 3;
    return false;
  }
  idx.reserve(tri.length);
  const I = idx.a;
  let n = idx.n;
  for (const t of tri) I[n++] = base + t;
  idx.n = n;
  return true;
}

interface FaceGroup {
  mat: MatKey;
  back: MatKey;
  layer: number;
  /** 형식 배열 쌓기(큰 정의에서 JS 배열이 heap을 크게 잡지 않게 — 값은 내는 꼴 그대로: 위치·넓이 f64, 법선 f32) */
  pos: F64;
  idx: U32;
  faces: number;
  /** 자기 무늬 재질의 무늬 좌표(정점마다 u, v, q — 원근인지 가리려고 f64) — 앞면·뒷면 */
  uv: F64 | null;
  buv: F64 | null;
  /** 기본 투영 평면 좌표(정점마다 x, y 인치) */
  plane: F32 | null;
  /** 554차: Batch.apart */
  apart: boolean;
  /** 면마다 삼각형 수 */
  ft: U32;
  area: number;
  fa: F64;
  fn: F32;
  nrm: F32 | null;
  smoothed: boolean;
}

/** Newell 합 자리(loopNewellInto가 적는다 — 받는 함수는 붙들지 않는다) */
const newellAt = new Float64Array(3);

/**
 * 면 고리 하나(꼭짓점 정점 번호 V[s, e))의 Newell 합(넓이 벡터 × 2 — 고리 감김 쪽 법선 방향)을 out[0, 3)에. 첫 정점 기준으로 빼서 큰 좌표에서도 정밀하게.
 * 꼭짓점이 셋보다 적으면 0. loopArea(넓이)와 repairFaceNormals(389차 — 나올 수 없는 평면 칸의 법선 다시 구하기)가 함께 쓴다
 */
function loopNewellInto(points: Float64Array, V: Int32Array, s: number, e: number, out: Float64Array): void {
  const len = e - s;
  let sx = 0;
  let sy = 0;
  let sz = 0;
  if (len >= 3) {
    const o = 3 * V[s]!;
    const ox = points[o]!;
    const oy = points[o + 1]!;
    const oz = points[o + 2]!;
    for (let i = 1; i < len - 1; i++) {
      const a = 3 * V[s + i]!;
      const b = 3 * V[s + i + 1]!;
      const ax = points[a]! - ox;
      const ay = points[a + 1]! - oy;
      const az = points[a + 2]! - oz;
      const bx = points[b]! - ox;
      const by = points[b + 1]! - oy;
      const bz = points[b + 2]! - oz;
      sx += ay * bz - az * by;
      sy += az * bx - ax * bz;
      sz += ax * by - ay * bx;
    }
  }
  out[0] = sx;
  out[1] = sy;
  out[2] = sz;
}

/** 면 고리 하나(꼭짓점 정점 번호 V[s, e))의 넓이(Newell 합을 단위 법선 n에 투영) */
function loopArea(points: Float64Array, V: Int32Array, s: number, e: number, n: ArrayLike<number>): number {
  if (e - s < 3) return 0;
  loopNewellInto(points, V, s, e, newellAt);
  const sx = newellAt[0]!;
  const sy = newellAt[1]!;
  const sz = newellAt[2]!;
  const d = sx * n[0]! + sy * n[1]! + sz * n[2]!;
  return Math.abs(n[0] || n[1] || n[2] ? d : Math.hypot(sx, sy, sz)) / 2;
}

/**
 * 389차(값 칸 셈 — 면 평면): 면 평면 법선 칸이 그릴 수 있는 값인지 — 세 칸이 유한하고 |값| ≤ 2^64(model.ts pointOk — 배치 행렬·정점 좌표·
 * 무늬 위치 행렬과 같은 상한)이며 길이가 0이 아님
 */
export function faceNormalOk(nx: number, ny: number, nz: number): boolean {
  return pointOk(nx, ny, nz) && hypot3(nx, ny, nz) > 0;
}

/**
 * 389차: 면 표의 법선 가운데 그릴 수 없는 값(faceNormalOk가 아님)을 바깥 고리 정점의 Newell 합(loopArea와 같은 합)으로 다시 구해 단위 법선으로 고쳐 적는다.
 * 정점은 멀쩡하고 평면은 정점에서 다시 셀 수 있는 덧 자료다 — 깨진 칸(−무한)은 무늬 좌표를 NaN으로, 큰 칸(1e300)은 버릴 축을 틀리게 골라 면을 삼각화하지 못하게 했다.
 * 바깥 고리 감김은 면 법선 쪽에서 반시계라(mfcmodel.ts faceFit이 같은 뜻으로 본다) 다시 구한 법선도 앞면 쪽이다.
 * 다시 구한 법선도 0 길이·유한하지 않으면 그 면 차례에 1을 적어 돌려준다(그 면은 있던 「삼각형으로 나누지 못한 면」 길 — 법선은 0으로 둔다).
 * 고칠 면이 없으면 null이고 표를 바꾸지 않는다(정상 파일은 그대로)
 */
export function repairFaceNormals(points: Float64Array, faces: SkpFaces): Uint8Array | null {
  const N = faces.normal;
  const LS = faces.loopStart;
  const CS = faces.cornerStart;
  let bad: Uint8Array | null = null;
  for (let k = 0; k < faces.length; k++) {
    const o = 3 * k;
    if (faceNormalOk(N[o]!, N[o + 1]!, N[o + 2]!)) continue;
    const li = LS[k]!;
    loopNewellInto(points, faces.vertex, CS[li]!, CS[li + 1]!, newellAt);
    const x = newellAt[0]!;
    const y = newellAt[1]!;
    const z = newellAt[2]!;
    const l = hypot3(x, y, z);
    if (l > 0 && l < Infinity) {
      N[o] = x / l;
      N[o + 1] = y / l;
      N[o + 2] = z / l;
      continue;
    }
    N[o] = 0;
    N[o + 1] = 0;
    N[o + 2] = 0;
    (bad ??= new Uint8Array(faces.length))[k] = 1;
  }
  return bad;
}

/** 면마다 다시 쓰는 투영 행렬(3×4)과 평면 틀(x 3, y 3) 자리(prepare — 받는 함수는 붙들지 않는다) */
const uvMatrix = new Float64Array(12);
const planeAt = [0, 0, 0, 0, 0, 0];

/**
 * 면 하나의 무늬 좌표(u, v, q)를 쌓기에 더한다. 원근 없이 칠하면 true.
 * 51차: 쌓기 배열에 바로 적는다(applyFaceUvqAt — 같은 값). 면마다 작은 JS 배열을 비우고(length = 0이 뒷받침 저장소를 놓는다) 다시 채워 옮기던 것을 줄인다
 */
function applyUv(m: ArrayLike<number>, points: ArrayLike<number>, start: number, count: number, out: F64): boolean {
  out.reserve(3 * count);
  const flat = applyFaceUvqAt(m, points, start, count, out.a, out.n);
  out.n += 3 * count;
  return flat;
}

/** 원근 무늬 면이 없으면 (u, v, q) 무늬 좌표를 (u, v) 2값으로 줄인다 */
function compactUv(src: Float64Array): { uv: Float32Array; stride: 2 | 3 } {
  let q = false;
  for (let i = 2; i < src.length && !q; i += 3) q = src[i] !== 1;
  if (q) return { uv: Float32Array.from(src), stride: 3 };
  const uv = new Float32Array((src.length / 3) * 2);
  for (let i = 0, o = 0; i < src.length; i += 3, o += 2) {
    uv[o] = src[i]!;
    uv[o + 1] = src[i + 1]!;
  }
  return { uv, stride: 2 };
}

/** idx[from, to) 삼각형들의 감김이 법선 n 쪽에서 보아 시계 방향인지(넓이 벡터 합 · n < 0) */
function windingAgainst(pos: ArrayLike<number>, idx: ArrayLike<number>, from: number, to: number, n: ArrayLike<number>): boolean {
  let s = 0;
  for (let t = from; t + 2 < to; t += 3) {
    const a = 3 * idx[t]!;
    const b = 3 * idx[t + 1]!;
    const c = 3 * idx[t + 2]!;
    const ux = pos[b]! - pos[a]!;
    const uy = pos[b + 1]! - pos[a + 1]!;
    const uz = pos[b + 2]! - pos[a + 2]!;
    const vx = pos[c]! - pos[a]!;
    const vy = pos[c + 1]! - pos[a + 1]!;
    const vz = pos[c + 2]! - pos[a + 2]!;
    s += (uy * vz - uz * vy) * n[0]! + (uz * vx - ux * vz) * n[1]! + (ux * vy - uy * vx) * n[2]!;
  }
  return s < 0;
}

/** 면 표의 면 k 넓이(바깥 고리 − 구멍, 0 아래로는 내려가지 않는다) */
export function faceArea(points: Float64Array, faces: SkpFaces, k: number, n: ArrayLike<number>): number {
  let a = 0;
  const L0 = faces.loopStart[k]!;
  const C = faces.cornerStart;
  for (let li = L0; li < faces.loopStart[k + 1]!; li++) a += (li > L0 ? -1 : 1) * loopArea(points, faces.vertex, C[li]!, C[li + 1]!, n);
  return Math.max(0, a);
}

/** 정의 하나 삼각화(면 묶음·모서리 묶음 — buildSceneParts가 정의마다 부른다. 내보내는 것은 시험용) */
export function prepare(
  ents: SkpEntities,
  defaultLayer: number | undefined,
  counter: { failed: number },
  extras: boolean,
  smooth: boolean,
  onFaces?: (n: number) => void,
  tex?: PrepTex | null,
  edgeMats = false,
  known?: SolidInfo,
): Prepared {
  const layerKey = (l: number | undefined): number => (l === undefined || l === defaultLayer ? -1 : l);
  const groups = new Map<string, FaceGroup>();
  const hidden = new Map<string, FaceGroup>();
  // 389차: 면 평면 칸이 그릴 수 없는 값이면 고리 정점으로 법선을 다시 구한다(이어 칠하기·삼각화·무늬 투영이 함께 읽는 표라 그 앞에서). 다시 구하지 못한 면은 아래에서 삼각화 실패 길로
  const badNormal = repairFaceNormals(ents.points, ents.faces);
  const cn = smooth ? cornerNormals(ents) : null;
  const cnFace = cn ? cn.faceIndex : null;
  const cnStart = cn ? cn.start : null;
  const cnNormals = cn ? cn.normals : null;
  const fu = new Float64Array(3);
  const F = ents.faces;
  /** 면 평면 법선(면마다 다시 채워 쓰는 자리 — 받는 함수는 붙들지 않는다) */
  const normal: [number, number, number] = [0, 0, 0];
  let k = 0;
  let failedHere = 0;
  // 36차: 묶음을 먼저 가르고(면마다 묶음 차례) 묶음마다 쌓을 값 수를 세어 꼭 맞게 잡는다 — 면 꼭짓점 수(위치·법선·무늬 좌표·평면 좌표), 면 수(넓이·법선·삼각형 수),
  // 삼각형 수의 위 한도(고리 꼭짓점 + 2·구멍 − 2). 쌓기가 1024칸에서 두 배씩 자라며 옮기고 끝(done)에 꼭 맞게 다시 옮기던 것을 줄인다
  // (165 MB 표본 장면 만들기에서 자라며 옮긴 332 MB·끝에 줄인 567 MB 가운데 이 몫이 절반쯤). 셈이 모자라면 예전처럼 자라고, 남으면 끝에 줄인다 — 낸 값은 같다.
  // 묶음 차례(처음 나온 차례)와 바로 앞 면과 같으면 열쇠 글을 만들지 않는 것은 그대로다
  interface GroupSize {
    key: string;
    hidden: boolean;
    mat: MatKey;
    back: MatKey;
    layer: number;
    corners: number;
    faces: number;
    tris: number;
  }
  const sizes: GroupSize[] = [];
  const sizeAt = new Map<string, number>();
  const hiddenAt = new Map<string, number>();
  const faceGroup = new Int32Array(F.length).fill(-1);
  {
    let lastAt = -1;
    let lastHidden = false;
    let lastMat = NaN;
    let lastBack = NaN;
    let lastLayer = NaN;
    const LS = F.loopStart;
    const CS = F.cornerStart;
    for (let fi = 0; fi < F.length; fi++) {
      const isHidden = (F.flags[fi]! & FLAG_HIDDEN) !== 0;
      if (isHidden && !extras) continue;
      const fr = F.front[fi]!;
      const bk = F.back[fi]!;
      const mat: MatKey = fr === fr ? fr : -1;
      const back: MatKey = bk === bk ? bk : -1;
      const layer = layerKey(opt(F.layer[fi]!));
      let at: number;
      if (lastAt >= 0 && isHidden === lastHidden && mat === lastMat && back === lastBack && layer === lastLayer) at = lastAt;
      else {
        const key = `${mat}|${back}|${layer}`;
        const map = isHidden ? hiddenAt : sizeAt;
        const had = map.get(key);
        if (had === undefined) {
          at = sizes.length;
          map.set(key, at);
          sizes.push({ key, hidden: isHidden, mat, back, layer, corners: 0, faces: 0, tris: 0 });
        } else at = had;
        lastAt = at;
        lastHidden = isHidden;
        lastMat = mat;
        lastBack = back;
        lastLayer = layer;
      }
      faceGroup[fi] = at;
      const s = sizes[at]!;
      const l0 = LS[fi]!;
      const l1 = LS[fi + 1]!;
      const c = CS[l1]! - CS[l0]!;
      s.corners += c;
      s.faces++;
      s.tris += Math.max(0, c + 2 * (l1 - l0) - 4);
    }
  }
  const faceGroups: FaceGroup[] = sizes.map((s) => {
    const { mat, back, corners: c, faces: f } = s;
    const own = tex && mat >= 0 ? tex.tile(mat) : undefined;
    const ownBack = tex && back >= 0 ? tex.tile(back) : undefined;
    // 무늬 좌표만 만드는 재질(uvOnly — 56차)은 뒷면 좌표가 없다
    const buv = !!ownBack && !ownBack.uvOnly;
    const g: FaceGroup = {
      mat,
      back,
      layer: s.layer,
      pos: new F64(3 * c),
      idx: new U32(3 * s.tris),
      faces: 0,
      area: 0,
      fa: new F64(f),
      fn: new F32(3 * f),
      nrm: smooth ? new F32(3 * c) : null,
      smoothed: false,
      uv: own ? new F64(3 * c) : null,
      buv: buv ? new F64(3 * c) : null,
      plane: tex?.plane && (mat < 0 || back < 0) ? new F32(2 * c) : null,
      apart: false,
      ft: new U32(f),
    };
    (s.hidden ? hidden : groups).set(s.key, g);
    return g;
  });
  for (let fi = 0; fi < F.length; fi++) {
    if (onFaces && ++k % 2048 === 0) onFaces(2048);
    const at = faceGroup[fi]!;
    if (at < 0) continue;
    const isHidden = (F.flags[fi]! & FLAG_HIDDEN) !== 0;
    const mat = faceGroups[at]!.mat;
    const back = faceGroups[at]!.back;
    normal[0] = F.normal[3 * fi]!;
    normal[1] = F.normal[3 * fi + 1]!;
    normal[2] = F.normal[3 * fi + 2]!;
    const g = faceGroups[at]!;
    const before = g.pos.n;
    const tri0 = g.idx.n;
    if ((badNormal && badNormal[fi]) || !triangulateFace(ents.points, F, fi, g.pos, g.idx)) {
      if (!isHidden) counter.failed++;
      failedHere++;
      continue;
    }
    g.faces++;
    g.ft.push((g.idx.n - tri0) / 3);
    faceUnitNormal(normal, fu, 0);
    // 삼각형 감김을 면 법선 쪽에서 반시계로(코어가 시계 방향으로 보이는 쪽을 뒷면으로 칠한다). earcut은 한 면의 삼각형을 같은 방향으로 내므로 합으로 본다
    const ix = g.idx.a;
    if (windingAgainst(g.pos.a, ix, tri0, g.idx.n, fu))
      for (let t = tri0; t < g.idx.n; t += 3) {
        const x = ix[t + 1]!;
        ix[t + 1] = ix[t + 2]!;
        ix[t + 2] = x;
      }
    const area = faceArea(ents.points, F, fi, fu);
    g.area += area;
    g.fa.push(area);
    g.fn.reserve(3);
    g.fn.a[g.fn.n] = fu[0]!;
    g.fn.a[g.fn.n + 1] = fu[1]!;
    g.fn.a[g.fn.n + 2] = fu[2]!;
    g.fn.n += 3;
    const corners = (g.pos.n - before) / 3;
    if (g.nrm) {
      // 꼭짓점 법선: 이어 칠하는 면이면 무리 평균, 아니면 면 법선
      const nr = g.nrm;
      nr.reserve(3 * corners);
      const A = nr.a;
      let n = nr.n;
      const ci = cnFace ? cnFace[fi]! : -1;
      if (ci >= 0) {
        const s = 3 * cnStart![ci]!;
        const cnn = cnNormals!;
        for (let c = 0; c < 3 * corners; c++) A[n++] = cnn[s + c]!;
        g.smoothed = true;
      } else
        for (let c = 0; c < corners; c++) {
          A[n++] = fu[0]!;
          A[n++] = fu[1]!;
          A[n++] = fu[2]!;
        }
      nr.n = n;
    }
    // 무늬 좌표: 자기 무늬 재질이면 저장된 투영(없으면 기본), 물려받을 수 있으면 기본 투영 평면 좌표(인치)
    const v0 = before / 3;
    const nv = corners;
    // 투영 행렬·평면 틀은 면마다 다시 쓰는 자리에(faceUvqInto·planeAxesInto — faceUvq·planeAxes와 같은 값, 면마다 배열을 잡지 않는다).
    // 53차: 면 평면 틀은 면마다 한 번만 구해 앞·뒤 무늬의 기본 틀과 물려받기 평면 좌표가 함께 쓴다(같은 법선 → 같은 값 — 예전에는 셋이 따로 구했다)
    if (g.uv || g.buv || g.plane) planeAxesInto(normal, 0, planeAt);
    const uv0 = g.uv ? g.uv.n : 0;
    if (g.uv) {
      const t = tex!.tile(mat)!;
      const fm = F.frontMaps;
      const mi = fm ? fm.at[fi]! : -1;
      if (back < 0 && mi >= 0) g.apart = true;
      if (faceUvqInto(normal, fm?.data, mi >= 0 ? mi * MAP_STRIDE : -1, t.w, t.h, uvMatrix, planeAt)) tex!.singular++;
      if (applyUv(uvMatrix, g.pos.a, v0, nv, g.uv)) tex!.flat++;
    }
    if (g.buv) {
      const t = tex!.tile(back)!;
      const bm = F.backMaps;
      const mi = bm ? bm.at[fi]! : -1;
      const buv0 = g.buv.n;
      if (faceUvqInto(normal, bm?.data, mi >= 0 ? mi * MAP_STRIDE : -1, t.w, t.h, uvMatrix, planeAt)) tex!.singular++;
      if (applyUv(uvMatrix, g.pos.a, v0, nv, g.buv)) tex!.flat++;
      if (mat < 0) g.apart ||= mi >= 0;
      else if (mat === back && !g.apart) for (let i = 0; i < 3 * nv && !g.apart; i++) g.apart = Math.abs(g.uv!.a[uv0 + i]! - g.buv.a[buv0 + i]!) > 1e-6;
    }
    if (g.plane) {
      const x0 = planeAt[0]!, x1 = planeAt[1]!, x2 = planeAt[2]!;
      const y0 = planeAt[3]!, y1 = planeAt[4]!, y2 = planeAt[5]!;
      const P = g.pos.a;
      const pl = g.plane;
      pl.reserve(2 * corners);
      const A = pl.a;
      let n = pl.n;
      for (let i = before; i < g.pos.n; i += 3) {
        const px = P[i]!, py = P[i + 1]!, pz = P[i + 2]!;
        A[n++] = px * x0 + py * x1 + pz * x2;
        A[n++] = px * y0 + py * y1 + pz * y2;
      }
      pl.n = n;
    }
  }
  if (onFaces && k % 2048) onFaces(k % 2048);
  const toBatches = (m: Map<string, FaceGroup>): Batch[] => {
    const out: Batch[] = [];
    for (const g of m.values()) {
      if (!g.idx.n) continue;
      const b: Batch = {
        mat: g.mat,
        back: g.back,
        layer: g.layer,
        pos: g.pos.done(),
        idx: g.idx.done(),
        faces: g.faces,
        area: g.area,
        fa: g.fa.done(),
        fn: g.fn.done(),
        ft: g.ft.done(),
      };
      if (g.nrm) {
        b.nrm = g.nrm.done();
        b.smoothed = g.smoothed;
      }
      // 무늬 좌표는 f32로 줄여 옮기고 쌓던 f64 배열은 곧바로 놓는다
      if (g.uv) {
        const src = g.uv.done();
        const c = compactUv(src);
        freeTyped(src);
        b.uv = c.uv;
        b.uvStride = c.stride;
      }
      if (g.buv) {
        const src = g.buv.done();
        const c = compactUv(src);
        freeTyped(src);
        b.buv = c.uv;
        b.buvStride = c.stride;
      }
      if (g.plane) b.plane = g.plane.done();
      if (g.apart) b.apart = true;
      out.push(b);
    }
    return out;
  };

  // 모서리는 태그마다 모은다. 곡선(호·원·곡선) 모서리면 선분마다 정의 안 곡선 차례를 함께 적는다(화면이 고른 선분의 곡선 전체 길이를 잰다)
  interface LineGroup {
    pos: F64;
    curve: I32 | null;
    /** 모서리 재질 번호(모서리 색 "재질별"일 때 보통 모서리만) */
    mat: F64 | null;
    /** 이 묶음에 들 모서리 수(먼저 센 값) */
    total: number;
  }
  const lineGroups = new Map<number, LineGroup>();
  const softGroups = new Map<number, LineGroup>();
  const hiddenLines = new Map<number, LineGroup>();
  const p = ents.points;
  const E = ents.edges;
  // 36차: 갈래·태그마다 모서리 수를 먼저 세어 꼭 맞게 잡는다(면 묶음과 같은 까닭 — 낸 값·차례는 같다).
  // 53차: 같은 갈래·태그의 모서리는 이어지므로(165 MB 표본 모서리 106만 개에 구간 8만 개) 구간마다 한 번만 Map에 더하고, 둘째 돌기도
  // 바로 앞 모서리와 갈래·태그가 같으면 Map에서 다시 찾지 않는다(셈한 수·묶음을 처음 만드는 차례는 같다)
  const lineCount = new Map<number, number>();
  const softCount = new Map<number, number>();
  const hiddenCount = new Map<number, number>();
  {
    let runMap: Map<number, number> | null = null;
    let runLayer = 0;
    let run = 0;
    for (let ei = 0; ei < E.length; ei++) {
      const flags = E.flags[ei]!;
      let count: Map<number, number>;
      if (flags & FLAG_HIDDEN) {
        if (!extras) continue;
        count = hiddenCount;
      } else if (flags & FLAG_SOFT_SMOOTH) {
        if (!extras) continue;
        count = softCount;
      } else count = lineCount;
      const layer = layerKey(opt(E.layer[ei]!));
      if (count === runMap && layer === runLayer) {
        run++;
        continue;
      }
      if (runMap) runMap.set(runLayer, (runMap.get(runLayer) ?? 0) + run);
      runMap = count;
      runLayer = layer;
      run = 1;
    }
    if (runMap) runMap.set(runLayer, (runMap.get(runLayer) ?? 0) + run);
  }
  let lastMap: Map<number, LineGroup> | null = null;
  let lastLayer = 0;
  let lastGroup: LineGroup | null = null;
  for (let ei = 0; ei < E.length; ei++) {
    const flags = E.flags[ei]!;
    let map: Map<number, LineGroup>;
    let count: Map<number, number>;
    if (flags & FLAG_HIDDEN) {
      if (!extras) continue;
      map = hiddenLines;
      count = hiddenCount;
    } else if (flags & FLAG_SOFT_SMOOTH) {
      if (!extras) continue;
      map = softGroups;
      count = softCount;
    } else {
      map = lineGroups;
      count = lineCount;
    }
    const layer = layerKey(opt(E.layer[ei]!));
    let g: LineGroup;
    if (map === lastMap && layer === lastLayer) g = lastGroup!;
    else {
      let found = map.get(layer);
      if (!found) {
        const total = count.get(layer)!;
        map.set(layer, (found = { pos: new F64(6 * total), curve: null, mat: edgeMats && map === lineGroups ? new F64(total) : null, total }));
      }
      g = found;
      lastMap = map;
      lastLayer = layer;
      lastGroup = g;
    }
    g.mat?.push(E.material[ei]!);
    // 546차: 원·호인지를 번호의 홀짝에 싣는다(다각형 도구·자유 곡선은 짝수) — 화면이 원·호만 참 길이로 잰다
    const ci = E.curve[ei]!;
    const kind = ents.curves?.[ci]?.kind;
    const k = ci >= 0 ? 2 * ci + (kind === 'arc' || kind === 'circle' ? 1 : 0) : -1;
    if (k >= 0 && !g.curve) {
      // 앞서 든 곡선 아닌 선분은 -1
      const n = g.pos.n / 6;
      g.curve = new I32(g.total);
      g.curve.a.fill(-1, 0, n);
      g.curve.n = n;
    }
    g.curve?.push(k);
    const a = 3 * E.a[ei]!;
    const b = 3 * E.b[ei]!;
    const P = g.pos;
    P.reserve(6);
    const A = P.a;
    const n = P.n;
    A[n] = p[a]!;
    A[n + 1] = p[a + 1]!;
    A[n + 2] = p[a + 2]!;
    A[n + 3] = p[b]!;
    A[n + 4] = p[b + 1]!;
    A[n + 5] = p[b + 2]!;
    P.n = n + 6;
  }
  const batchOf = (layer: number, g: LineGroup, cls: LineCls): LineBatch => {
    const l: LineBatch = { layer, pos: g.pos.done(), cls };
    if (g.curve) l.curve = g.curve.done();
    if (g.mat) l.mat = g.mat.done();
    return l;
  };
  const lines: LineBatch[] = [];
  for (const [layer, g] of lineGroups) lines.push(batchOf(layer, g, 0));
  const extraLines: LineBatch[] = [];
  for (const [layer, g] of softGroups) extraLines.push(batchOf(layer, g, 1));
  for (const [layer, g] of hiddenLines) extraLines.push(batchOf(layer, g, 2));
  // 닫힌 입체: 단면에서 잘린 면을 채울 수 있다(삼각화하지 못한 면이 있으면 그물에 틈이 생기므로 빼고). known: 열쇠를 셀 때 구해 둔 같은 값(prepareKeys — 36차)
  const solid = known ?? solidInfo(ents);
  const out: Prepared = { batches: toBatches(groups), lines, hiddenBatches: toBatches(hidden), extraLines, closed: solid.closed && !failedHere };
  if (solid.volume !== undefined) out.volume = solid.volume;
  return out;
}

/** 정의를 삼각화한 묶음 열쇠(나눌 단계 정하기 — buildSceneParts ownOf): 묶음 수와 열쇠(면 f재질|태그[c], 숨긴 면 h재질|태그, 모서리 l태그, 그 밖 모서리 x갈래|태그) */
export interface PreparedKeys {
  n: number;
  keys: string[];
}

/** Prepared의 묶음 열쇠(prepareKeys와 같은 차례) */
export function preparedKeys(p: Prepared): PreparedKeys {
  const keys: string[] = [];
  for (const b of p.batches) keys.push(`f${b.mat}|${b.layer}${p.closed ? 'c' : ''}`);
  for (const b of p.hiddenBatches) keys.push(`h${b.mat}|${b.layer}`);
  for (const l of p.lines) keys.push(`l${l.layer}`);
  for (const l of p.extraLines) keys.push(`x${l.cls}|${l.layer}`);
  return { n: p.batches.length + p.lines.length + p.hiddenBatches.length + p.extraLines.length, keys };
}

/**
 * prepare(같은 선택)를 한 뒤 preparedKeys로 낸 것과 같은 열쇠를 배열 없이 낸다(33차): 면은 prepare처럼 묶음(재질·뒷면·태그·숨김)을 처음 나온 차례로 세고
 * 삼각화가 되는지만 본다(삼각화한 위치·색인은 면마다 다시 쓰는 자리에 — 법선·넓이·무늬 좌표는 셈하지 않는다). 모서리는 태그·갈래만, 닫힌 입체는 solidInfo.
 * 큰 모형에서 나눌 단계를 정할 때 들고 있을 수 없는 정의를 통째로 삼각화했다가 놓고, 장면에 옮길 때 다시 통째로 삼각화하던 것을 줄인다
 * (165 MB 표본에서 정의 1,143개 가운데 623개, 면 39만 개를 두 번 — prepare 시간의 3분의 1)
 */
export function prepareKeys(ents: SkpEntities, defaultLayer: number | undefined, extras: boolean, solids?: Map<SkpEntities, SolidInfo>): PreparedKeys {
  const layerKey = (l: number | undefined): number => (l === undefined || l === defaultLayer ? -1 : l);
  interface KeyGroup {
    mat: MatKey;
    layer: number;
    ok: boolean;
  }
  const groups = new Map<string, KeyGroup>();
  const hidden = new Map<string, KeyGroup>();
  const F = ents.faces;
  const pos = new F64();
  const idx = new U32();
  let failedHere = 0;
  // 36차: 닫힌 입체인지 먼저 본다(solidInfo — 면 차례와 상관없는 값). 열쇠는 묶음마다 삼각화되는 면이 있는지와(닫힌 입체면) 실패한 면이 있는지만 쓰므로,
  // 이미 되는 면이 있는 묶음의 면은 닫히지 않았거나 실패를 이미 찾았으면 삼각화하지 않는다(같은 열쇠 — 165 MB 표본에서 열쇠만 셈한 정의 515개·면 40만 개를
  // 장면에 옮길 때 한 번 더 삼각화했다). 바로 앞 면과 묶음이 같으면 열쇠 글을 만들지 않는다(prepare와 같게).
  // solids를 주면 그 정의의 solidInfo를 넣어 둔다(장면에 옮길 때 prepare가 다시 구하지 않게 — buildSceneParts)
  const solid = solidInfo(ents);
  solids?.set(ents, solid);
  let last: KeyGroup | undefined;
  let lastHidden = false;
  let lastMat = NaN;
  let lastBack = NaN;
  let lastLayer = NaN;
  for (let fi = 0; fi < F.length; fi++) {
    const isHidden = (F.flags[fi]! & FLAG_HIDDEN) !== 0;
    if (isHidden && !extras) continue;
    const fr = F.front[fi]!;
    const bk = F.back[fi]!;
    const mat: MatKey = fr === fr ? fr : -1;
    const back: MatKey = bk === bk ? bk : -1;
    const layer = layerKey(opt(F.layer[fi]!));
    let g: KeyGroup | undefined;
    if (last && isHidden === lastHidden && mat === lastMat && back === lastBack && layer === lastLayer) g = last;
    else {
      const key = `${mat}|${back}|${layer}`;
      const map = isHidden ? hidden : groups;
      g = map.get(key);
      if (!g) map.set(key, (g = { mat, layer, ok: false }));
      last = g;
      lastHidden = isHidden;
      lastMat = mat;
      lastBack = back;
      lastLayer = layer;
    }
    if (g.ok && (!solid.closed || failedHere)) continue;
    pos.n = 0;
    idx.n = 0;
    if (!triangulateFace(ents.points, F, fi, pos, idx)) {
      failedHere++;
      continue;
    }
    g.ok = true;
  }
  const closed = solid.closed && !failedHere;
  const keys: string[] = [];
  let n = 0;
  for (const g of groups.values())
    if (g.ok) {
      keys.push(`f${g.mat}|${g.layer}${closed ? 'c' : ''}`);
      n++;
    }
  const hiddenKeys: string[] = [];
  for (const g of hidden.values())
    if (g.ok) {
      hiddenKeys.push(`h${g.mat}|${g.layer}`);
      n++;
    }
  const lineLayers = new Set<number>();
  const softLayers = new Set<number>();
  const hiddenLayers = new Set<number>();
  const E = ents.edges;
  for (let ei = 0; ei < E.length; ei++) {
    const flags = E.flags[ei]!;
    let set: Set<number>;
    if (flags & FLAG_HIDDEN) {
      if (!extras) continue;
      set = hiddenLayers;
    } else if (flags & FLAG_SOFT_SMOOTH) {
      if (!extras) continue;
      set = softLayers;
    } else set = lineLayers;
    set.add(layerKey(opt(E.layer[ei]!)));
  }
  // 405차: 숨긴 면 묶음 수(재질×태그 쌍)는 파일이 정해 펼침 인자로 넘기지 않는다(Safari 65,536 넘으면 RangeError)
  for (const k of hiddenKeys) keys.push(k);
  for (const l of lineLayers) keys.push(`l${l}`);
  for (const l of softLayers) keys.push(`x1|${l}`);
  for (const l of hiddenLayers) keys.push(`x2|${l}`);
  n += lineLayers.size + softLayers.size + hiddenLayers.size;
  freeTyped(pos.a);
  freeTyped(idx.a);
  return { n, keys };
}

/** prepare가 낼 Prepared 바이트의 위 한도(꼭짓점·면·모서리 수로 — preparedBytes보다 작지 않다): 위치 24·삼각형 색인 20(삼각형 ≤ 꼭짓점 5/3)·법선 12·무늬 좌표 12+12·평면 8 바이트/꼭짓점, 넓이·법선·삼각형 수 24 바이트/면, 선분 48+곡선 4+재질 8 바이트/모서리 */
export function preparedBound(ents: SkpEntities): number {
  return 88 * ents.faces.vertex.length + 24 * ents.faces.length + 60 * ents.edges.length;
}

/** 열 우선 4×4 곱 a·b */
export function mul4(a: Float64Array, b: Float64Array): Float64Array {
  const o = new Float64Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r]! * b[c * 4 + k]!;
      o[c * 4 + r] = s;
    }
  return o;
}

/** 배치 변환의 3×3 정보: 여인수 행렬 열(= det·M⁻ᵀ, 법선·넓이용), 행렬식, 등각(회전 × 고른 배율)인지와 그 배율² */
interface Linear {
  k: Float64Array;
  det: number;
  conformal: boolean;
  s2: number;
}

function linearOf(m: Float64Array): Linear {
  // 배치마다 부르므로 작은 배열을 만들지 않고 바로 셈한다(scene-annotations.ts cofactor와 같은 식)
  const w = m[3] === 0 && m[7] === 0 && m[11] === 0 && m[15] !== 0 && Number.isFinite(m[15]) ? m[15]! : 1;
  const ax = m[0]! / w;
  const ay = m[1]! / w;
  const az = m[2]! / w;
  const bx = m[4]! / w;
  const by = m[5]! / w;
  const bz = m[6]! / w;
  const cx = m[8]! / w;
  const cy = m[9]! / w;
  const cz = m[10]! / w;
  const k = new Float64Array(9);
  k[0] = by * cz - bz * cy;
  k[1] = bz * cx - bx * cz;
  k[2] = bx * cy - by * cx;
  k[3] = cy * az - cz * ay;
  k[4] = cz * ax - cx * az;
  k[5] = cx * ay - cy * ax;
  k[6] = ay * bz - az * by;
  k[7] = az * bx - ax * bz;
  k[8] = ax * by - ay * bx;
  const det = ax * k[0]! + ay * k[1]! + az * k[2]!;
  const a = ax * ax + ay * ay + az * az;
  const b = bx * bx + by * by + bz * bz;
  const c = cx * cx + cy * cy + cz * cz;
  const tol = 1e-9 * Math.max(a, b, c);
  const conformal =
    Math.abs(a - b) <= tol &&
    Math.abs(a - c) <= tol &&
    Math.abs(ax * bx + ay * by + az * bz) <= tol &&
    Math.abs(ax * cx + ay * cy + az * cz) <= tol &&
    Math.abs(bx * cx + by * cy + bz * cz) <= tol;
  return { k, det, conformal, s2: (a + b + c) / 3 };
}

/** 묶음의 면 넓이를 배치 변환 뒤로(등각이면 배율²배, 아니면 면마다 |K·n|배) */
function placedArea(b: Batch, L: Linear): number {
  if (L.conformal) return b.area * L.s2;
  const k = L.k;
  let s = 0;
  for (let i = 0; i < b.fa.length; i++) {
    const x = b.fn[3 * i]!;
    const y = b.fn[3 * i + 1]!;
    const z = b.fn[3 * i + 2]!;
    s += b.fa[i]! * hypot3(k[0]! * x + k[3]! * y + k[6]! * z, k[1]! * x + k[4]! * y + k[7]! * z, k[2]! * x + k[5]! * y + k[8]! * z);
  }
  return s;
}

/** 태그마다 펼친 뒤 그린 면·모서리 수(화면 태그 목록용) */
export interface SkpTagStat {
  name: string;
  /** 기본 태그(Layer0·Untagged) */
  default: boolean;
  faces: number;
  edges: number;
  /** 태그 자신의 보임(0x3C8E, 폴더 보임과는 따로) — 모형이 태그 목록을 읽었을 때만 */
  visible?: boolean;
  /** 태그 색(0~1 RGBA, 태그 색 재질의 material.xml) */
  color?: [number, number, number, number];
  /** 든 태그 폴더(meta.tagFolders 차례) */
  folder?: number;
  /** 선 종류 이름(실선이면 없음) */
  lineStyle?: string;
  /** 선 종류가 실선이 아니면 true — 그 태그의 모서리 LineSet3d도 점선이다 */
  dashed?: boolean;
}

/** 재질마다 펼친 뒤 그린 면 수와 그 재질의 그물 id(화면 재질 목록용). 550차부터 그린 면이 없는 재질도 면 0으로 끝에 둔다 */
export interface SkpMaterialStat {
  /** 표시 이름(material.xml의 원래 이름), 재질이 없으면 '기본 재질' */
  name: string;
  /** model.dat의 재질 이름(= 꾸러미의 materials/<폴더> 이름). 재질이 없으면 없다 */
  folder?: string;
  color: [number, number, number, number];
  /** 550차: 파일의 불투명도(0~1) — 색의 알파가 바닥 0.15로 올린 값일 때만 */
  opacity?: number;
  /** 무늬(텍스처) 재질이면 true — 색은 무늬 평균색 */
  textured: boolean;
  /** 550차: 무늬 그림 한 장의 가로·세로(인치 — 무늬 재질만) */
  tile?: [number, number];
  /** 551차: 무늬 그림의 색을 재질 색으로 바꾼 재질(SketchUp 재질 편집 칸의 "Colorize") */
  colorized?: true;
  /** 3D에 무늬 그림을 입힌 그물이 있으면 그 무늬 id(Scene3d.textures) */
  texture?: string;
  faces: number;
  /** 이 재질을 뒷면에 칠한 면 수(앞면 재질이 다른 면 — 있을 때만) */
  backFaces?: number;
  /** 그린 면 넓이 합(세계, 장면 단위²) — 545차부터 backFaces의 면까지(면마다 한 번) */
  area: number;
  /** 559차: 뒷면이 이 재질인 면의 수와 넓이(앞면도 같은 재질인 면까지)와, 앞면이 이 재질인 면의 넓이 — 뒷면에 쓴 재질만(없으면 앞면 넓이 = area) */
  sides?: { back: number; backArea: number; frontArea: number };
  meshIds: string[];
  /**
   * meshIds 가운데 이 재질이 뒷면에만 칠해진 그물(앞면은 다른 재질 — 있을 때만). 517차: 화면은 면 고르기의 「재질」(앞면)·「뒷면 재질」을 이것으로 가른다
   * (전에는 meshIds만 보고 목록 차례로 덮어써, 뒷면 재질 줄이 뒤에 오면 앞면 대신 뒷면 재질을 「재질」로 보였다)
   */
  backMeshIds?: string[];
  /** 재질 속성 사전의 meta.attributes 차례(속성 사전이 있는 재질만) */
  attrs?: number;
}

/** 모형 바로 아래 그룹·컴포넌트 하나(outline 선택일 때) */
export interface SkpOutlineEntry {
  /** 인스턴스 이름, 없으면 정의 이름 */
  name: string;
  /** loose = 그룹·컴포넌트 밖, 모형에 바로 놓인 면·모서리 */
  kind: 'group' | 'component' | 'image' | 'loose';
  /** 컴포넌트 정의 이름 */
  definition?: string;
  /** 인스턴스의 태그 이름 */
  tag: string;
  faces: number;
  edges: number;
  /** 안쪽까지 그린 보통 면 넓이 합(세계, 장면 단위²) */
  area: number;
  /** 이 항목(안쪽 포함)만 담은 그물·모서리 묶음 id */
  ids: string[];
  /** meta.tree의 노드 차례(나무가 있을 때) */
  node?: number;
}

/**
 * 여러 단계 그룹·컴포넌트 나무(outline 선택일 때 meta.tree). 노드는 넓이 우선 차례라 부모가 먼저 오고,
 * 한 노드의 자식은 firstChild부터 childCount개가 이어진다. 형식 배열이라 워커에서 복사 없이 넘긴다.
 *
 * 항목 차례(item): 그물은 scene.meshes 차례, 모서리는 meshes.length + scene.lines 차례.
 */
export interface SkpTree {
  count: number;
  /** 부모 노드(-1 = 모형 바로 아래) */
  parent: Int32Array;
  /** 단계(1 = 모형 바로 아래) */
  depth: Uint8Array;
  /** 0 그룹 · 1 컴포넌트 · 2 그림 */
  kind: Uint8Array;
  /** TREE_HIDDEN · TREE_MORE */
  flags: Uint8Array;
  /** 인스턴스 이름('' = 이름 없음 → 화면은 정의 이름을 쓴다) */
  names: string[];
  /** definitionNames 차례 */
  definition: Int32Array;
  definitionNames: string[];
  /** 인스턴스 자기 태그(없거나 기본이면 기본 태그) — tagNames 차례 */
  tag: Int32Array;
  tagNames: string[];
  /** 안쪽까지 펼친 뒤 그린(보통) 면·모서리 수. 545차: 숨긴 노드는 제 수를 세고(전에는 0), 그 부모의 합에는 넣지 않는다 */
  faces: Uint32Array;
  edges: Uint32Array;
  /** 첫 자식 노드(-1 = 없음)와 자식 수 */
  firstChild: Int32Array;
  childCount: Uint32Array;
  /** 모형 바로 아래 노드 수(노드 0부터) */
  rootCount: number;
  /** 따로 나눈 노드면 안쪽까지의 그물 범위 [meshFirst, meshEnd)·모서리 범위(scene.lines 차례), 아니면 -1 */
  meshFirst: Int32Array;
  meshEnd: Int32Array;
  lineFirst: Int32Array;
  lineEnd: Int32Array;
  /** 노드 안쪽 전부의 구간 범위 [runFirst, runEnd) */
  runFirst: Uint32Array;
  runEnd: Uint32Array;
  /** 구간: 항목 차례·그 항목 안 시작(삼각형 또는 선분 차례)·그것을 낸 가장 안쪽 노드(-1 = 모형에 바로 놓인 형상) */
  runItem: Uint32Array;
  runStart: Uint32Array;
  runNode: Int32Array;
  /** 구간이 한도를 넘어 버렸으면 true(이때 run 배열은 비었다) */
  runsDropped: boolean;
  /** 항목마다 그것을 따로 가진 노드(-1 = 모형에 바로 놓인 형상) */
  itemOwner: Int32Array;
  /** 따로 나눈 가장 깊은 단계(0 = 나누지 않음) */
  splitDepth: number;
  /** 목록에 넣은 가장 깊은 단계 */
  listedDepth: number;
  /** 노드 한도로 더 깊은 단계를 넣지 않았는지 */
  unlisted: boolean;
}

/** 부드러운·숨긴 형상 항목(extras 선택일 때 meta.extraItems) */
export interface SkpExtraItems {
  soft: string[];
  hidden: string[];
  /** 552차: hidden 차례마다 숨은 까닭 — 1 숨긴 형상(면·모서리·주석) · 2 숨긴 인스턴스 안 · 3 둘 다(「숨긴 형상」·「숨긴 개체」 보기를 따로 켠다) */
  hiddenWhy: number[];
  softSegments: number;
  hiddenFaces: number;
  hiddenSegments: number;
  /** 552차: 그 가운데 까닭 2(숨긴 인스턴스 안의 보통 면·모서리) */
  objectFaces: number;
  objectSegments: number;
}

export interface BuildOptions {
  /** 그룹·컴포넌트마다 그물·모서리를 나누고 outline·나무를 적는다(기본 false — 나누지 않으면 그리기 호출이 적다) */
  outline?: boolean;
  /** 나눌 윗단계 인스턴스 수 한도(넘으면 나누지 않고 outlineSkipped에 수를 적는다) */
  maxOutline?: number;
  /** 깊은 단계 나누기의 항목 수 어림 한도 */
  maxSplitItems?: number;
  /** 나눌 단계를 정하며 삼각화한 정의를 들고 있을 바이트 한도(SPLIT_PREP_BUDGET_BYTES — 시험용) */
  splitPrepBudget?: number;
  /** 나무 노드 수 한도 */
  maxTreeNodes?: number;
  /** 구간 수 한도 */
  maxTreeRuns?: number;
  /** 단면 채우기 묶음을 나눌 때 상자 비교 수 한도(기본 MAX_CAP_TESTS — 시험용) */
  maxCapTests?: number;
  /** 부드러운 모서리·숨긴 형상을 따로 묶어 낸다(기본 false) */
  extras?: boolean;
  /** 형상 없이 이어지는 인스턴스 배치 수 한도(기본 MAX_PLACEMENTS) */
  maxPlacements?: number;
  /** 매끈한 모서리로 이어진 면의 꼭짓점 법선을 평균해 Mesh3d.normals로 낸다(기본 false — 끄면 예전과 같다) */
  smooth?: boolean;
  /** 주석(문자·치수·보조선·단면)을 펼친다(기본 true, 모형에 주석이 없으면 출력이 같다) */
  annotations?: boolean;
  /** 재질 없는 면의 색(기본 DEFAULT_FACE_COLOR) — 모형 스타일의 앞면 색을 넘긴다 */
  defaultFaceColor?: Rgba;
  /**
   * 재질 없는 뒷면의 색(모형 스타일의 뒷면 색). 주면 앞·뒤 재질이 다른 면을 따로 모아 그물에 뒷면 색·무늬(backColor·backTexture·backUvs)를 단다.
   * 없으면 재질 없는 뒷면은 앞면과 같은 색으로 둔다
   */
  defaultBackColor?: Rgba;
  /** 모서리 색(기본 EDGE_COLOR) — 모형 스타일의 모서리 색(ForegroundColor, SketchUp 스타일 "모서리 색: 모두 같게")을 넘긴다 */
  edgeColor?: Rgba;
  /**
   * 모서리 색 방식(SketchUp 스타일 "모서리 색: 재질별·축별"). 주면 보통 모서리 묶음(skp-edges-*·skp-reveal-edges-*)에 선분마다 정점 색(colors)을 단다:
   * 재질별은 모서리 재질 → 감싼 인스턴스 재질 → edgeColor, 축별은 axes(없으면 세계 축)와 나란하면 AXIS_EDGE_COLORS, 아니면 edgeColor. 없으면 예전과 같다
   */
  edgeColoring?: SkpEdgeColorMode;
  /** 축별 모서리 색의 축(모형 그리기 축 X·Y·Z 방향, 없으면 세계 축) */
  axes?: readonly (readonly number[])[];
  /** 큰 좌표 기준(장면 단위). 기본은 LARGE_COORD_INCH × scale(= 100 m). Infinity면 origin을 쓰지 않는다 */
  originThreshold?: number;
  /** 무늬를 입힐 재질(model.dat 재질 번호 → 무늬 id·한 장 크기). 없으면 무늬 좌표를 만들지 않는다 */
  textures?: ReadonlyMap<number, SceneTexture>;
  /** PBR 재질(model.dat 재질 번호 → 그물 PBR 필드 — 55차). 앞면 재질에만(코어 PBR은 앞면 재질만 쓴다) */
  pbr?: ReadonlyMap<number, ScenePbr>;
  /**
   * 무늬 좌표를 다는 정점 수 한도(넘으면 그 뒤 묶음은 무늬 없이 평균색). 516차부터 기본은 없음 — 전에는 600만(MAX_UV_VERTICES)이었는데,
   * 무늬 좌표는 정점마다 8~12바이트로 그 형상(펼친 면 정점 — 그때는 1,200만 한도가 있었고 528차에 뺐다)에 비례해 늘 뿐이라 따로 지키는 메모리가 없고
   * 넘는 무늬 재질 면만 평균색이 됐다(잰 값 README 516차: 무늬 면 정점 640만 장면 배열 238 MB 가운데 무늬 좌표 51 MB)
   */
  maxUvVertices?: number;
  /** 진행 알림(0~1) */
  onProgress?: (fraction: number) => void;
  /** 558차: 나무 노드마다 그 인스턴스의 배치 행렬(윗단계 기준)을 나무 정보에 낸다(기본 false — GLB 내보내기만 쓴다) */
  placements?: boolean;
  /** 584차: 그물과 모서리의 좌표를 64비트로 낸다(기본 false — 부품과 윤곽을 재는 워커만 쓴다). 32비트로는 원점에서 40 m 떨어지면 0.003 mm씩 어긋나 한 줄이던 점이 꺾인다 */
  fine?: boolean;
  /**
   * 펼치기에서 마지막 배치까지 놓은 정의의 정점·면·모서리 표(면 무늬 투영 포함)를 비운다 — 부르는 쪽이 모형을 다시 쓰지 않을 때
   * (skpToScene). 큰 모형에서 장면 배열이 쌓이는 동안 중간 모형 몫(수백 MB)을 놓는다. 기본 false(모형을 그대로 둔다)
   */
  releaseModel?: boolean;
}

export interface SceneParts {
  meshes: Mesh3d[];
  lines: LineSet3d[];
  bounds?: Box3;
  warnings: string[];
  stats: { triangles: number; segments: number; placements: number };
  /** 태그별 통계(모형의 태그 차례, 그릴 것이 없는 태그도 넣는다) */
  tags: SkpTagStat[];
  /** 재질별 통계(그린 면이 있는 재질만, 처음 나온 차례) */
  materials: SkpMaterialStat[];
  /** outline 선택일 때 윗단계 항목(첫 항목은 loose — 그릴 것이 있을 때만) */
  outline?: SkpOutlineEntry[];
  /** outline을 원했지만 윗단계 인스턴스가 한도보다 많아 나누지 않았으면 그 수 */
  outlineSkipped?: number;
  /** outline 선택일 때 여러 단계 나무 */
  tree?: SkpTree;
  /** extras 선택일 때 부드러운·숨긴 형상 항목 */
  extras?: SkpExtraItems;
  /** 출력 한도에 걸려 일부만 그렸는지 */
  limited?: boolean;
  /** 보조점(PointSet3d) */
  points: PointSet3d[];
  /**
   * 그물마다(meshes 차례) 면 경계: 면 k의 삼각형은 [runs[k], runs[k + 1])(마지막 면은 그물 끝까지). 면마다 삼각형을 이어 붙이므로
   * 고른 삼각형이 든 SketchUp 면 하나를 구간으로 찾는다(화면의 면 넓이·강조)
   */
  faceRuns: Uint32Array[];
  /** 모서리 묶음마다(lines 차례) 선분의 놓인 곡선 번호(meta.segmentCurves 꼴). 곡선이 없는 묶음은 null, 곡선이 하나도 없으면 없다 */
  segmentCurves?: (Int32Array | null)[];
  /** 보통 모서리 묶음에 정점 색으로 칠한 모서리 색 방식(edgeColoring을 주었고 칠한 모서리가 있을 때만) */
  edgeColoring?: SkpEdgeColorMode;
  /** 주석(모형에 주석이 있을 때만): meta.texts·dimensions·sectionPlanes·annotationItems 꼴 */
  texts?: SkpTextMeta[];
  dimensions?: SkpDimensionMeta[];
  sectionPlanes?: SkpSectionPlaneMeta[];
  annotationItems?: SkpAnnotationItems;
  /** 주석 선분 묶음마다 나무 노드 구간(meta.annotationRuns 꼴 — 나무가 있고 그룹·컴포넌트 안 주석이 있을 때만) */
  annotationRuns?: Record<string, { start: Uint32Array; node: Int32Array }>;
  /** 주석 선분 묶음마다 화면 크기로 그릴 끝 표시·연장선 넘침(meta.annotationMarks) */
  annotationMarks?: Record<string, SkpAnnotationMarks>;
  /** sectionPlanes 차례마다 단면 영구 번호(장면의 활성 단면 잇기용) */
  sectionPids?: (number | undefined)[];
  /**
   * model.pages 차례마다 그 장면이 숨기는 맨 위 주석 묶음(meta.pages[].hiddenAnnotations — 숨긴 형상을 기억하지 않는 장면은 undefined).
   * 장면이 숨기는 맨 위 주석이 있을 때만
   */
  pageAnnotations?: (number[] | undefined)[];
  /** 나무 노드·정의의 더 많은 정보(tree가 있을 때) */
  treeInfo?: SkpTreeInfo;
  /** 나무 노드마다 인스턴스 영구 번호(장면의 숨긴 개체 잇기용) */
  nodePids?: (number | undefined)[];
  /** 속성 사전 모음(meta.attributes)과 모형 속성 차례 */
  attributes?: SkpAttrDictsMeta[];
  modelAttrs?: number;
  /** 모형에서 숨겼지만 장면이 다시 보이는 인스턴스 노드와 그 안쪽을 보통 색으로 그린 항목(meta.revealItems — 516차부터 여러 노드가 한 항목을 함께 쓰고 노드 몫은 나무 구간) */
  revealItems?: { node: number; ids: string[] }[];
  /** meta.revealBacks */
  revealBacks?: Record<string, string>;
}

/** 넓이 우선으로 모은 나무(펼치기 전). 561차: 앞 판과 견주기(compare.ts)가 같은 노드 차례를 쓰려고 내보낸다 */
export interface TreeBuild {
  n: number;
  parent: number[];
  depth: number[];
  inst: SkpInstance[];
  ents: SkpEntities[];
  hidden: boolean[];
  firstChild: number[];
  childCount: number[];
  more: boolean[];
  rootCount: number;
  listedDepth: number;
  unlisted: boolean;
}

/** 펼칠 자식 인스턴스(emit과 같은 거르기·차례). anc: 조상(자기 포함) 요소 묶음, most(621차): 이만큼 모으면 그친다 */
function childrenOf(model: SkpModel, ents: SkpEntities, anc: Set<SkpEntities>, depth: number, extras: boolean, most = Infinity): { inst: SkpInstance; ents: SkpEntities }[] {
  const out: { inst: SkpInstance; ents: SkpEntities }[] = [];
  if (depth >= MAX_DEPTH) return out;
  for (const inst of ents.instances) {
    if (inst.flags & FLAG_HIDDEN && !extras) continue;
    const def = model.definitions.get(inst.definition);
    if (!def || anc.has(def.entities)) continue;
    out.push({ inst, ents: def.entities });
    if (out.length >= most) break;
  }
  return out;
}

/** 모형 → 나무(노드가 없으면 n = 0). meta.tree의 노드 차례가 이것이다 */
export function modelTree(model: SkpModel, extras: boolean, maxNodes = MAX_TREE_NODES): TreeBuild {
  const t: TreeBuild = {
    n: 0,
    parent: [],
    depth: [],
    inst: [],
    ents: [],
    hidden: [],
    firstChild: [],
    childCount: [],
    more: [],
    rootCount: 0,
    listedDepth: 0,
    unlisted: false,
  };
  const ancOf = (i: number): Set<SkpEntities> => {
    const s = new Set<SkpEntities>([model.root]);
    for (let k = i; k >= 0; k = t.parent[k]!) s.add(t.ents[k]!);
    return s;
  };
  let level: number[] = [-1];
  for (let d = 0; level.length; d++) {
    const next: { p: number; inst: SkpInstance; ents: SkpEntities }[] = [];
    const kids = new Map<number, number>();
    for (const p of level) {
      const ents = p < 0 ? model.root : t.ents[p]!;
      // 621차: 한도를 넘은 것을 안 다음에는 저마다 안쪽이 있는지만 본다. 전에는 넘는 단계를 모두 지은 뒤 버려, 2만 × 2만으로 품은 파일(인스턴스 4만 개)이 한도에 닿기 전에 메모리를 다 썼다
      const room = maxNodes - t.n - next.length;
      const ch = childrenOf(model, ents, ancOf(p), d, extras, Math.max(1, room + 1));
      kids.set(p, ch.length);
      if (room >= 0) for (const c of ch) next.push({ p, inst: c.inst, ents: c.ents });
    }
    if (!next.length) break;
    if (t.n + next.length > maxNodes) {
      t.unlisted = true;
      for (const p of level) if (p >= 0 && (kids.get(p) ?? 0) > 0) t.more[p] = true;
      break;
    }
    const added: number[] = [];
    for (const c of next) {
      const i = t.n++;
      t.parent.push(c.p);
      t.depth.push(d + 1);
      t.inst.push(c.inst);
      t.ents.push(c.ents);
      t.hidden.push((c.p >= 0 && t.hidden[c.p]!) || (c.inst.flags & FLAG_HIDDEN) !== 0);
      t.firstChild.push(-1);
      t.childCount.push(0);
      t.more.push(false);
      if (c.p >= 0) {
        if (t.firstChild[c.p]! < 0) t.firstChild[c.p] = i;
        t.childCount[c.p]!++;
      } else t.rootCount++;
      added.push(i);
    }
    t.listedDepth = d + 1;
    level = added;
  }
  return t;
}

/**
 * 중간 모형을 펼친다. scale은 인치 → 장면 단위 배율.
 * materials는 재질 이름 → 정보(material.xml에서 읽은 색).
 */
export function buildSceneParts(model: SkpModel, materials: Map<string, SkpMaterialInfo>, scale = 1, opts: BuildOptions = {}): SceneParts {
  const warnings: string[] = [];
  const counter = { failed: 0 };
  const extras = !!opts.extras;
  const smooth = !!opts.smooth;
  const annotate = opts.annotations !== false;
  const maxPlacements = opts.maxPlacements ?? MAX_PLACEMENTS;
  const defaultColor = opts.defaultFaceColor ?? DEFAULT_FACE_COLOR;
  const defaultBack = opts.defaultBackColor ?? null;
  const edgeColor = opts.edgeColor ?? EDGE_COLOR;
  const edgeColoring = opts.edgeColoring === 'material' || opts.edgeColoring === 'axis' ? opts.edgeColoring : null;
  /** 축별: 축 방향(단위 벡터, 쓸 수 없으면 세계 축) */
  const axisDirs = [0, 1, 2].map((k) => {
    const v = opts.axes?.[k];
    const l = v ? Math.hypot(v[0]!, v[1]!, v[2]!) : 0;
    return v && l > 0 && Number.isFinite(l) ? [v[0]! / l, v[1]! / l, v[2]! / l] : [k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0];
  });
  let edgeColored = false;

  // ── 진행: 삼각화한 면 수(정의마다 한 번)와 펼친 배치 수의 반반 ──
  const totalFaces = Math.max(1, model.counts.faces);
  let facesDone = 0;
  let placementsTotal = 1;
  let lastProgress = 0;
  let placements = 0;
  const report = (placementsNow: number): void => {
    if (!opts.onProgress) return;
    const f = 0.5 * Math.min(1, facesDone / totalFaces) + 0.5 * Math.min(1, placementsNow / placementsTotal);
    if (f < lastProgress + 0.005) return;
    lastProgress = f;
    try {
      opts.onProgress(f);
    } catch {
      /* 알림 쪽 오류는 무시 */
    }
  };
  const onFaces = opts.onProgress
    ? (n: number): void => {
        facesDone += n;
        report(placements);
      }
    : undefined;

  // 무늬: 물려받을 무늬 재질(인스턴스 재질)이 하나라도 있을 때만 정의마다 평면 좌표를 구해 둔다
  const texMap = opts.textures && opts.textures.size ? opts.textures : null;
  const pbrMap = opts.pbr && opts.pbr.size ? opts.pbr : null;
  let prepTex: PrepTex | null = null;
  if (texMap) {
    let inherits = false;
    const scan = (e: SkpEntities): void => {
      for (const inst of e.instances) if (inst.material !== undefined && texMap.has(inst.material)) inherits = true;
    };
    scan(model.root);
    for (const d of model.definitions.values()) if (!inherits) scan(d.entities);
    prepTex = { tile: (m) => texMap.get(m), plane: inherits, flat: 0, singular: 0 };
  }
  const maxUv = opts.maxUvVertices ?? Infinity;
  let uvVerts = 0;
  let uvLimited = false;

  // 정의마다 삼각화해 둔 것(Prepared). 펼치기에서 그 정의의 마지막 배치를 놓으면 놓는다(release — 큰 모형에서 장면 배열과
  // 함께 수백 MB가 되던 몫). 놓은 뒤 다시 필요해지면(남은 배치 어림이 모자랄 때) 다시 준비하되, 같은 값이 나오므로
  // 경고 수(삼각화 실패·무늬 투영)와 진행은 처음 준비할 때만 센다
  const cache = new Map<SkpEntities, Prepared>();
  const preparedOnce = new Set<SkpEntities>();
  const volumes = new Map<SkpEntities, number | undefined>();
  const quietCounter = { failed: 0 };
  const quietTex: PrepTex | null = prepTex && { tile: prepTex.tile, plane: prepTex.plane, flat: 0, singular: 0 };
  /** releaseModel로 표를 비운 묶음(다시 준비할 수 없다 — 남은 배치 어림이 맞으면 일어나지 않는다) */
  const emptied = new Set<SkpEntities>();
  /** 나눌 단계를 정할 때 묶음 열쇠만 셈하고(prepareKeys) 아직 삼각화하지 않은 묶음 — 끝까지 옮기지 않으면 끝에 한 번 삼각화해 경고 수를 센다 */
  const keysOnly = new Set<SkpEntities>();
  /** 열쇠만 셀 때 구해 둔 닫힌 입체 정보(prepareKeys — 장면에 옮길 때 prepare가 다시 구하지 않게, 36차) */
  const solids = new Map<SkpEntities, SolidInfo>();
  const prep = (e: SkpEntities): Prepared => {
    let p = cache.get(e);
    if (!p) {
      if (emptied.has(e)) throw new Error('표를 비운 정의를 다시 삼각화하려 했습니다');
      const again = preparedOnce.has(e);
      p = prepare(e, model.defaultLayer, again ? quietCounter : counter, extras, smooth, again ? undefined : onFaces, again ? quietTex : prepTex, edgeColoring === 'material', solids.get(e));
      solids.delete(e);
      cache.set(e, p);
      if (!again) {
        preparedOnce.add(e);
        volumes.set(e, p.volume);
        keysOnly.delete(e);
      }
    }
    return p;
  };
  /** 정의 부피(준비한 적이 있으면 놓았어도 다시 준비하지 않는다) */
  const volumeOf = (e: SkpEntities): number | undefined => (preparedOnce.has(e) ? volumes.get(e) : prep(e).volume);

  const colorOf = (id: number | undefined): Rgba => {
    if (id === undefined) return defaultColor;
    const name = model.materials.get(id);
    const info = name !== undefined ? materials.get(name) : undefined;
    return info ? info.color : DEFAULT_FACE_COLOR;
  };
  const layerName = (id: number): string =>
    model.layers.get(id) ?? (model.defaultLayer !== undefined ? model.layers.get(model.defaultLayer) : undefined) ?? 'Layer0';
  const defaultTagName = (model.defaultLayer !== undefined ? model.layers.get(model.defaultLayer) : undefined) ?? 'Layer0';

  // 진행 어림용 전체 배치 수(정의마다 한 번 세어 곱한다, 순환은 0으로). 528차: 배치 한도는 형상 없이 이어진 배치만 세므로 전체 수를 그 한도로 줄이지 않는다
  // (기하급수로 불어나는 수는 안전한 정수에서 멈춤 — 그런 파일은 진행이 거의 0에 머물다 끝난다)
  if (opts.onProgress) {
    const memo = new Map<SkpEntities, number>();
    const visiting = new Set<SkpEntities>();
    const count = (e: SkpEntities): number => {
      const m = memo.get(e);
      if (m !== undefined) return m;
      if (visiting.has(e)) return 0;
      visiting.add(e);
      let c = 0;
      for (const inst of e.instances) {
        if (inst.flags & FLAG_HIDDEN && !extras) continue;
        const def = model.definitions.get(inst.definition);
        if (def && def.entities !== e) c = Math.min(Number.MAX_SAFE_INTEGER, c + 1 + count(def.entities));
      }
      visiting.delete(e);
      memo.set(e, c);
      return c;
    };
    placementsTotal = Math.max(1, Math.min(Number.MAX_SAFE_INTEGER, 1 + count(model.root)));
  }

  // ── 나무(넓이 우선, 단계 단위로 노드 한도까지) ──
  let tb: TreeBuild | null = null;
  let visibleTop = 0;
  if (opts.outline) {
    for (const c of childrenOf(model, model.root, new Set([model.root]), 0, extras)) if (!(c.inst.flags & FLAG_HIDDEN)) visibleTop++;
    const t = modelTree(model, extras, opts.maxTreeNodes ?? MAX_TREE_NODES);
    if (t.n > 0) tb = t;
  }

  // ── 나눌 단계 정하기 ──
  let splitDepth = 0;
  let outlineSkipped = 0;
  if (opts.outline) {
    if (visibleTop > (opts.maxOutline ?? MAX_OUTLINE_ENTRIES)) outlineSkipped = visibleTop;
    else if (tb) {
      const t = tb;
      splitDepth = 1;
      const budget = opts.maxSplitItems ?? MAX_SPLIT_ITEMS;
      // 정의 자기 형상의 묶음 수와 묶음 열쇠: 나누기만 정하려고 정의마다 삼각화한다. 그 삼각화는 모두 합쳐 SPLIT_PREP_BUDGET_BYTES까지만 들고
      // 넘는 것은 곧바로 놓는다(장면에 옮길 때 다시 삼각화한다 — 큰 모형에서 모든 정의의 삼각화를 함께 들고 펼치기를 시작하던 몫이 장면 만들기
      // 최고치였다. 작은 모형은 예전처럼 한 번만 삼각화한다). 앞서 준비해 둔 것은 그대로 둔다.
      // 33차: 한도를 넘을 정의(위 한도 preparedBound로 어림)는 통째로 삼각화했다 놓지 않고 열쇠만 센다(prepareKeys — 삼각화가 되는지만 본다)
      const prepBudget = opts.splitPrepBudget ?? SPLIT_PREP_BUDGET_BYTES;
      let held = 0;
      const ownMemo = new Map<SkpEntities, PreparedKeys>();
      const ownOf = (e: SkpEntities): PreparedKeys => {
        let r = ownMemo.get(e);
        if (!r) {
          const had = cache.has(e);
          // 33차: 들고 있을 몫(위 한도 preparedBound)이 남지 않은 정의는 묶음 열쇠만 셈한다(prepareKeys — 같은 열쇠, 장면에 옮길 때 한 번만 삼각화)
          if (!had && held + preparedBound(e) > prepBudget) {
            r = prepareKeys(e, model.defaultLayer, extras, solids);
            if (!preparedOnce.has(e)) keysOnly.add(e);
          } else {
            const p = prep(e);
            r = preparedKeys(p);
            if (!had) {
              const bytes = preparedBytes(p);
              if (held + bytes > prepBudget) {
                cache.delete(e);
                freePrepared(p);
              } else held += bytes;
            }
          }
          ownMemo.set(e, r);
        }
        return r;
      };
      const own = (e: SkpEntities): number => ownOf(e).n;
      const subMemo = new Map<SkpEntities, Set<string>>();
      const visiting = new Set<SkpEntities>();
      const subKeys = (e: SkpEntities): Set<string> => {
        const m = subMemo.get(e);
        if (m) return m;
        const s = new Set<string>();
        if (visiting.has(e)) return s;
        visiting.add(e);
        for (const k of ownOf(e).keys) s.add(k);
        for (const inst of e.instances) {
          if (s.size > 512) break;
          if (inst.flags & FLAG_HIDDEN && !extras) continue;
          const def = model.definitions.get(inst.definition);
          if (def && def.entities !== e) for (const k of subKeys(def.entities)) s.add(k);
        }
        visiting.delete(e);
        subMemo.set(e, s);
        return s;
      };
      const rootOwn = own(model.root);
      const itemsAt = (D: number): number => {
        let items = rootOwn;
        for (let i = 0; i < t.n; i++) {
          const d = t.depth[i]!;
          if (d < D) items += own(t.ents[i]!);
          else if (d === D) items += subKeys(t.ents[i]!).size;
          else break;
          if (items > budget) break;
        }
        return items;
      };
      for (let D = 2; D <= t.listedDepth; D++) {
        if (itemsAt(D) > budget) break;
        splitDepth = D;
      }
    } else if (visibleTop > 0) outlineSkipped = visibleTop;
  }

  // ── 단계보다 깊어도 따로 나눌 노드: 단면 평면이 든 그룹·컴포넌트, "항상 카메라 보기" 컴포넌트(한도 안에서 넓이 우선 차례) ──
  const forced = new Set<number>();
  if (tb && splitDepth >= 1)
    for (let i = 0; i < tb.n && forced.size < MAX_FORCED_SPLITS; i++) {
      if (tb.depth[i]! <= splitDepth || tb.hidden[i]) continue;
      const ents = tb.ents[i]!;
      if (ents.sections?.length || model.definitions.get(tb.inst[i]!.definition)?.behavior?.alwaysFaceCamera) forced.add(i);
    }

  /** 무늬 좌표를 쌓는 곳(앞면은 묶음 자신, 뒷면은 bk.back) */
  interface UvSink {
    /** 무늬 재질이면 무늬 좌표(정점마다 uvStride값). 한도에 걸리면 null로 버린다 */
    uv: F32 | null;
    uvStride: 2 | 3;
  }
  /** 앞과 다른 뒷면: 뒷면 재질(undefined = 스타일 뒷면 색)과 그 무늬 좌표 */
  interface BackSide extends UvSink {
    mat: number | undefined;
  }
  interface Bucket extends UvSink {
    serial: number;
    slot: number;
    /** 0 보통, 그 밖은 숨은 까닭(SkpExtraItems.hiddenWhy — 1 숨긴 면 · 2 숨긴 인스턴스 안 · 3 둘 다) */
    cls: number;
    layer: number;
    mat: number | undefined;
    pos: F32;
    idx: U32;
    faces: number;
    /** 면 넓이 합(세계, 장면 단위²) */
    area: number;
    /** 꼭짓점 법선(이어 칠한 면이 처음 들어올 때 만든다) */
    nrm?: F32;
    /** 큰 좌표면 묶음 원점(처음 넣을 때 정한다, null = 원점 없음) */
    origin?: [number, number, number] | null;
    /** 면마다 첫 삼각형 차례(SketchUp 면 하나 = 이어진 삼각형 구간) */
    fs: U32;
    /** 닫힌 입체 배치만 모은 묶음(단면 채우기 묶음 capGroup = 칸마다 하나, 겹치는 입체는 cap번째 묶음) */
    closed: boolean;
    /** 칸 안 채우기 묶음 번호(0 = 예전과 같은 skp-solid-<칸>) */
    cap: number;
    /** 앞과 다른 뒷면(없으면 양면이 앞면 재질) */
    back: BackSide | null;
    /** "항상 카메라 보기" 배치(그 배치만 모은 묶음 — 코어 billboard) */
    bb: Billboard | null;
    /** 547차: 숨긴 면의 앞과 다른 뒷면 재질(이름만 — 흐린 그림은 앞면 색 그대로) */
    ghostBack?: number;
  }
  /** 카메라를 보는 컴포넌트 배치: 묶음 열쇠 꼬리, 세계 원점(Z축 둘레로 돈다)과 저장된 앞 방향(컴포넌트 −Y) */
  interface Billboard {
    key: string;
    slot: number;
    origin: [number, number, number];
    front: [number, number, number];
    /** 그 배치의 보통 모서리(세계 좌표, 태그마다 — 같은 태그의 첫 그물의 윤곽선으로 함께 돌린다) */
    edges: Map<number, number[]>;
  }
  interface LineBucket {
    serial: number;
    slot: number;
    cls: LineCls;
    layer: number;
    pos: F32;
    origin?: [number, number, number] | null;
    /** 선분마다 놓인 곡선 번호(-1 = 곡선 아님) — 곡선 선분이 처음 들어올 때 만든다 */
    curves: I32 | null;
    /** 모서리 색 방식(재질별·축별)으로 칠하는 보통 모서리 묶음이면 정점 색(선분마다 rgba 둘) */
    colors?: F32;
  }
  const originLimit = opts.originThreshold ?? LARGE_COORD_INCH * Math.abs(scale);
  const cellSize = originLimit * 10;
  /** 덧붙일 형상의 첫 정점(변환 뒤)이 멀면 그 점을 반올림한 원점과 칸 열쇠, 가까우면 null */
  const farCell = (src: Float64Array, m: Float64Array): { key: string; origin: [number, number, number] } | null => {
    if (!(originLimit < Infinity) || src.length < 3) return null;
    const x = src[0]!;
    const y = src[1]!;
    const z = src[2]!;
    let w = m[3]! * x + m[7]! * y + m[11]! * z + m[15]!;
    if (!w) w = 1;
    const X = (m[0]! * x + m[4]! * y + m[8]! * z + m[12]!) / w;
    const Y = (m[1]! * x + m[5]! * y + m[9]! * z + m[13]!) / w;
    const Z = (m[2]! * x + m[6]! * y + m[10]! * z + m[14]!) / w;
    if (!(Math.max(Math.abs(X), Math.abs(Y), Math.abs(Z)) > originLimit)) return null;
    return { key: `@${Math.round(X / cellSize)},${Math.round(Y / cellSize)},${Math.round(Z / cellSize)}`, origin: [Math.round(X), Math.round(Y), Math.round(Z)] };
  };
  const newPos = (): F32 => (opts.fine ? (new F64() as unknown as F32) : new F32());
  const buckets = new Map<string, Bucket>();
  const lineBuckets = new Map<string, LineBucket>();
  let serials = 0;

  // 칸(slot): 0은 모형에 바로 놓인 형상, 나눈 노드는 깊이 우선 앞차례로 1부터 → 노드 안쪽의 칸은 [slot, slotEnd)로 이어진다
  const T = tb;
  const nodeSlot = T ? new Int32Array(T.n).fill(-1) : null;
  const nodeSlotEnd = T ? new Int32Array(T.n).fill(-1) : null;
  const slotNode: number[] = [-1];
  const runFirst = T ? new Uint32Array(T.n) : null;
  const runEnd = T ? new Uint32Array(T.n) : null;
  const ownFaces = T ? new Float64Array(T.n) : null;
  const ownEdges = T ? new Float64Array(T.n) : null;
  const ownArea = T ? new Float64Array(T.n) : null;
  // "항상 카메라 보기" 배치
  let billboards = 0;
  let billboardsSkipped = 0;
  const billboardList: Billboard[] = [];
  /** 그물 윤곽선으로 옮긴 모서리 수(태그마다 — 태그 통계) */
  const bbEdgeCount = new Map<string, number>();
  /** 배치의 앞 방향: 컴포넌트 −Y(SketchUp 앞 뷰에서 보이는 쪽)를 세계로 옮겨 수평으로 */
  const frontOf = (m: Float64Array): [number, number, number] => {
    const x = -m[4]!;
    const y = -m[5]!;
    const l = Math.hypot(x, y);
    return l > 1e-12 ? [x / l, y / l, 0] : [0, -1, 0];
  };
  /** 노드마다 SketchUp 입체면 부피(장면 단위³ — 정의 부피 × 배치 변환 행렬식), 아니면 NaN */
  const nodeVolume = T ? new Float64Array(T.n).fill(NaN) : null;
  /** 545차: 노드마다 배치 변환(바깥 그룹까지 곱한 것)의 축 배율 셋 — 크기 줄용. 넓이·부피와 같은 배율(전에는 제 인스턴스 배율만이라 2배로 늘린 그룹 안은 크기만 절반) */
  const nodeAxis = T ? new Float64Array(3 * T.n) : null;
  /** 547차: 크기가 어림인 노드와 그 축 셋(meta.treeInfo.looseNodes·looseAxes) */
  const looseNodes = new U32(16);
  const looseAxes = new F32();
  const runItem = new U32(T ? 4096 : 1);
  const runStart = new U32(T ? 4096 : 1);
  const runNode1 = new U32(T ? 4096 : 1);
  const maxRuns = opts.maxTreeRuns ?? MAX_TREE_RUNS;
  let runsDropped = false;
  let lastRunSerial = -1;
  let lastRunNode = -2;
  const addRun = (serial: number, start: number, node: number): void => {
    // 516차부터 장면이 다시 보이는 숨김 인스턴스의 두 번째 그림(reveal)도 그 노드 몫 구간을 남긴다(전에는 노드 −2로 넣지 않고 노드마다 따로 그물)
    if (!T || runsDropped || node < -1) return;
    if (serial === lastRunSerial && node === lastRunNode) return;
    if (runItem.n >= maxRuns) {
      runsDropped = true;
      return;
    }
    runItem.push(serial);
    runStart.push(start);
    runNode1.push(node + 1);
    lastRunSerial = serial;
    lastRunNode = node;
  };

  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  let placementsStopped = false;
  /** 형상(면·모서리·주석)을 내지 않고 이어진 배치 수(528차 — maxPlacements에 닿으면 멈춘다) */
  let bare = 0;
  let missingDefs = 0;
  let cycles = 0;
  /** 434차: 겹친 배치를 곱한 세계 자리가 넘쳐 그리지 않은 배치 수(경고는 386차 읽기와 같은 원문) */
  let overflowPlacements = 0;

  // ── 단면 채우기 묶음 나누기: 칸마다 묶음별 범위 상자 모음(겹치는 닫힌 입체 배치는 다른 묶음) ──
  const localBoxes = new Map<Prepared, Float64Array>();
  /** 배치의 세계 범위 상자(정의의 보통 면 범위 상자 여덟 구석을 옮긴 것 — 돌린 배치는 조금 넉넉하다) */
  const placedBox = (p: Prepared, m: Float64Array): Float64Array => {
    let lb = localBoxes.get(p);
    if (!lb) {
      lb = Float64Array.from([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
      for (const b of p.batches)
        for (let i = 0; i < b.pos.length; i += 3)
          for (let k = 0; k < 3; k++) {
            const v = b.pos[i + k]!;
            if (v < lb[k]!) lb[k] = v;
            if (v > lb[3 + k]!) lb[3 + k] = v;
          }
      localBoxes.set(p, lb);
    }
    // 53차: 구석마다 [X, Y, Z].entries() 배열·반복자를 만들지 않고 바로 견준다(닫힌 입체 배치마다 — 같은 값)
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let c = 0; c < 8; c++) {
      const x = lb[c & 1 ? 3 : 0]!, y = lb[c & 2 ? 4 : 1]!, z = lb[c & 4 ? 5 : 2]!;
      let w = m[3]! * x + m[7]! * y + m[11]! * z + m[15]!;
      if (!w) w = 1;
      const X = (m[0]! * x + m[4]! * y + m[8]! * z + m[12]!) / w;
      const Y = (m[1]! * x + m[5]! * y + m[9]! * z + m[13]!) / w;
      const Z = (m[2]! * x + m[6]! * y + m[10]! * z + m[14]!) / w;
      if (X < x0) x0 = X;
      if (X > x1) x1 = X;
      if (Y < y0) y0 = Y;
      if (Y > y1) y1 = Y;
      if (Z < z0) z0 = Z;
      if (Z > z1) z1 = Z;
    }
    const out = new Float64Array(6);
    out[0] = x0;
    out[1] = y0;
    out[2] = z0;
    out[3] = x1;
    out[4] = y1;
    out[5] = z1;
    return out;
  };
  const capSets = new Map<number, BoxSet[]>();
  const capBudget = { left: opts.maxCapTests ?? MAX_CAP_TESTS };
  /** 닫힌 입체 배치의 채우기 묶음 번호: 범위 상자가 겹치지 않는 첫 묶음(없거나 비교 한도를 넘으면 0 — 예전과 같다) */
  const capOf = (slot: number, box: Float64Array): number => {
    for (let k = 0; k < 6; k++) if (!Number.isFinite(box[k])) return 0;
    let sets = capSets.get(slot);
    if (!sets) capSets.set(slot, (sets = []));
    for (let g = 0; g < MAX_CAP_SPLITS; g++) {
      const set = sets[g] ?? (sets[g] = new BoxSet());
      const hit = set.size ? set.overlaps(box, capBudget) : false;
      if (hit === null) return 0;
      if (!hit) {
        set.add(box);
        return g;
      }
    }
    sets[0]!.add(box);
    return 0;
  };

  const put = (dst: F32, src: Float64Array, m: Float64Array, bounds: boolean, origin?: [number, number, number] | null): void => {
    dst.reserve(src.length);
    const a = dst.a;
    let n = dst.n;
    const affine = m[3] === 0 && m[7] === 0 && m[11] === 0 && m[15] === 1;
    const ox = origin ? origin[0] : 0;
    const oy = origin ? origin[1] : 0;
    const oz = origin ? origin[2] : 0;
    // 53차: 행렬 값과 장면 범위는 정점마다 배열에서 다시 읽지 않고 지역 값으로(같은 식·같은 차례라 값은 같다)
    const m0 = m[0]!, m1 = m[1]!, m2 = m[2]!, m3 = m[3]!, m4 = m[4]!, m5 = m[5]!, m6 = m[6]!, m7 = m[7]!;
    const m8 = m[8]!, m9 = m[9]!, m10 = m[10]!, m11 = m[11]!, m12 = m[12]!, m13 = m[13]!, m14 = m[14]!, m15 = m[15]!;
    let x0 = min[0], y0 = min[1], z0 = min[2], x1 = max[0], y1 = max[1], z1 = max[2];
    for (let i = 0; i < src.length; i += 3) {
      const x = src[i]!;
      const y = src[i + 1]!;
      const z = src[i + 2]!;
      let X = m0 * x + m4 * y + m8 * z + m12;
      let Y = m1 * x + m5 * y + m9 * z + m13;
      let Z = m2 * x + m6 * y + m10 * z + m14;
      if (!affine) {
        const w = m3 * x + m7 * y + m11 * z + m15;
        if (w !== 0) {
          X /= w;
          Y /= w;
          Z /= w;
        }
      }
      // 원점은 double로 뺀 뒤 float32로 적는다(큰 좌표에서도 묶음 안 상대 좌표는 정밀하게)
      a[n++] = X - ox;
      a[n++] = Y - oy;
      a[n++] = Z - oz;
      if (!bounds) continue;
      if (X < x0) x0 = X;
      if (Y < y0) y0 = Y;
      if (Z < z0) z0 = Z;
      if (X > x1) x1 = X;
      if (Y > y1) y1 = Y;
      if (Z > z1) z1 = Z;
    }
    if (bounds) {
      min[0] = x0;
      min[1] = y0;
      min[2] = z0;
      max[0] = x1;
      max[1] = y1;
      max[2] = z1;
    }
    dst.n = n;
  };

  /**
   * 묶음의 뒷면: 앞면 재질(자기 → 물려받기)과 뒷면 재질(자기 → 물려받기)이 같으면 null(양면이 앞면 재질 — 뒷면 재질이 없는데 스타일 뒷면 색을 모를 때도),
   * 다르면 뒷면 재질(undefined = 스타일 뒷면 색).
   * 554차: 같은 무늬 재질이어도 두 쪽의 무늬 자리가 다르면 뒷면 재질 — 전에는 뒷면이 앞면 무늬 자리로 그려져, 앞만 옮기거나 돌린 간판·그림의 뒤가 다르게 보였다
   */
  const sideBack = (b: Batch, inhMat: number | undefined): number | undefined | null => {
    const front = b.mat >= 0 ? b.mat : inhMat;
    const back = b.back >= 0 ? b.back : inhMat;
    // 재질 없는 뒷면인데 스타일 뒷면 색을 모르면 앞면과 같게
    if (back === undefined && !defaultBack) return null;
    return front === back && front !== undefined && !(b.apart && texMap?.has(front) && !texMap.get(front)!.uvOnly) ? null : back;
  };
  /** 숨긴 형상의 뒷면 재질 이름용(앞과 다른 재질일 때만) */
  const ghostBackOf = (b: Batch, inhMat: number | undefined): number | undefined => {
    const back = sideBack(b, inhMat) ?? undefined;
    return back === (b.mat >= 0 ? b.mat : inhMat) ? undefined : back;
  };
  /** back: 앞과 다른 뒷면 재질(undefined = 스타일 뒷면 색), null = 뒷면도 앞면 재질 */
  const newBack = (back: number | undefined | null): BackSide | null =>
    back === null ? null : { mat: back, uv: back !== undefined && texMap?.has(back) && !texMap.get(back)!.uvOnly ? new F32() : null, uvStride: 2 };
  const faceBucket = (
    slot: number,
    cls: number,
    layer: number,
    mat: number | undefined,
    far: ReturnType<typeof farCell>,
    closed: boolean,
    // 기본값을 두지 않는다: undefined(스타일 뒷면 색)를 넘기면 기본값 null로 바뀌기 때문
    back: number | undefined | null,
    bb: Billboard | null = null,
    cap = 0,
    ghostBack?: number,
  ): Bucket => {
    // 보통(가까운) 형상의 열쇠는 예전과 같다(기본 호출 출력이 바뀌지 않게). 닫힌 입체는 따로(|c), 앞과 다른 뒷면은 그 재질(|b),
    // 카메라를 보는 배치는 배치마다(|bb), 먼 형상은 칸 열쇠를 붙인다
    const key =
      (cls ? `${slot}|h${cls}|${layer}|${mat ?? 'd'}` : `${slot}|${layer}|${mat ?? 'd'}`) +
      (closed ? (cap ? `|c${cap}` : '|c') : '') +
      (back !== null ? `|b${back ?? 'd'}` : '') +
      (ghostBack !== undefined ? `|g${ghostBack}` : '') +
      (bb ? bb.key : '') +
      (far ? far.key : '');
    let bk = buckets.get(key);
    if (!bk)
      buckets.set(
        key,
        (bk = {
          serial: serials++,
          slot,
          cls,
          layer,
          mat,
          pos: newPos(),
          idx: new U32(),
          faces: 0,
          area: 0,
          origin: far ? far.origin : null,
          uv: mat !== undefined && texMap?.has(mat) ? new F32() : null,
          uvStride: 2,
          fs: new U32(64),
          closed,
          cap: closed ? cap : 0,
          back: newBack(back),
          bb,
          ghostBack,
        }),
      );
    return bk;
  };
  const lineBucket = (slot: number, cls: LineCls, layer: number, far: ReturnType<typeof farCell>): LineBucket => {
    const key = (cls === 0 ? `${slot}|${layer}` : `${slot}|${cls === 1 ? 's' : `x${cls}`}|${layer}`) + (far ? far.key : '');
    let lb = lineBuckets.get(key);
    if (!lb) {
      lineBuckets.set(key, (lb = { serial: serials++, slot, cls, layer, pos: newPos(), origin: far ? far.origin : null, curves: null }));
      if (edgeColoring && cls === 0) lb.colors = new F32();
    }
    return lb;
  };
  /** 묶음의 무늬 좌표를 3값으로 넓힌다(원근 무늬가 처음 들어올 때, q = 1을 끼운다) */
  const widenUv = (bk: UvSink): void => {
    const old = bk.uv!;
    const nv = old.n / 2;
    const w = new F32();
    w.reserve(nv * 3);
    for (let i = 0; i < nv; i++) {
      w.a[i * 3] = old.a[i * 2]!;
      w.a[i * 3 + 1] = old.a[i * 2 + 1]!;
      w.a[i * 3 + 2] = 1;
    }
    w.n = nv * 3;
    bk.uv = w;
    bk.uvStride = 3;
  };
  /**
   * 무늬 좌표 덧붙이기. src: 자기 재질 무늬 좌표(stride 2·3) 또는 물려받은 재질용 평면 좌표와 무늬 크기 역수(scale).
   * src가 없으면(그럴 일은 없지만) 0으로 채워 정점 수를 맞춘다
   */
  const appendUv = (bk: UvSink, nv: number, src: { arr: Float32Array; stride: 2 | 3; scale?: [number, number] } | null): void => {
    if (!bk.uv) return;
    if (uvVerts + nv > maxUv) {
      // 한도: 이 묶음은 무늬 없이(평균색) 그린다
      bk.uv = null;
      uvLimited = true;
      return;
    }
    uvVerts += nv;
    if (src && src.stride === 3 && bk.uvStride === 2) widenUv(bk);
    const st = bk.uvStride;
    const dst = bk.uv;
    dst.reserve(nv * st);
    let n = dst.n;
    const a = dst.a;
    const sx = src?.scale?.[0] ?? 1, sy = src?.scale?.[1] ?? 1;
    if (!src)
      for (let i = 0; i < nv; i++) {
        a[n++] = 0;
        a[n++] = 0;
        if (st === 3) a[n++] = 1;
      }
    else {
      // 53차: 원본 배열·간격은 정점마다 다시 읽지 않는다(같은 값)
      const arr = src.arr;
      const ss = src.stride;
      for (let i = 0; i < nv; i++) {
        const o = i * ss;
        a[n++] = arr[o]! * sx;
        a[n++] = arr[o + 1]! * sy;
        if (st === 3) a[n++] = ss === 3 ? arr[o + 2]! : 1;
      }
    }
    dst.n = n;
  };
  /** 이어 칠한 면이 처음 들어온 묶음: 이미 든 정점의 법선을 삼각형에서 채운다(같은 면 정점은 한 평면이라 면 법선과 같다) */
  const backfillNormals = (bk: Bucket, base: number): F32 => {
    const nrm = new F32();
    nrm.reserve(base * 3);
    const a = nrm.a;
    const p = bk.pos.a;
    const ix = bk.idx.a;
    for (let t = 0; t < bk.idx.n; t += 3) {
      const i0 = 3 * ix[t]!;
      const i1 = 3 * ix[t + 1]!;
      const i2 = 3 * ix[t + 2]!;
      const ux = p[i1]! - p[i0]!;
      const uy = p[i1 + 1]! - p[i0 + 1]!;
      const uz = p[i1 + 2]! - p[i0 + 2]!;
      const vx = p[i2]! - p[i0]!;
      const vy = p[i2 + 1]! - p[i0 + 1]!;
      const vz = p[i2 + 2]! - p[i0 + 2]!;
      const x = uy * vz - uz * vy;
      const y = uz * vx - ux * vz;
      const z = ux * vy - uy * vx;
      const l = hypot3(x, y, z);
      if (!(l > 0)) continue;
      for (const i of [i0, i1, i2]) {
        a[i] = x / l;
        a[i + 1] = y / l;
        a[i + 2] = z / l;
      }
    }
    nrm.n = base * 3;
    return nrm;
  };
  /** 로컬 꼭짓점 법선을 배치 변환의 역전치(여인수 행렬, 거울상이면 부호를 바로잡는다)로 옮겨 쌓는다(길이는 Math.hypot과 같은 hypot3 — 51차, 정점마다) */
  const putNormals = (dst: F32, src: Float32Array, L: Linear): void => {
    dst.reserve(src.length);
    const a = dst.a;
    let n = dst.n;
    const k = L.k;
    const sg = L.det < 0 ? -1 : 1;
    // 53차: 여인수 행렬 값은 지역 값으로(put과 같은 까닭 — 같은 식)
    const k0 = k[0]!, k1 = k[1]!, k2 = k[2]!, k3 = k[3]!, k4 = k[4]!, k5 = k[5]!, k6 = k[6]!, k7 = k[7]!, k8 = k[8]!;
    for (let i = 0; i < src.length; i += 3) {
      const x = src[i]!;
      const y = src[i + 1]!;
      const z = src[i + 2]!;
      const X = k0 * x + k3 * y + k6 * z;
      const Y = k1 * x + k4 * y + k7 * z;
      const Z = k2 * x + k5 * y + k8 * z;
      const l = hypot3(X, Y, Z);
      const f = l > 0 ? sg / l : 0;
      a[n++] = X * f;
      a[n++] = Y * f;
      a[n++] = Z * f;
    }
    dst.n = n;
  };
  /** 묶음 하나를 덧붙이고 그 배치의 면 넓이(세계)를 돌려준다 */
  const appendFaces = (bk: Bucket, b: Batch, m: Float64Array, node: number, L: Linear): number => {
    const base = bk.pos.n / 3;
    addRun(bk.serial, bk.idx.n / 3, node);
    put(bk.pos, b.pos, m, bk.cls === 0, bk.origin);
    if (b.nrm) {
      if (!bk.nrm && b.smoothed) bk.nrm = backfillNormals(bk, base);
      if (bk.nrm) putNormals(bk.nrm, b.nrm, L);
    }
    // 면 경계: 이 묶음의 면마다 첫 삼각형 차례(삼각형은 면 차례대로 이어 붙는다)
    bk.fs.reserve(b.ft.length);
    let tri = bk.idx.n / 3;
    for (let i = 0; i < b.ft.length; i++) {
      bk.fs.a[bk.fs.n++] = tri;
      tri += b.ft[i]!;
    }
    bk.idx.reserve(b.idx.length);
    const ix = bk.idx.a;
    let n = bk.idx.n;
    // 거울상 배치(행렬식 < 0)는 감김이 뒤집히므로 바로잡는다(앞면이 면 법선 쪽에 남게 — 뒷면 색)
    if (L.det < 0)
      for (let i = 0; i < b.idx.length; i += 3) {
        ix[n++] = base + b.idx[i]!;
        ix[n++] = base + b.idx[i + 2]!;
        ix[n++] = base + b.idx[i + 1]!;
      }
    else for (let i = 0; i < b.idx.length; i++) ix[n++] = base + b.idx[i]!;
    bk.idx.n = n;
    bk.faces += b.faces;
    // 무늬 좌표: 그쪽 자기 재질로 칠하면 그 무늬 좌표, 물려받은 재질이면 평면 좌표 ÷ 무늬 크기
    const side = (sink: UvSink, own: boolean, uv: Float32Array | undefined, stride: 2 | 3 | undefined, mat: number | undefined): void => {
      let src: Parameters<typeof appendUv>[2] = null;
      if (own && uv) src = { arr: uv, stride: stride ?? 2 };
      else if (!own && b.plane && mat !== undefined) {
        const t = texMap!.get(mat)!;
        src = { arr: b.plane, stride: 2, scale: [1 / t.w, 1 / t.h] };
      }
      appendUv(sink, b.pos.length / 3, src);
    };
    if (bk.uv) side(bk, b.mat >= 0, b.uv, b.uvStride, bk.mat);
    if (bk.back?.uv) side(bk.back, b.back >= 0, b.buv, b.buvStride, bk.back.mat);
    const area = placedArea(b, L);
    bk.area += area;
    return area;
  };
  /** 559차: 재질 번호 → 뒷면이 그 재질인 보통 면의 수·넓이 */
  const backUse = new Map<number, [number, number]>();
  /** 놓인 곡선 번호: 배치마다 그 정의의 곡선 수 × 2만큼 새 번호를 쓴다(같은 정의를 여러 번 놓아도 곡선마다 따로 — 홀짝은 LineBatch.curve 그대로) */
  let curveSerial = 0;
  const curveBase = new Map<SkpEntities, number>();
  const curvePlacement = new Map<SkpEntities, number>();
  /** 모서리 재질 색(재질별 — 재질 정보가 없으면 모서리 색) */
  const edgeMatColor = (id: number): Rgba => {
    const name = model.materials.get(id);
    const info = name !== undefined ? materials.get(name) : undefined;
    return info ? info.color : edgeColor;
  };
  /** 축별: 세계 방향이 축과 나란하면 그 축 색, 아니면 모서리 색 */
  const axisColorOf = (dx: number, dy: number, dz: number): Rgba => {
    const l2 = dx * dx + dy * dy + dz * dz;
    if (!(l2 > 0)) return edgeColor;
    for (let k = 0; k < 3; k++) {
      const u = axisDirs[k]!;
      const d = dx * u[0]! + dy * u[1]! + dz * u[2]!;
      if (d * d >= l2 * (1 - AXIS_PARALLEL_SIN2)) return AXIS_EDGE_COLORS[k]!;
    }
    return edgeColor;
  };
  /** 모서리 색 방식(재질별·축별)이면 이 배치의 선분마다 두 정점 색(불투명)을 쌓는다. 축별 방향은 정의 로컬 선분에 배치 행렬을 곱해 f64로 잰다 */
  const paintEdges = (C: F32, l: LineBatch, m: Float64Array, inhMat: number | undefined): void => {
    const ns = l.pos.length / 6;
    C.reserve(ns * 8);
    const a = C.a;
    let o = C.n;
    const P = l.pos;
    for (let i = 0; i < ns; i++) {
      let c: Rgba;
      if (edgeColoring === 'material') {
        const own = l.mat ? l.mat[i]! : NaN;
        const id = Number.isNaN(own) ? inhMat : own;
        c = id === undefined ? edgeColor : edgeMatColor(id);
      } else {
        const k = i * 6;
        const lx = P[k + 3]! - P[k]!, ly = P[k + 4]! - P[k + 1]!, lz = P[k + 5]! - P[k + 2]!;
        c = axisColorOf(m[0]! * lx + m[4]! * ly + m[8]! * lz, m[1]! * lx + m[5]! * ly + m[9]! * lz, m[2]! * lx + m[6]! * ly + m[10]! * lz);
      }
      for (let v = 0; v < 2; v++) {
        a[o++] = c[0];
        a[o++] = c[1];
        a[o++] = c[2];
        a[o++] = 1;
      }
    }
    C.n = o;
    edgeColored = true;
  };
  const appendLines = (lb: LineBucket, l: LineBatch, m: Float64Array, node: number, ents: SkpEntities, placement: number, inhMat?: number): void => {
    const seg0 = lb.pos.n / 6;
    addRun(lb.serial, seg0, node);
    put(lb.pos, l.pos, m, lb.cls === 0, lb.origin);
    if (lb.colors) paintEdges(lb.colors, l, m, inhMat);
    const ns = l.pos.length / 6;
    if (!l.curve && !lb.curves) return;
    if (!lb.curves) {
      lb.curves = new I32(Math.max(64, seg0 + ns));
      lb.curves.a.fill(-1, 0, seg0);
      lb.curves.n = seg0;
    }
    const c = lb.curves;
    c.reserve(ns);
    if (!l.curve) {
      c.a.fill(-1, c.n, c.n + ns);
      c.n += ns;
      return;
    }
    // 이 배치에서 처음 보는 정의면 그 곡선 수만큼 번호를 잡는다(배치가 바뀌면 새로)
    let base = curveBase.get(ents);
    if (base === undefined || curvePlacement.get(ents) !== placement) {
      base = curveSerial;
      curveSerial += 2 * Math.max(1, ents.curves?.length ?? 0);
      curveBase.set(ents, base);
      curvePlacement.set(ents, placement);
    }
    for (let i = 0; i < ns; i++) {
      const k = l.curve[i]!;
      c.a[c.n++] = k >= 0 ? base + k : -1;
    }
  };

  // ── 정의 로컬 범위(인치, 안쪽 인스턴스 포함 — 단면 기호 크기·나무 정보 크기용, 처음 쓸 때 정의마다 한 번) ──
  const boundsMemo = new Map<SkpEntities, Float64Array | null>();
  const localBounds = (e: SkpEntities, depth = 0): Float64Array | null => {
    if (boundsMemo.has(e)) return boundsMemo.get(e)!;
    if (depth > MAX_DEPTH) return null;
    boundsMemo.set(e, null); // 자기 자신을 품는 정의 보호
    const b = Float64Array.of(Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity);
    const grow = (x: number, y: number, z: number): void => {
      if (!(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z))) return;
      if (x < b[0]!) b[0] = x;
      if (y < b[1]!) b[1] = y;
      if (z < b[2]!) b[2] = z;
      if (x > b[3]!) b[3] = x;
      if (y > b[4]!) b[4] = y;
      if (z > b[5]!) b[5] = z;
    };
    const p = e.points;
    for (let i = 0; i + 2 < p.length; i += 3) grow(p[i]!, p[i + 1]!, p[i + 2]!);
    for (const inst of e.instances) {
      const def = model.definitions.get(inst.definition);
      const cb = def ? localBounds(def.entities, depth + 1) : null;
      if (!cb) continue;
      for (let c = 0; c < 8; c++) {
        const q = A.xfPoint(inst.matrix, [cb[c & 1 ? 3 : 0]!, cb[c & 2 ? 4 : 1]!, cb[c & 4 ? 5 : 2]!]);
        grow(q[0], q[1], q[2]);
      }
    }
    const out = b[0]! <= b[3]! ? b : null;
    boundsMemo.set(e, out);
    return out;
  };
  /**
   * 547차: 위 범위가 어림인지 — 안쪽(몇 단계든)에 축에서 비스듬히 돌려 놓은 것이 있으면 그 상자의 여덟 꼭짓점을 옮긴 상자라 둥근 것이 실제보다 크다(1).
   * "항상 카메라 보기" 컴포넌트까지 있으면(그 모서리는 선분 묶음에 없다) 화면이 정점으로 셀 수도 없다(2). 0 = 정확함
   */
  const axisAligned = (m: ArrayLike<number>): boolean =>
    [0, 4, 8].every((c) => {
      const [x, y, z] = [Math.abs(m[c]!), Math.abs(m[c + 1]!), Math.abs(m[c + 2]!)];
      return x + y + z <= (1 + 1e-6) * Math.max(x, y, z);
    });
  const looseMemo = new Map<SkpEntities, 0 | 1 | 2>();
  const looseBounds = (e: SkpEntities): 0 | 1 | 2 => {
    const had = looseMemo.get(e);
    if (had !== undefined) return had;
    looseMemo.set(e, 0); // 자기 자신을 품는 정의 보호
    let turned = false;
    let facing = false;
    for (const inst of e.instances) {
      const def = model.definitions.get(inst.definition);
      if (!def || !localBounds(def.entities)) continue;
      const inner = looseBounds(def.entities);
      if (inner || !axisAligned(inst.matrix)) turned = true;
      if (inner === 2 || def.behavior?.alwaysFaceCamera) facing = true;
    }
    const out = !turned ? 0 : facing ? 2 : 1;
    looseMemo.set(e, out);
    return out;
  };
  /** 배치의 세계 범위(정의 로컬 범위의 여덟 꼭짓점을 옮긴 상자) */
  const worldBox = (e: SkpEntities, m: Float64Array): { min: Vec3; max: Vec3 } | null => {
    const lb = localBounds(e);
    if (!lb) return null;
    const lo: Vec3 = [Infinity, Infinity, Infinity];
    const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (let c = 0; c < 8; c++) {
      const q = A.xfPoint(m, [lb[c & 1 ? 3 : 0]!, lb[c & 2 ? 4 : 1]!, lb[c & 4 ? 5 : 2]!]);
      for (let i = 0; i < 3; i++) {
        if (q[i]! < lo[i]!) lo[i] = q[i]!;
        if (q[i]! > hi[i]!) hi[i] = q[i]!;
      }
    }
    return A.isVec(lo) && A.isVec(hi) ? { min: lo, max: hi } : null;
  };
  /**
   * 434차: 정의를 m으로 놓은 자리가 그릴 수 있는지 — 로컬 범위 여덟 꼭짓점을 옮긴 상자가 유한하고 Float32 안(|값| ≤ 3.4e38).
   * 읽기는 꼭짓점(387차 pointOk)과 배치 칸(386차 placementOk)을 저마다 상한 안으로 거르지만 겹친 배치의 곱은 넘칠 수 있다(배율 1e13 세 겹이면 4e39) —
   * 그대로 그리면 그물 좌표에 무한·NaN이 들고(같은 그물의 멀쩡한 면까지) 장면 상자가 넓어졌다. 그릴 것이 없는 정의는 그대로(안쪽 배치가 저마다 본다)
   */
  const placedOk = (e: SkpEntities, m: Float64Array): boolean => {
    if (!localBounds(e)) return true;
    const b = worldBox(e, m);
    if (!b) return false;
    for (let i = 0; i < 3; i++) if (!(Math.abs(b.min[i]!) <= F32_MAX && Math.abs(b.max[i]!) <= F32_MAX)) return false;
    return true;
  };

  // ── 주석 모으기(배치마다 세계 좌표로). 선분은 장면 범위가 정해진 뒤(끝 표시 크기·끝없는 보조선 자르기) 그린다 ──
  type AnnKind = keyof SkpAnnotationItems;
  interface AnnRec {
    kind: AnnKind;
    tag: string;
    /** 숨은 까닭(SkpExtraItems.hiddenWhy, 0 = 보임) */
    why: number;
    color: Rgba;
    /** 묶음 원점을 정할 첫 점 */
    first: Vec3;
    /** 주석이 놓인 나무 노드(-1 = 모형에 바로, 나무가 없으면 -1) */
    node: number;
    /** 선분을 out에, 화면 크기로 그릴 끝 표시·연장선 넘침을 marks에(치수·지시선) */
    draw: (out: number[], clip: (p: Vec3, d: Vec3) => [Vec3, Vec3], marks: A.MarkSink) => void;
  }
  const defaults = model.annotationDefaults ?? {};
  const texts: SkpTextMeta[] = [];
  const dims: SkpDimensionMeta[] = [];
  const sections: SkpSectionPlaneMeta[] = [];
  const sectionPids: (number | undefined)[] = [];
  const recs: AnnRec[] = [];
  const guidePoints: { p: Vec3; tag: string; why: number }[] = [];
  let annSeen = false;
  /** 392차: 거리 칸이 나올 수 없는 값이라 뺀 단면 평면 수(경고 「깨진 단면을 건너뛰었습니다」) */
  let brokenSections = 0;
  /**
   * 406차: 점·방향이 그릴 수 없는 값(NaN·무한 — 두 읽기가 저장 좌표 칸을 유한 검사 없이 넘김·놓는 행렬로 넘침·보조선 방향 0 길이)이라 뺀
   * 치수·보조선·보조점 수(경고 「깨진 치수/보조선/보조점을 건너뛰었습니다」 — 단면 392차와 같은 꼴, 전에는 목록·그림에서 경고 없이 빠졌다)
   */
  let brokenDims = 0;
  let brokenGuideLines = 0;
  let brokenGuidePoints = 0;
  /**
   * 423차: 붙는 점 칸이 있는데 그릴 수 없는 값(NaN·무한 — VFF 읽기가 24바이트가 아닌 저장 위치 칸을 NaN으로 넘김·MFC 저장 위치)이라 뺀 글 수
   * (경고 「깨진 문자를 건너뛰었습니다」 — 전에는 길이가 다른 칸은 원점에 그렸고, 비유한 값은 점 없는 글로 남아 라벨에서 말없이 빠졌다)
   */
  let brokenTexts = 0;
  const annMin: Vec3 = [Infinity, Infinity, Infinity];
  const annMax: Vec3 = [-Infinity, -Infinity, -Infinity];
  const extendAnn = (p: Vec3): void => {
    for (let i = 0; i < 3; i++) {
      if (p[i]! < annMin[i]!) annMin[i] = p[i]!;
      if (p[i]! > annMax[i]!) annMax[i] = p[i]!;
    }
  };
  /** 숨긴 주석의 선분은 extras일 때만 그린다 */
  const keepLines = (hidden: boolean): boolean => !hidden || extras;
  /** 552차: 숨은 까닭(SkpExtraItems.hiddenWhy) — 자신이 숨김 1 + 숨긴 인스턴스 안 2 */
  const whyOf = (flags: number, hiddenSub: boolean): number => (flags & FLAG_HIDDEN ? 1 : 0) + (hiddenSub ? 2 : 0);
  const elemTag = (layer: number | undefined, here: number): string => layerName(layer !== undefined && layer !== model.defaultLayer ? layer : here);
  /** 0~255로 적힌 색이면 0~1로 */
  const rgb01 = (c: readonly number[]): Rgb => (c.some((v) => v > 1) ? [c[0]! / 255, c[1]! / 255, c[2]! / 255] : [c[0]!, c[1]!, c[2]!]);
  const matRgb = (mat: number | undefined): Rgb | undefined => {
    if (mat === undefined) return undefined;
    const name = model.materials.get(mat);
    const info = name !== undefined ? materials.get(name) : undefined;
    return info ? [info.color[0], info.color[1], info.color[2]] : undefined;
  };
  const lineColor = (c: Rgb | undefined, fallback: Rgba): Rgba => (c ? [c[0], c[1], c[2], 1] : fallback);
  const fontCache = new Map<number, SkpFontMeta | null>();
  const fontMeta = (id: number | undefined): SkpFontMeta | undefined => {
    if (id === undefined || !model.fonts) return undefined;
    let f = fontCache.get(id);
    if (f === undefined) {
      const src = model.fonts.get(id);
      f = null;
      if (src) {
        f = { face: src.face, bold: !!src.bold, italic: !!src.italic };
        if (src.pointSize !== undefined && Number.isFinite(src.pointSize)) f.pointSize = src.pointSize;
        if (src.worldSize !== undefined && Number.isFinite(src.worldSize) && src.worldSize > 0) f.worldHeight = src.worldSize * Math.abs(scale);
      }
      fontCache.set(id, f);
    }
    return f ?? undefined;
  };
  const hasAnnotations = (e: SkpEntities): boolean => !!(e.texts?.length || e.dimensions?.length || e.guides?.length || e.sections?.length);
  const midpoint = (a: Vec3, b: Vec3): Vec3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  // 장면이 숨기는 맨 위 주석: 숨긴 형상(0x080)을 기억하는 장면의 숨긴 목록은 맨 위(모형에 바로 놓인) 요소 가운데 인스턴스가 아닌 것의 보임을 정한다
  // (공개 Ruby API Page#hidden_entities — 장면 보임은 맨 위 요소만, 안쪽은 인스턴스만). 모형에서는 보이는데 그런 장면이 숨기는 문자·치수·단면 평면은
  // 숨기는 장면이 같은 것끼리 묶음 k로 모아 노드 −2 − k에 둔다(라벨·선분 구간·끝 표시가 그 노드로 숨는다). 단면 meta의 node는 자르는 범위라 그대로 둔다
  const geoPages: number[] = [];
  const geoHidden: Set<number>[] = [];
  model.pages?.forEach((pg, i) => {
    if (!(Number.isFinite(pg.flags) && pg.flags & PAGE_USE_HIDDEN_GEOMETRY)) return;
    geoPages.push(i);
    geoHidden.push(new Set(pg.hiddenIds));
  });
  const annGroupOf = new Map<string, number>();
  const annGroupPages: number[][] = [];
  /** 맨 위 주석 하나의 노드: 모형에서 보이는데 숨기는 장면이 있으면 그 장면 묶음의 노드(−2 − k), 아니면 node 그대로 */
  const sceneNode = (ents: SkpEntities, pid: number | undefined, hidden: boolean, node: number): number => {
    if (ents !== model.root || hidden || pid === undefined || !geoPages.length) return node;
    const by = geoPages.filter((_, j) => geoHidden[j]!.has(pid));
    if (!by.length) return node;
    const key = by.join();
    let k = annGroupOf.get(key);
    if (k === undefined) {
      annGroupOf.set(key, (k = annGroupPages.length));
      annGroupPages.push(by);
    }
    return -2 - k;
  };

  const collectAnnotations = (ents: SkpEntities, m: Float64Array, here: number, node: number, hiddenSub: boolean): void => {
    annSeen = true;
    for (const t of ents.texts ?? []) {
      if (t.point !== undefined && !A.isVec(t.point)) {
        brokenTexts++;
        continue;
      }
      const leaderType = t.leaderType ?? 'none';
      const at = A.isVec(t.point) ? A.xfPoint(m, t.point) : undefined;
      const textAt = leaderType !== 'none' && at && A.isVec(t.leader) ? A.xfPoint(m, A.add(t.point!, t.leader)) : undefined;
      // 431차: 날 붙는 점은 유한해도 놓는 변환(단위 배율·배치 배율)이나 지시선 벡터를 더하며 넘쳐 그릴 수 없는 자리면 위와 같이 뺀다(치수·보조선은 406차에
      // 넘침도 뺐다). 전에는 붙는 점 없는 글·무한 글 자리로 목록(정보 줄 「문자」 셈)에 남고 라벨은 말없이 빠지거나 무한 자리에 놓였다
      if ((at && !A.isVec(at)) || (textAt && !A.isVec(textAt))) {
        brokenTexts++;
        continue;
      }
      const why = whyOf(t.flags, hiddenSub);
      const hidden = why > 0;
      const tag = elemTag(t.layer, here);
      const tn = sceneNode(ents, t.pid, hidden, node);
      const tm: SkpTextMeta = { text: typeof t.text === 'string' ? t.text : '', leaderType, tag, hidden, node: tn };
      if (why > 1) tm.hiddenWhy = why;
      if (at) tm.point = at;
      const withLeader = leaderType !== 'none' && !!tm.point;
      if (withLeader) tm.textPoint = textAt ?? tm.point;
      if (t.screen && Number.isFinite(t.screen[0]) && Number.isFinite(t.screen[1])) tm.screen = [t.screen[0], t.screen[1]];
      const arrow = t.arrow ?? (withLeader ? defaults.leaderArrow : undefined);
      if (arrow) tm.arrow = arrow;
      const font = fontMeta(t.font ?? defaults.textFont);
      if (font) tm.font = font;
      const color = matRgb(t.material) ?? (defaults.textColor ? rgb01(defaults.textColor) : undefined);
      if (color) tm.color = color;
      texts.push(tm);
      if (tm.point) extendAnn(tm.point);
      const a = tm.point;
      const b = tm.textPoint;
      if (withLeader && a && b && A.len(A.sub(b, a)) > 0 && keepLines(hidden))
        recs.push({
          kind: 'leaders',
          tag,
          why,
          node: tn,
          color: lineColor(color, ANNOTATION_COLOR),
          first: a,
          draw: (out, _clip, marks) => {
            A.seg(out, b, a);
            const d = A.unit(A.sub(a, b));
            if (d) A.pushEndMark(marks, a, d, A.perpendicular(d), arrow, A.len(A.sub(a, b)));
          },
        });
    }
    for (const d of ents.dimensions ?? []) {
      const why = whyOf(d.flags, hiddenSub);
      const hidden = why > 0;
      const tag = elemTag(d.layer, here);
      const dn = sceneNode(ents, d.pid, hidden, node);
      const color = matRgb(d.material) ?? (defaults.dimColor ? rgb01(defaults.dimColor) : undefined);
      const arrow = d.arrow ?? defaults.dimArrow ?? 'closed';
      const nrm = A.isVec(d.normal) ? A.xfNormal(m, d.normal) : null;
      let dm: SkpDimensionMeta;
      let first: Vec3;
      let draw: AnnRec['draw'];
      // 553차: 글 자리 「바깥」 — 잰 것에서 치수선 쪽(띄움 방향). 띄움이 없으면 「위」와 같게 둔다
      let outward: Vec3 | null = null;
      if (d.kind === 'linear') {
        if (!A.isVec(d.start) || !A.isVec(d.end)) {
          brokenDims++;
          continue;
        }
        const S = A.xfPoint(m, d.start);
        const E = A.xfPoint(m, d.end);
        const offV = A.isVec(d.offset) ? A.xfVector(m, d.offset) : null;
        const off = offV && A.len(offV) > 0 ? offV : null;
        const axis = A.isVec(d.measureAxis) ? A.unit(A.xfVector(m, d.measureAxis)) : null;
        const lay = A.linearLayout(S, E, off, axis);
        if (![...lay.a, ...lay.b, lay.value].every(Number.isFinite)) {
          brokenDims++;
          continue;
        }
        const dir = A.unit(A.sub(lay.b, lay.a)) ?? axis ?? A.unit(A.sub(E, S));
        dm = { kind: 'linear', text: typeof d.text === 'string' ? d.text : '', value: lay.value, textPoint: midpoint(lay.a, lay.b), tag, hidden, node: dn };
        if (dir) dm.direction = dir;
        const perp: Vec3 = !dir ? [0, 0, 1] : off ? A.perpendicular(dir, A.unit(off)) : nrm ? (A.unit(A.cross(nrm, dir)) ?? A.perpendicular(dir)) : A.perpendicular(dir);
        if (dir && off) outward = perp;
        first = lay.a;
        draw = (out, _clip, marks) => A.linearLines(out, lay, perp, arrow, marks);
        extendAnn(S);
        extendAnn(E);
        extendAnn(lay.a);
        extendAnn(lay.b);
      } else {
        if (!A.isVec(d.center) || !A.isVec(d.arcPoint)) {
          brokenDims++;
          continue;
        }
        const c = A.xfPoint(m, d.center);
        const ap = A.xfPoint(m, d.arcPoint);
        const at = A.isVec(d.attach) ? A.xfPoint(m, d.attach) : ap;
        const r = A.len(A.sub(ap, c));
        const diameter = d.kind === 'diameter';
        if (![...c, ...ap, ...at, r].every(Number.isFinite)) {
          brokenDims++;
          continue;
        }
        dm = { kind: diameter ? 'diameter' : 'radial', text: typeof d.text === 'string' ? d.text : '', value: r * (diameter ? 2 : 1), textPoint: at, tag, hidden, node: dn };
        const dir = A.unit(A.sub(ap, c));
        if (dir) dm.direction = dir;
        const perp: Vec3 = !dir ? [0, 0, 1] : nrm ? (A.unit(A.cross(nrm, dir)) ?? A.perpendicular(dir)) : A.perpendicular(dir);
        first = ap;
        // 반지름: 중심 → 호 위 점, 지름: 맞은편 점 → 호 위 점. 글이 호 밖이면 글 자리까지 잇는다
        const op = diameter ? A.sub(A.mulS(c, 2), ap) : c;
        if (dir) {
          // 553차: 글 자리가 그 선 위면 앞뒤로 남은 길이(앱이 글 자리에서 선을 끊거나, 선 끝이면 끝 너머에 글을 둔다)
          const line = A.len(A.sub(ap, op));
          const back = A.dot(A.sub(at, op), dir);
          const tol = 1e-6 * Math.max(line, back);
          if (back >= -tol && A.len(A.sub(A.sub(at, op), A.mulS(dir, back))) <= tol) dm.lineSpan = [Math.max(0, back), line - back > tol ? line - back : 0];
        }
        draw = (out, _clip, marks) => {
          if (!dir) return;
          A.seg(out, op, ap);
          if (A.len(A.sub(at, c)) > r * (1 + 1e-9) && A.dot(A.sub(at, c), dir) > 0) A.seg(out, ap, at);
          const span = diameter ? 2 * r : r;
          A.pushEndMark(marks, ap, dir, perp, arrow, span);
          if (diameter) A.pushEndMark(marks, op, A.mulS(dir, -1), perp, arrow, span);
        };
        extendAnn(c);
        extendAnn(ap);
        extendAnn(at);
      }
      const aligned = d.alignedText ?? defaults.dimAlignedText;
      if (aligned !== undefined) dm.alignedText = aligned;
      const place = aligned ? (d.textAlignment ?? defaults.dimTextAlignment) : undefined;
      if (place === 'outside' && outward) dm.textOut = outward;
      else if (place === 'above' || (place === 'outside' && d.kind === 'linear')) dm.textAbove = true;
      const font = fontMeta(d.font ?? defaults.dimFont);
      if (font) dm.font = font;
      if (color) dm.color = color;
      if (why > 1) dm.hiddenWhy = why;
      dims.push(dm);
      if (keepLines(hidden)) recs.push({ kind: 'dimensions', tag, why, node: dn, color: lineColor(color, ANNOTATION_COLOR), first, draw });
    }
    for (const g of ents.guides ?? []) {
      // 432차: 날 칸은 유한한데 놓는 변환(배치 배율)으로 넘친 점도 깨진 보조점·보조선 — 무한 좌표로 점 묶음에 들거나
      // 그리기 고리(선분이 유한하지 않으면 건너뜀)에서 경고 없이 빠지던 것(431차 글과 같은 꼴)
      const P = A.isVec(g.point) ? A.xfPoint(m, g.point) : undefined;
      if (!A.isVec(P)) {
        if (g.kind === 'point') brokenGuidePoints++;
        else brokenGuideLines++;
        continue;
      }
      const why = whyOf(g.flags, hiddenSub);
      const hidden = why > 0;
      if (!keepLines(hidden)) continue;
      const tag = elemTag(g.layer, here);
      if (g.kind === 'point') {
        guidePoints.push({ p: P, tag, why });
        extendAnn(P);
        if (A.isVec(g.start)) {
          const S = A.xfPoint(m, g.start);
          recs.push({ kind: 'guides', tag, why, node, color: GUIDE_COLOR, first: S, draw: (out) => A.seg(out, S, P) });
          extendAnn(S);
        }
        continue;
      }
      if (A.isVec(g.start) && A.isVec(g.end)) {
        const S = A.xfPoint(m, g.start);
        const E = A.xfPoint(m, g.end);
        if (!A.isVec(S) || !A.isVec(E)) {
          brokenGuideLines++;
          continue;
        }
        recs.push({ kind: 'guides', tag, why, node, color: GUIDE_COLOR, first: S, draw: (out) => A.seg(out, S, E) });
        extendAnn(S);
        extendAnn(E);
        continue;
      }
      const dir = A.isVec(g.direction) ? A.unit(A.xfVector(m, g.direction)) : null;
      if (!dir) {
        brokenGuideLines++;
        continue;
      }
      extendAnn(P);
      recs.push({
        kind: 'guides',
        tag,
        why,
        node,
        color: GUIDE_COLOR,
        first: P,
        draw: (out, clip) => {
          const [a, b] = clip(P, dir);
          A.seg(out, a, b);
        },
      });
    }
    for (const sp of ents.sections ?? []) {
      const plane = Array.isArray(sp.plane) && sp.plane.length >= 4 ? A.xfPlane(m, sp.plane) : null;
      if (!plane) {
        // 393차: 평면 칸 자체가 그릴 수 없는 값(유한하지 않음 — 읽기가 그대로 넘김·0 길이 법선)이면 392차와 같은 깨진 단면(경고).
        // 394차: 평면 칸이 32바이트가 아님(읽기가 NaN 넷으로 넘김)·놓는 행렬이 뒤집을 수 없음(0 배율 — xfPlane null)도 같은 깨진 단면(경고 없이 빠지던 것)
        brokenSections++;
        continue;
      }
      // 392차(그물 밖 칸 셈): 평면에서 원점에 가장 가까운 점(단위 법선 × −거리)이 그릴 수 있는 좌표가 아니면(pointOk — 2^64) 그 단면만 뺀다.
      // 거리 칸이 나올 수 없는 값(−1e300·−2^65)인 활성 단면은 앱·코어를 그대로 지나 모형 전체를 잘라 경고 없이 빈 화면이었다
      if (!pointOk(-plane[3] * plane[0], -plane[3] * plane[1], -plane[3] * plane[2])) {
        brokenSections++;
        continue;
      }
      const why = whyOf(sp.flags, hiddenSub);
      const hidden = why > 0;
      const tag = elemTag(sp.layer, here);
      const n: Vec3 = [plane[0], plane[1], plane[2]];
      const wb = worldBox(ents, m);
      let center: Vec3 = A.mulS(n, -plane[3]);
      let size = 0;
      let half: Vec3[] | undefined;
      if (wb) {
        const c = midpoint(wb.min, wb.max);
        center = A.sub(c, A.mulS(n, A.dot(n, c) + plane[3]));
        size = 0.5 * A.len(A.sub(wb.max, wb.min));
        // 544차: 묶음 상자의 축마다 반 길이(놓인 방향 — 돌려 놓은 그룹은 그 그룹의 축) — 기호 사각형을 평면에 옮긴 상자에 맞춘다
        const lb = localBounds(ents)!;
        const at = (k: number): Vec3 => A.xfPoint(m, [0, 1, 2].map((i) => lb[i === k ? i + 3 : i]!));
        half = [0, 1, 2].map((k) => A.mulS(A.sub(at(k), at(3)), 0.5));
      }
      if (!(size > 0)) {
        size = 50 * Math.abs(scale);
        half = undefined;
      }
      const sm: SkpSectionPlaneMeta = { name: sp.name || sp.symbol || '', plane, active: !!sp.active, tag, hidden, node, size };
      if (why > 1) sm.hiddenWhy = why;
      // 518차: 기호 글(「A」 등)과 그 자리 — 기호 선분을 그리는 단면만, 노드는 기호 선분과 같은 것(장면이 숨기는 주석 묶음이면 −2 − k). 전에는 읽기만 하고 화면 어디에도 없었다
      const symbol = typeof sp.symbol === 'string' ? sp.symbol.trim() : '';
      const symbolAt = symbol && keepLines(hidden) ? A.sectionSymbolLabels(center, n, size, half) : null;
      if (symbolAt) Object.assign(sm, { symbol, symbolAt, symbolNode: sceneNode(ents, sp.pid, hidden, node) });
      sections.push(sm);
      sectionPids.push(sp.pid);
      extendAnn(center);
      // 기호만 장면 묶음 노드로(자르기는 장면이 숨겨도 그대로 — 숨긴 단면 평면과 같게)
      if (keepLines(hidden))
        recs.push({ kind: 'sectionPlanes', tag, why, node: sceneNode(ents, sp.pid, hidden, node), color: SECTION_COLOR, first: center, draw: (out) => A.sectionSymbol(out, center, n, size, half) });
    }
  };

  // ── 장면이 다시 보이는 모형 숨김 인스턴스: 숨긴 개체를 기억하는 장면 중 하나라도 숨기지 않는 인스턴스(영구 번호)는
  //    숨긴 형상(반투명 extras)과 따로 보통 색으로 한 번 더 그려 둔다(화면은 그 장면에서만 보인다). 나무가 있을 때만(노드로 잇는다)
  const revealPids = new Set<number>();
  if (extras && T && model.pages?.length) {
    const hiddenPids: number[] = [];
    const scanHidden = (e: SkpEntities): void => {
      for (const inst of e.instances) if (inst.flags & FLAG_HIDDEN && inst.pid !== undefined) hiddenPids.push(inst.pid);
    };
    scanHidden(model.root);
    for (const d of model.definitions.values()) scanHidden(d.entities);
    if (hiddenPids.length)
      for (const pg of model.pages) {
        if (!(Number.isFinite(pg.flags) && pg.flags & PAGE_USE_HIDDEN_OBJECTS)) continue;
        const shown = new Set(pg.hiddenIds ?? []);
        for (const pid of hiddenPids) if (!shown.has(pid)) revealPids.add(pid);
      }
  }
  const REVEAL_SLOT = Number.MAX_SAFE_INTEGER;
  /** 517차: 모형 바로 아래 숨긴 인스턴스(와 안쪽)의 숨긴 형상 묶음 칸 — 모든 나눈 노드 칸 뒤·다시 보이기 칸 앞(항목 차례가 칸 차례), 임자 노드 없음 */
  const GHOST_SLOT = REVEAL_SLOT - 1;
  // 516차: 노드마다 따로 두던 묶음(노드 200개 한도 — 그리기 호출이 노드 수만큼)을 (태그, 재질…) 묶음 하나에 모으고, 노드는 나무 구간(runs)으로 가른다
  // (보통 형상의 나누지 않은 깊은 노드와 같은 길 — 앱은 그 장면이 다시 보이지 않는 노드·사용자가 숨긴 노드의 구간을 숨긴다)
  const revealFaces = new Map<string, Bucket>();
  const revealLines = new Map<string, LineBucket>();
  /** 다시 보이는 노드 → 그 노드의 구간이 든 묶음(meta.revealItems의 ids) */
  const revealOwners = new Map<number, Set<Bucket | LineBucket>>();
  const revealOwn = (node: number, bk: Bucket | LineBucket): void => {
    const set = revealOwners.get(node);
    if (set) set.add(bk);
    else revealOwners.set(node, new Set([bk]));
  };
  /**
   * 다시 보일 숨김 인스턴스 안쪽(그 안에서 또 숨긴 인스턴스는 빼고)을 다시 보이기 묶음에 보통 색으로 덧붙인다(구간은 그 노드 몫).
   * 529차: 정점 200만 한도를 뺐다(넘는 배치부터 뒤 개체는 그 장면에서도 숨은 채였다 — 면 배열은 형식 배열이라 기기가 못 잡으면 메모리 꼴 오류(oom.ts),
   * 528차 숨긴 면 정점 400만과 같은 꼴. 516차에 노드 수 한도 200도 뺐다 — README "개발"의 516·529차)
   */
  let revealPlacement = -1;
  const reveal = (ents: SkpEntities, m: Float64Array, inhMat: number | undefined, inhLayer: number | undefined, depth: number, stack: Set<SkpEntities>, node: number): void => {
    const p = prep(ents);
    const layerHere = inhLayer ?? model.defaultLayer ?? -1;
    const matOf = (b: Batch): number | undefined => (b.mat >= 0 ? b.mat : inhMat);
    const backOf = (b: Batch): number | undefined | null => sideBack(b, inhMat);
    const L = linearOf(m);
    for (const b of p.batches) {
      // 빈 묶음은 구간을 남기지 않게 넣지 않는다(내보낼 때 빈 그물은 뺀다)
      if (!b.idx.length) continue;
      const layer = b.layer >= 0 ? b.layer : layerHere;
      const mat = matOf(b);
      const back = backOf(b);
      const far = farCell(b.pos, m);
      const key = `${layer}|${mat ?? 'd'}${back !== null ? `|b${back ?? 'd'}` : ''}${far ? far.key : ''}`;
      let bk = revealFaces.get(key);
      if (!bk)
        revealFaces.set(
          key,
          (bk = {
            serial: serials++,
            slot: REVEAL_SLOT,
            // 0이 아닌 갈래: 장면 범위(bounds)에 넣지 않는다(숨긴 형상처럼)
            cls: 2,
            layer,
            mat,
            pos: newPos(),
            idx: new U32(),
            faces: 0,
            area: 0,
            origin: far ? far.origin : null,
            uv: mat !== undefined && texMap?.has(mat) ? new F32() : null,
            uvStride: 2,
            fs: new U32(64),
            closed: false,
            cap: 0,
            back: newBack(back),
            bb: null,
          }),
        );
      appendFaces(bk, b, m, node, L);
      revealOwn(node, bk);
    }
    const placement = revealPlacement--;
    for (const l of p.lines) {
      if (!l.pos.length) continue;
      const layer = l.layer >= 0 ? l.layer : layerHere;
      const far = farCell(l.pos, m);
      const key = `${layer}${far ? far.key : ''}`;
      let lb = revealLines.get(key);
      if (!lb) {
        revealLines.set(key, (lb = { serial: serials++, slot: REVEAL_SLOT, cls: 2, layer, pos: newPos(), origin: far ? far.origin : null, curves: null }));
        if (edgeColoring) lb.colors = new F32();
      }
      appendLines(lb, l, m, node, ents, placement, inhMat);
      revealOwn(node, lb);
    }
    if (depth >= MAX_DEPTH) return;
    stack.add(ents);
    for (const inst of ents.instances) {
      if (inst.flags & FLAG_HIDDEN) continue;
      const def = model.definitions.get(inst.definition);
      if (!def || stack.has(def.entities)) continue;
      const layer = inst.layer !== undefined && inst.layer !== model.defaultLayer ? inst.layer : inhLayer;
      reveal(def.entities, mul4(m, inst.matrix), inst.material ?? inhMat, layer, depth + 1, stack, node);
    }
    stack.delete(ents);
  };

  // ── 묶음마다 남은 배치 수(Prepared를 놓을 때): emit이 묶음을 놓는 횟수의 위쪽 어림 — 모형에서 인스턴스를 따라 내려가며
  //    (emit과 같은 거르기) 부모의 배치 수를 더한다. 멈춤·한도·깊이로 덜 놓으면 놓지 않을 뿐이다. 자기 자신을 품는 정의가 있으면
  //    어림하지 않고(놓지 않는다), 장면이 다시 보이는 숨김 인스턴스 안쪽(reveal이 다시 쓴다)은 놓지 않는다
  const usesLeft = new Map<SkpEntities, number>();
  {
    const kids = new Map<SkpEntities, SkpEntities[]>();
    const kidsOf = (e: SkpEntities): SkpEntities[] => {
      let k = kids.get(e);
      if (!k) {
        k = [];
        for (const inst of e.instances) {
          if (inst.flags & FLAG_HIDDEN && !extras) continue;
          const def = model.definitions.get(inst.definition);
          if (def) k.push(def.entities);
        }
        kids.set(e, k);
      }
      return k;
    };
    // 뒤 차례(post-order) 깊이 우선 — 되돌아오는 길이 있으면(순환) 어림하지 않는다
    const state = new Map<SkpEntities, number>();
    const post: SkpEntities[] = [];
    const stack: [SkpEntities, number][] = [[model.root, 0]];
    state.set(model.root, 1);
    let cyclic = false;
    while (stack.length && !cyclic) {
      const top = stack[stack.length - 1]!;
      const ch = kidsOf(top[0]);
      if (top[1] < ch.length) {
        const c = ch[top[1]++]!;
        const st = state.get(c);
        if (st === 1) cyclic = true;
        else if (!st) {
          state.set(c, 1);
          stack.push([c, 0]);
        }
      } else {
        state.set(top[0], 2);
        post.push(top[0]);
        stack.pop();
      }
    }
    if (!cyclic) {
      usesLeft.set(model.root, 1);
      for (let i = post.length - 1; i >= 0; i--) {
        const e = post[i]!;
        const n = usesLeft.get(e) ?? 0;
        for (const c of kidsOf(e)) usesLeft.set(c, (usesLeft.get(c) ?? 0) + n);
      }
      if (revealPids.size) {
        const pinned = new Set<SkpEntities>();
        const pin = (e: SkpEntities): void => {
          if (pinned.has(e)) return;
          pinned.add(e);
          usesLeft.delete(e);
          for (const inst of e.instances) {
            const def = model.definitions.get(inst.definition);
            if (def) pin(def.entities);
          }
        };
        const scan = (e: SkpEntities): void => {
          for (const inst of e.instances)
            if (inst.flags & FLAG_HIDDEN && inst.pid !== undefined && revealPids.has(inst.pid)) {
              const def = model.definitions.get(inst.definition);
              if (def) pin(def.entities);
            }
        };
        scan(model.root);
        for (const d of model.definitions.values()) scan(d.entities);
      }
    }
  }
  /** 묶음 하나를 놓았다: 남은 배치가 없으면 그 Prepared를 놓는다 */
  const release = (e: SkpEntities, p: Prepared): void => {
    const left = usesLeft.get(e);
    if (left === undefined) return;
    if (left > 1) {
      usesLeft.set(e, left - 1);
      return;
    }
    usesLeft.delete(e);
    cache.delete(e);
    localBoxes.delete(p);
    // 장면 배열에 다 옮긴 삼각화의 배열은 GC를 기다리지 않고 곧바로 놓는다(큰 모형에서 놓은 삼각화가 쓰레기로 쌓여 장면 만들기 최고치를 키웠다)
    freePrepared(p);
    if (opts.releaseModel) {
      // 이 묶음은 더 놓지 않는다 — 중간 모형의 표를 놓는다. 펼친 뒤 나무 정보(크기)가 쓰는 범위 상자는 먼저 구해 둔다
      // (지금 안쪽 묶음은 이 배치 아래 놓을 것이 남아 아직 표가 있다)
      localBounds(e);
      emptied.add(e);
      // 22차: 비운 표의 배열도 GC를 기다리지 않고 곧바로 놓는다(큰 모형에서 펼치는 동안 놓은 표 180 MB 남짓이 쓰레기로 쌓였다)
      freeTables(e);
      e.points = emptyPoints();
      e.faces = emptyFaces();
      e.edges = emptyEdges();
    }
  };

  /**
   * 요소 묶음 하나를 놓는다. node: 이 배치를 맡는 나무 노드(목록에 없는 깊은 배치는 목록에 든 조상, -1 = 모형).
   * hiddenSub: 숨긴 인스턴스 안쪽(extras일 때만 온다)
   */
  const emit = (
    ents: SkpEntities,
    m: Float64Array,
    inhMat: number | undefined,
    inhLayer: number | undefined,
    depth: number,
    stack: Set<SkpEntities>,
    slot: number,
    node: number,
    hiddenSub: boolean,
    bb: Billboard | null = null,
  ): void => {
    if (placementsStopped) return;
    if (bare >= maxPlacements) {
      placementsStopped = true;
      return;
    }
    placements++;
    if (opts.onProgress && (placements & 511) === 0) report(placements);
    const p = prep(ents);
    const layerHere = inhLayer ?? model.defaultLayer ?? -1;
    const notes = annotate && hasAnnotations(ents);
    if (notes) collectAnnotations(ents, m, layerHere, node, hiddenSub);
    bare = notes || p.batches.length || p.hiddenBatches.length || p.lines.length || p.extraLines.length ? 0 : bare + 1;
    const matOf = (b: Batch): number | undefined => (b.mat >= 0 ? b.mat : inhMat);
    const backOf = (b: Batch): number | undefined | null => sideBack(b, inhMat);
    const L = linearOf(m);
    // 닫힌 입체는 따로 모은다(단면 채우기). 반투명 재질이 든 배치는 코어가 채우기에서 빼므로 홀짝이 어긋나지 않게 보통 묶음으로
    const closedHere = !bb && p.closed && !hiddenSub && p.batches.every((b) => colorOf(matOf(b))[3] >= 0.999);
    const cap = closedHere ? capOf(slot, placedBox(p, m)) : 0;
    // 보통 면(숨긴 인스턴스 안쪽이면 숨긴 면으로). 528차부터 정점 수로 자르지 않는다 — 전에는 보통 1,200만에서 그 배치와 뒤 배치를 모두,
    // 숨긴 면 400만에서 넘는 묶음을 건너뛰었다(기기가 못 잡으면 메모리 부족으로 안내한다 — oom.ts·README "개발"의 528차)
    for (const b of p.batches) {
      const layer = b.layer >= 0 ? b.layer : layerHere;
      if (hiddenSub) {
        const area = appendFaces(faceBucket(slot, 2, layer, matOf(b), farCell(b.pos, m), false, null, null, 0, ghostBackOf(b, inhMat)), b, m, node, L);
        // 545차: 숨긴 노드도 제 면·모서리·넓이를 센다(보이는 부모의 합에는 넣지 않는다 — 아래 나무 합)
        if (node >= 0 && T!.hidden[node]) {
          ownFaces![node]! += b.faces;
          ownArea![node]! += area;
        }
        continue;
      }
      const area = appendFaces(faceBucket(slot, 0, layer, matOf(b), farCell(b.pos, m), closedHere, backOf(b), bb, cap), b, m, node, L);
      // 559차: 뒷면에 칠한(또는 물려받은) 재질 — 묶음의 뒷면(bk.back)은 앞과 같으면 비므로 여기서 센다
      const under = b.back >= 0 ? b.back : inhMat;
      if (under !== undefined) {
        const u = backUse.get(under);
        if (u) (u[0] += b.faces), (u[1] += area);
        else backUse.set(under, [b.faces, area]);
      }
      if (node >= 0) {
        ownFaces![node]! += b.faces;
        ownArea![node]! += area;
      }
    }
    // 숨긴 면
    for (const b of p.hiddenBatches) {
      appendFaces(faceBucket(slot, hiddenSub ? 3 : 1, b.layer >= 0 ? b.layer : layerHere, matOf(b), farCell(b.pos, m), false, null, null, 0, ghostBackOf(b, inhMat)), b, m, node, L);
    }
    // 보통 모서리(520차부터 선분 수로 자르지 않는다 — 전에는 보통 300만·부드러운·숨긴 200만 선분 한도에 걸리면 그 뒤 배치의 모서리를 건너뛰었다.
    // 기기가 못 잡으면 메모리 부족으로 안내한다 — oom.ts·README "개발"의 520차)
    for (const l of p.lines) {
      const ns = l.pos.length / 6;
      const layer = l.layer >= 0 ? l.layer : layerHere;
      if (hiddenSub) {
        appendLines(lineBucket(slot, 3, layer, farCell(l.pos, m)), l, m, node, ents, placements);
        if (node >= 0 && T!.hidden[node]) ownEdges![node]! += ns;
        continue;
      }
      if (node >= 0) ownEdges![node]! += ns;
      // 카메라를 보는 배치의 모서리는 그물 윤곽선으로 함께 돌린다(선분 묶음은 돌지 않는다)
      if (bb) {
        const tmp = new F32();
        put(tmp, l.pos, m, true, null);
        let list = bb.edges.get(layer);
        if (!list) bb.edges.set(layer, (list = []));
        for (let i = 0; i < tmp.n; i++) list.push(tmp.a[i]!);
        bbEdgeCount.set(layerName(layer), (bbEdgeCount.get(layerName(layer)) ?? 0) + ns);
        continue;
      }
      appendLines(lineBucket(slot, 0, layer, farCell(l.pos, m)), l, m, node, ents, placements, inhMat);
    }
    // 부드러운·숨긴 모서리(숨긴 인스턴스 안의 부드러운 모서리는 그리지 않는다. 카메라를 보는 배치는 돌릴 수 없어 뺀다)
    for (const l of p.extraLines) {
      if ((hiddenSub && l.cls === 1) || bb) continue;
      appendLines(lineBucket(slot, hiddenSub ? 4 : l.cls, l.layer >= 0 ? l.layer : layerHere, farCell(l.pos, m)), l, m, node, ents, placements);
    }
    release(ents, p);
    if (depth >= MAX_DEPTH) {
      if (ents.instances.length) cycles++;
      return;
    }
    stack.add(ents);
    // 나무: 이 노드의 자식이 목록에 있으면 k번째 자식 = firstChild + k(넓이 우선으로 모을 때와 같은 거르기·차례)
    const listed = T !== null && (node < 0 ? depth === 0 : T.childCount[node]! > 0);
    const first = !T ? -1 : node < 0 ? 0 : T.firstChild[node]!;
    let k = 0;
    for (const inst of ents.instances) {
      const hiddenInst = (inst.flags & FLAG_HIDDEN) !== 0;
      if (hiddenInst && !extras) continue;
      const def = model.definitions.get(inst.definition);
      if (!def) {
        missingDefs++;
        continue;
      }
      if (stack.has(def.entities)) {
        cycles++;
        continue;
      }
      const child = listed ? first + k : node;
      k++;
      const own = T !== null && child !== node && child >= 0;
      let childSlot = slot;
      if (own) {
        // 517차: 숨긴 인스턴스(와 그 안쪽)는 따로 나누지 않는다 — 나누면 숨긴 형상 그물·모서리가 노드마다 따로 생겨, 숨긴 개체 1,000개면 항목 2,000개(큰 장면 기준
        // INCREMENTAL_ITEMS 1,500을 넘어 나눠 올리고 스타일 외곽선을 끔)와 숨긴 형상 보기의 그리기 호출이 개체 수만큼이었다. 감싼 칸의 숨긴 묶음에 넣고(모형 바로 아래면
        // 바로 놓인 형상 칸 대신 GHOST_SLOT — 「모형에 바로 놓인 형상」 항목에 섞이지 않게) 노드 몫은 나무 구간으로 가른다(나누지 않은 깊은 노드와 같은 길)
        if (hiddenSub || hiddenInst) {
          if (slot === 0 && (T.depth[child]! <= splitDepth || forced.has(child))) childSlot = GHOST_SLOT;
        } else if (T.depth[child]! <= splitDepth || forced.has(child)) {
          childSlot = slotNode.length;
          slotNode.push(child);
          nodeSlot![child] = childSlot;
        }
        runFirst![child] = runItem.n;
      }
      const layer = inst.layer !== undefined && inst.layer !== model.defaultLayer ? inst.layer : inhLayer;
      const placed = mul4(m, inst.matrix);
      // 434차: 겹친 배치의 곱이 넘쳐 그릴 수 없는 자리(placedOk)면 그리지 않고 알린다 — 나무 노드 자리·구간 끝은 그대로(빈 노드)
      const fits = placedOk(def.entities, placed);
      if (!fits) overflowPlacements++;
      if (own && fits) {
        const vol = volumeOf(def.entities);
        if (vol !== undefined) nodeVolume![child] = vol * Math.abs(linearOf(placed).det);
        for (let c = 0; c < 3; c++) nodeAxis![3 * child + c] = hypot3(placed[4 * c]!, placed[4 * c + 1]!, placed[4 * c + 2]!) / Math.abs(placed[15]! || 1);
      }
      // "항상 카메라 보기" 컴포넌트: 그 배치(안쪽 포함)를 따로 모아 코어가 Z축 둘레로 돌리게(안쪽의 같은 깃발은 바깥 배치를 따른다)
      let childBb = bb;
      if (fits && !bb && !hiddenSub && !hiddenInst && def.behavior?.alwaysFaceCamera) {
        if (billboards < MAX_BILLBOARDS) childBb = { key: `|bb${billboards++}`, slot: childSlot, origin: A.xfPoint(placed, [0, 0, 0]), front: frontOf(placed), edges: new Map() };
        else billboardsSkipped++;
        if (childBb) billboardList.push(childBb);
      }
      // 547차: 상자로 어림한 크기는 화면이 고를 때 정점으로 센다 — 세계 점과의 내적이 이 노드의 축 길이가 되는 세 벡터(역행렬의 행 × 축 배율). 셀 수 없으면 0
      const loose = own && fits ? looseBounds(def.entities) : 0;
      if (loose) {
        const { k, det } = linearOf(placed);
        looseNodes.push(child);
        for (let c = 0; c < 9; c++) looseAxes.push(loose === 2 || childBb || !det ? 0 : (k[c]! / det) * nodeAxis![3 * child + ((c / 3) | 0)]!);
      }
      if (fits) emit(def.entities, placed, inst.material ?? inhMat, layer, depth + 1, stack, childSlot, child, hiddenSub || hiddenInst, childBb);
      // 모형에서 숨겼지만 어떤 장면에서는 보이는 인스턴스: 그 노드 몫으로 보통 색 그림을 하나 더(숨긴 안쪽의 안쪽은 이미 숨김 그대로)
      if (fits && hiddenInst && !hiddenSub && own && inst.pid !== undefined && revealPids.has(inst.pid))
        reveal(def.entities, placed, inst.material ?? inhMat, layer, depth + 1, new Set(stack), child);
      if (own) {
        runEnd![child] = runItem.n;
        if (childSlot !== slot) nodeSlotEnd![child] = slotNode.length;
      }
      if (placementsStopped) break;
    }
    stack.delete(ents);
  };

  const rootM = new Float64Array([scale, 0, 0, 0, 0, scale, 0, 0, 0, 0, scale, 0, 0, 0, 0, 1]);
  emit(model.root, rootM, undefined, undefined, 0, new Set(), 0, -1, false);
  // 펼치기가 끝났다 — 남은 삼각화(다시 보이는 숨김 인스턴스 안쪽 등)도 곧바로 놓는다
  for (const q of cache.values()) freePrepared(q);
  cache.clear();
  localBoxes.clear();
  if (billboardsSkipped)
    warnings.push(`"항상 카메라 보기" 컴포넌트가 너무 많아(${MAX_BILLBOARDS}개 한도) ${billboardsSkipped.toLocaleString('en-US')}개는 저장된 방향 그대로 둡니다`);
  report(placementsTotal);

  // 통계: 태그는 모형 차례로 미리 넣는다(그릴 것이 없는 태그도 목록에 보이게)
  // 태그 목록(model.tags)을 읽었으면 태그 자신의 보임·색·폴더·선 종류를 붙인다(없으면 예전 꼴 그대로)
  const tagInfo = new Map<string, SkpTag>();
  for (const t of model.tags ?? []) if (t && typeof t.name === 'string' && !tagInfo.has(t.name)) tagInfo.set(t.name, t);
  const dashedTags = new Set<string>();
  const tagStats = new Map<string, SkpTagStat>();
  const tagStat = (name: string): SkpTagStat => {
    let t = tagStats.get(name);
    if (!t) {
      tagStats.set(name, (t = { name, default: name === defaultTagName, faces: 0, edges: 0 }));
      const info = tagInfo.get(name);
      if (info) {
        t.visible = info.visible !== false;
        const c = info.colorMaterial !== undefined ? materials.get(info.colorMaterial)?.color : undefined;
        if (c) t.color = [c[0], c[1], c[2], c[3]];
        if (info.folder !== undefined && info.folder >= 0) t.folder = info.folder;
        if (info.lineStyle && info.lineStyle !== 'Solid Basic') {
          t.lineStyle = info.lineStyle;
          t.dashed = true;
          dashedTags.add(name);
        }
      }
    }
    return t;
  };
  for (const name of model.layers.values()) tagStat(name);
  for (const [tag, n] of bbEdgeCount) tagStat(tag).edges += n;
  const matStats = new Map<string, SkpMaterialStat>();
  /** 뒷면에만 칠한 면의 넓이(area에 든 몫) */
  const backOnly = new Map<SkpMaterialStat, number>();
  const matStatOf = (name: string, stored: string | undefined, color: Rgba): SkpMaterialStat => {
    let ms = matStats.get(name);
    if (!ms) {
      const info = stored !== undefined ? materials.get(stored) : undefined;
      ms = { name, color: [color[0], color[1], color[2], color[3]], textured: !!info?.textured, faces: 0, area: 0, meshIds: [] };
      if (info?.opacity !== undefined) ms.opacity = info.opacity;
      if (info?.textured && info.texture) ms.tile = [info.texture.width, info.texture.height];
      if (info?.textured && info.colorize) ms.colorized = true;
      if (stored !== undefined) ms.folder = stored;
      matStats.set(name, ms);
    }
    return ms;
  };
  const slotStats = new Map<number, { faces: number; edges: number; area: number }>();
  const slotStat = (slot: number): { faces: number; edges: number; area: number } => {
    let s = slotStats.get(slot);
    if (!s) slotStats.set(slot, (s = { faces: 0, edges: 0, area: 0 }));
    return s;
  };

  /** 버킷 일련번호 → 항목 차례(그물 차례, 모서리는 그물 수 + 모서리 차례) */
  const serialItem = new Int32Array(serials);
  const meshes: Mesh3d[] = [];
  const meshSlots: number[] = [];
  /** 그물마다 면 경계(면마다 첫 삼각형 차례) — meta.faceRuns */
  const faceRuns: Uint32Array[] = [];
  const softIds: string[] = [];
  const hiddenIds: string[] = [];
  const hiddenWhy: number[] = [];
  let hiddenFaces = 0;
  let objectFaces = 0;
  let triangles = 0;
  /** 무늬 재질 묶음이면 무늬 좌표·무늬 id를 단다. 앞과 다른 뒷면이면 뒷면 색(재질 색 또는 스타일 뒷면 색)과 뒷면 무늬도 */
  const withTexture = (mesh: Mesh3d, bk: Bucket): void => {
    const nv = bk.pos.n / 3;
    const t = bk.uv && bk.mat !== undefined ? texMap?.get(bk.mat) : undefined;
    if (t && bk.uv!.n === nv * bk.uvStride) {
      mesh.uvs = bk.uv!.done();
      // 56차: 무늬 좌표만 만드는 재질(PBR 그림만)은 무늬 id 없이
      if (!t.uvOnly) mesh.texture = t.id;
    }
    // PBR(55차): 값은 그 재질 그물 모두, 그림은 앞면 무늬 좌표를 단 그물만
    const pb = bk.mat !== undefined ? pbrMap?.get(bk.mat) : undefined;
    if (pb?.values) Object.assign(mesh, pb.values);
    if (pb?.maps && mesh.uvs) Object.assign(mesh, pb.maps);
    const back = bk.back;
    if (!back) return;
    mesh.backColor = back.mat !== undefined ? colorOf(back.mat) : defaultBack!;
    const bt = back.uv && back.mat !== undefined ? texMap?.get(back.mat) : undefined;
    if (bt && back.uv!.n === nv * back.uvStride) {
      mesh.backUvs = back.uv!.done();
      mesh.backTexture = bt.id;
    }
  };
  // 556차: 카메라를 보는 배치의 모서리는 제 태그의 그물에 싣는다. 그 태그의 보이는 면이 없으면 삼각형 없는 그물(점은 모서리 끝)을 둔다 — 전에는 다른 태그의 그물에 실려
  // 그 태그를 따라 숨었고, 보이는 면이 하나도 없는 배치(선으로만 그린 나무·사람)는 실을 그물이 없어 통째로 빠졌다
  const still = Float64Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
  const bbLayers = new Map<Billboard, Set<number>>(billboardList.map((bb) => [bb, new Set()]));
  for (const bk of buckets.values()) if (bk.bb && !bk.cls) bbLayers.get(bk.bb)!.add(bk.layer);
  for (const [bb, has] of bbLayers)
    for (const [layer, e] of bb.edges) {
      if (has.has(layer)) continue;
      const bk = faceBucket(bb.slot, 0, layer, undefined, farCell(Float64Array.from(bb.origin), still), false, null, bb);
      put(bk.pos, Float64Array.from(e), still, false, bk.origin);
    }
  /** 같은 칸·재질 묶음의 차례: 뒷면 없음 → 스타일 뒷면 색 → 뒷면 재질 번호 */
  const backRank = (bk: Bucket): number => (!bk.back ? -2 : (bk.back.mat ?? -1));
  const sorted = [...buckets.values()].sort(
    (a, b) => a.slot - b.slot || a.cls - b.cls || a.layer - b.layer || (a.mat ?? -1) - (b.mat ?? -1) || Number(a.closed) - Number(b.closed) || a.cap - b.cap || backRank(a) - backRank(b),
  );
  // 카메라를 보는 배치의 모서리를 실을 그물: 태그마다 그 태그의 첫 그물(태그를 숨기면 모서리도 함께 숨게)
  const bbEdgeHost = new Map<Bucket, number[]>();
  {
    const byTag = new Map<Billboard, Map<number, Bucket>>();
    for (const bk of sorted) {
      if (!bk.bb || bk.cls) continue;
      let m = byTag.get(bk.bb);
      if (!m) byTag.set(bk.bb, (m = new Map()));
      if (!m.has(bk.layer)) m.set(bk.layer, bk);
    }
    for (const [bb, tags] of byTag) for (const [layer, bk] of tags) bbEdgeHost.set(bk, bb.edges.get(layer) ?? []);
  }
  /** 재질 번호 → 표시 이름. material.xml의 원래 이름(model.dat에는 '<Black>'이 '_Black_'처럼 바뀌어 있다) */
  const matLabel = (mat: number | undefined): string => {
    const stored = mat !== undefined ? model.materials.get(mat) : undefined;
    return mat === undefined ? '기본 재질' : stored !== undefined ? (materials.get(stored)?.name ?? stored) : `재질 ${mat}`;
  };
  /** 546차: 앞과 다른 재질을 뒷면에 칠한 다시 보이기 그물(547차: 숨긴 형상 그물도) id → 그 뒷면 재질 이름(meta.revealBacks) */
  const revealBacks: Record<string, string> = {};
  for (const bk of sorted) {
    const stored = bk.mat !== undefined ? model.materials.get(bk.mat) : undefined;
    const matName = matLabel(bk.mat);
    const tag = layerName(bk.layer);
    const color = colorOf(bk.mat);
    serialItem[bk.serial] = meshes.length;
    meshSlots.push(bk.slot);
    if (bk.cls) {
      const id = `skp-hidden-${meshes.length}`;
      const hm: Mesh3d = {
        id,
        name: `숨긴 형상 · ${matName} · ${tag}`,
        positions: bk.pos.done(),
        indices: bk.idx.done(),
        color: [color[0], color[1], color[2], Math.min(color[3], HIDDEN_FACE_ALPHA)],
        group: tag,
        doubleSided: true,
      };
      if (bk.nrm) hm.normals = bk.nrm.done();
      if (bk.origin) hm.origin = bk.origin;
      withTexture(hm, bk);
      meshes.push(hm);
      faceRuns.push(bk.fs.done());
      hiddenIds.push(id);
      hiddenWhy.push(bk.cls);
      if (bk.ghostBack !== undefined) revealBacks[id] = matLabel(bk.ghostBack);
      hiddenFaces += bk.faces;
      if (bk.cls === 2) objectFaces += bk.faces;
      continue;
    }
    // 닫힌 입체 배치만 모은 묶음은 칸마다 같은 채우기 묶음(capGroup): 재질·태그로 나뉜 그물이 함께 하나의 입체를 이룬다.
    // 범위 상자가 겹치는 입체는 그 칸의 다른 묶음(skp-solid-<칸>-<번호>) — 홀짝 채우기에서 겹친 곳이 비지 않게
    // 나머지(열린 면·얇은 판)는 채우지 않고 단면 테두리만
    const mesh: Mesh3d = {
      id: `skp-mesh-${meshes.length}`,
      name: `${matName} · ${tag}`,
      positions: bk.pos.done(),
      indices: bk.idx.done(),
      color,
      group: tag,
      doubleSided: true,
    };
    if (bk.nrm) mesh.normals = bk.nrm.done();
    if (bk.origin) mesh.origin = bk.origin;
    if (bk.closed) mesh.capGroup = bk.cap ? `skp-solid-${bk.slot}-${bk.cap}` : `skp-solid-${bk.slot}`;
    if (bk.bb) {
      mesh.billboard = { origin: bk.bb.origin, axis: 'z', front: bk.bb.front };
      // 그 배치의 모서리는 같은 태그 그물의 윤곽선으로(함께 돈다)
      const own = bbEdgeHost.get(bk);
      if (own?.length) {
        const e = Float32Array.from(own);
        if (bk.origin) for (let i = 0; i < e.length; i += 3) for (let c = 0; c < 3; c++) e[i + c]! -= bk.origin[c]!;
        mesh.edges = e;
        slotStat(bk.slot).edges += e.length / 6;
      }
    }
    withTexture(mesh, bk);
    triangles += mesh.indices!.length / 3;
    meshes.push(mesh);
    faceRuns.push(bk.fs.done());
    if (!bk.faces) continue;
    tagStat(tag).faces += bk.faces;
    const ms = matStatOf(matName, stored, color);
    if (mesh.texture) ms.texture = mesh.texture;
    ms.faces += bk.faces;
    ms.area += bk.area;
    ms.meshIds.push(mesh.id);
    // 뒷면 재질도 목록에(뒷면 수로 세고, 고르면 이 그물도 강조)
    const bm = bk.back?.mat;
    if (bm !== undefined && bm !== bk.mat) {
      const bStored = model.materials.get(bm);
      const bs = matStatOf(matLabel(bm), bStored, colorOf(bm));
      bs.backFaces = (bs.backFaces ?? 0) + bk.faces;
      if (mesh.backTexture) bs.texture = mesh.backTexture;
      if (!bs.meshIds.includes(mesh.id)) bs.meshIds.push(mesh.id);
      if (bs !== ms) {
        (bs.backMeshIds ??= []).push(mesh.id);
        // 545차: 넓이도 뒷면에 칠한 면까지(「면」 + 「뒷면」 = 강조하는 면과 같은 면들의 넓이 — 전에는 앞면만이라 뒷면에만 쓴 재질은 넓이 줄이 없었다)
        bs.area += bk.area;
        backOnly.set(bs, (backOnly.get(bs) ?? 0) + bk.area);
      }
    }
    const ss = slotStat(bk.slot);
    ss.faces += bk.faces;
    ss.area += bk.area;
  }
  // 뒷면에 쓴 재질: 앞면 넓이 = 넓이 합 − 뒷면에만 칠한 넓이
  for (const [id, [back, backArea]] of backUse) {
    const ms = matStats.get(matLabel(id));
    if (ms) ms.sides = { back, backArea, frontArea: ms.area - (backOnly.get(ms) ?? 0) };
  }
  // 장면이 다시 보이는 숨김 인스턴스의 보통 색 그림(통계에는 넣지 않는다). 516차부터 노드마다 따로 그물을 두지 않고 (태그, 재질…) 묶음 하나에 모아
  // 노드 몫은 나무 구간으로 가르고, meta.revealItems에는 노드마다 그 구간이 든 항목 id를 적는다(여러 노드가 한 항목을 함께 쓴다)
  /** 다시 보이기 묶음 → 내보낸 차례(그물 다음 모서리)와 id */
  const revealOut = new Map<Bucket | LineBucket, number>();
  const revealOutIds: string[] = [];
  for (const bk of [...revealFaces.values()].sort((a, b) => a.layer - b.layer || (a.mat ?? -1) - (b.mat ?? -1))) {
    const tag = layerName(bk.layer);
    const id = `skp-reveal-${meshes.length}`;
    if (bk.back?.mat !== undefined && bk.back.mat !== bk.mat) revealBacks[id] = matLabel(bk.back.mat);
    const mesh: Mesh3d = { id, name: `장면에서 보이는 숨긴 개체 · ${matLabel(bk.mat)} · ${tag}`, positions: bk.pos.done(), indices: bk.idx.done(), color: colorOf(bk.mat), group: tag, doubleSided: true };
    if (bk.nrm) mesh.normals = bk.nrm.done();
    if (bk.origin) mesh.origin = bk.origin;
    withTexture(mesh, bk);
    serialItem[bk.serial] = meshes.length;
    meshes.push(mesh);
    meshSlots.push(REVEAL_SLOT);
    faceRuns.push(bk.fs.done());
    revealOut.set(bk, revealOutIds.length);
    revealOutIds.push(id);
  }
  const lines: LineSet3d[] = [];
  const lineSlots: number[] = [];
  /** 모서리 묶음마다 선분의 놓인 곡선 번호(곡선 선분이 없는 묶음·주석 선분은 null) — meta.segmentCurves */
  const segmentCurves: (Int32Array | null)[] = [];
  let segments = 0;
  let softSegments = 0;
  let hiddenSegments = 0;
  let objectSegments = 0;
  for (const lb of [...lineBuckets.values()].sort((a, b) => a.slot - b.slot || a.cls - b.cls || a.layer - b.layer)) {
    const tag = layerName(lb.layer);
    const positions = lb.pos.done();
    const n = positions.length / 6;
    serialItem[lb.serial] = meshes.length + lines.length;
    lineSlots.push(lb.slot);
    segmentCurves.push(lb.curves ? lb.curves.done() : null);
    const withOrigin = <T extends LineSet3d>(l: T): T => {
      if (lb.origin) l.origin = lb.origin;
      return l;
    };
    if (lb.cls === 1) {
      const id = `skp-soft-${lines.length}`;
      lines.push(withOrigin({ id, name: `부드러운 모서리 · ${tag}`, positions, color: SOFT_EDGE_COLOR, group: tag }));
      softIds.push(id);
      softSegments += n;
      continue;
    }
    if (lb.cls) {
      const id = `skp-hidden-edges-${lines.length}`;
      lines.push(withOrigin({ id, name: `숨긴 모서리 · ${tag}`, positions, color: HIDDEN_EDGE_COLOR, dashed: true, group: tag }));
      hiddenIds.push(id);
      hiddenWhy.push(lb.cls - 1);
      hiddenSegments += n;
      if (lb.cls === 3) objectSegments += n;
      continue;
    }
    segments += n;
    const id = `skp-edges-${lines.length}`;
    const edgeSet: LineSet3d = { id, name: `모서리 · ${tag}`, positions, color: edgeColor, group: tag };
    if (lb.colors) edgeSet.colors = lb.colors.done();
    if (dashedTags.has(tag)) edgeSet.dashed = true;
    lines.push(withOrigin(edgeSet));
    tagStat(tag).edges += n;
    slotStat(lb.slot).edges += n;
  }

  for (const lb of [...revealLines.values()].sort((a, b) => a.layer - b.layer)) {
    const tag = layerName(lb.layer);
    const id = `skp-reveal-edges-${lines.length}`;
    const l: LineSet3d = { id, name: `장면에서 보이는 숨긴 개체 모서리 · ${tag}`, positions: lb.pos.done(), color: edgeColor, group: tag };
    if (lb.colors) l.colors = lb.colors.done();
    if (dashedTags.has(tag)) l.dashed = true;
    if (lb.origin) l.origin = lb.origin;
    serialItem[lb.serial] = meshes.length + lines.length;
    lines.push(l);
    lineSlots.push(REVEAL_SLOT);
    segmentCurves.push(lb.curves ? lb.curves.done() : null);
    revealOut.set(lb, revealOutIds.length);
    revealOutIds.push(id);
  }

  // ── 주석 선분·보조점(형상 모서리 뒤에 붙인다 — 나무 항목 차례는 그대로) ──
  const points: PointSet3d[] = [];
  const annItems: SkpAnnotationItems = { dimensions: [], leaders: [], guides: [], sectionPlanes: [] };
  let annotationRuns: Record<string, { start: Uint32Array; node: Int32Array }> | undefined;
  let annotationMarks: Record<string, SkpAnnotationMarks> | undefined;
  if (recs.length || guidePoints.length) {
    // 끝없는 보조선을 자를 범위: 장면 범위(형상이 없으면 주석 범위)
    const useScene = min[0] <= max[0];
    const bmin = useScene ? min : annMin;
    const bmax = useScene ? max : annMax;
    const hasBox = bmin[0]! <= bmax[0]!;
    const diag = hasBox ? A.len(A.sub(bmax, bmin)) : 0;
    const unitLen = diag > 0 ? diag : 50 * Math.abs(scale) || 1;
    const pad = unitLen * 0.1;
    const cmin: Vec3 | null = hasBox ? [bmin[0]! - pad, bmin[1]! - pad, bmin[2]! - pad] : null;
    const cmax: Vec3 | null = hasBox ? [bmax[0]! + pad, bmax[1]! + pad, bmax[2]! + pad] : null;
    /** 끝없는 보조선을 (넓힌) 범위 상자에 맞춰 자른다. 상자를 비껴가면 상자 가운데에 가장 가까운 점 둘레로 대각선 길이만큼 */
    const clip = (P: Vec3, d: Vec3): [Vec3, Vec3] => {
      const t = cmin && cmax ? A.clipLine(P, d, cmin, cmax) : null;
      if (t) return [A.add(P, A.mulS(d, t[0])), A.add(P, A.mulS(d, t[1]))];
      const c = cmin && cmax ? midpoint(cmin, cmax) : P;
      const tc = A.dot(A.sub(c, P), d);
      return [A.add(P, A.mulS(d, tc - unitLen / 2)), A.add(P, A.mulS(d, tc + unitLen / 2))];
    };
    /** 큰 좌표면 묶음 원점(형상과 같은 기준·칸) */
    const farWorld = (p: Vec3): { key: string; origin: [number, number, number] } | null => {
      if (!(originLimit < Infinity) || !(Math.max(Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2])) > originLimit)) return null;
      return { key: `@${Math.round(p[0] / cellSize)},${Math.round(p[1] / cellSize)},${Math.round(p[2] / cellSize)}`, origin: [Math.round(p[0]), Math.round(p[1]), Math.round(p[2])] };
    };
    const toF32 = (src: number[], o: [number, number, number] | null): Float32Array => {
      const out = new Float32Array(src.length);
      for (let i = 0; i < src.length; i += 3) {
        out[i] = src[i]! - (o ? o[0] : 0);
        out[i + 1] = src[i + 1]! - (o ? o[1] : 0);
        out[i + 2] = src[i + 2]! - (o ? o[2] : 0);
      }
      return out;
    };
    interface Sink {
      kind: AnnKind;
      tag: string;
      why: number;
      color: Rgba;
      pos: number[];
      origin: [number, number, number] | null;
      /** 나무 노드 구간: 선분 차례 runStart[k]부터 노드 runNode[k](다음 구간 전까지) */
      runStart: number[];
      runNode: number[];
      /** 화면 크기 표시(끝 표시·연장선 넘침): 표시마다 자리·방향·수직 9개, 꼴, 선 길이, 노드 */
      markGeom: number[];
      markKind: number[];
      markSpan: number[];
      markNode: number[];
    }
    const sinks = new Map<string, Sink>();
    const tmp: number[] = [];
    const tmpMarks: number[] = [];
    const markSink: A.MarkSink = (p, dir, perp, kind, span) => tmpMarks.push(p[0], p[1], p[2], dir[0], dir[1], dir[2], perp[0], perp[1], perp[2], kind, span);
    for (const r of recs) {
      tmp.length = 0;
      tmpMarks.length = 0;
      r.draw(tmp, clip, markSink);
      const ns = tmp.length / 6;
      if (!ns || !tmp.every(Number.isFinite)) continue;
      const far = farWorld(r.first);
      const key = `${r.kind}|${r.tag}|${r.why}|${r.color.join(',')}${far ? far.key : ''}`;
      let sk = sinks.get(key);
      if (!sk)
        sinks.set(
          key,
          (sk = { kind: r.kind, tag: r.tag, why: r.why, color: r.color, pos: [], origin: far ? far.origin : null, runStart: [], runNode: [], markGeom: [], markKind: [], markSpan: [], markNode: [] }),
        );
      if (sk.runNode[sk.runNode.length - 1] !== r.node) {
        sk.runStart.push(sk.pos.length / 6);
        sk.runNode.push(r.node);
      }
      for (const v of tmp) sk.pos.push(v);
      if (tmpMarks.every(Number.isFinite))
        for (let k = 0; k + 11 <= tmpMarks.length; k += 11) {
          for (let j = 0; j < 9; j++) sk.markGeom.push(tmpMarks[k + j]!);
          sk.markKind.push(tmpMarks[k + 9]!);
          sk.markSpan.push(tmpMarks[k + 10]!);
          sk.markNode.push(r.node);
        }
    }
    const annRuns: Record<string, { start: Uint32Array; node: Int32Array }> = {};
    let annNodes = false;
    for (const sk of sinks.values()) {
      const id = `skp-${ANNOTATION_ID[sk.kind]}-${lines.length}`;
      segmentCurves.push(null);
      const l: LineSet3d = { id, name: `${sk.why ? '숨긴 ' : ''}${ANNOTATION_LABEL[sk.kind]} · ${sk.tag}`, positions: toF32(sk.pos, sk.origin), color: sk.color, group: sk.tag };
      if (sk.kind === 'guides' || sk.why) l.dashed = true;
      // 76차: 보조선은 화면 맞춤 범위에서 뺀다(코어 0.65.0 fit: false — 끝없는 보조선은 위 clip의 여유만큼 그린 길이가 맞춤을 넓혔다. README 「화면 맞춤 범위」).
      // 그리기·고르기·측정과 가까운·먼 면은 그대로이고, 맞출 다른 묶음이 보이지 않으면 코어가 보이는 범위(보조선 포함)로 맞춘다.
      // 543차: 단면 기호도 뺀다 — 단면 평면은 끝없는 면이고 사각형은 편의로 그린 것뿐인데(SketchUp Ruby API 개발자의 글, README 「화면 맞춤 범위」), 모형보다 큰 그 사각형에 맞춰
      // 전체 보기·표준 뷰에서 모형이 화면 폭의 3분의 1 아래로 작았다
      if (sk.kind === 'guides' || sk.kind === 'sectionPlanes') l.fit = false;
      if (sk.origin) l.origin = sk.origin;
      lines.push(l);
      annItems[sk.kind].push(id);
      if (sk.why) {
        hiddenIds.push(id);
        hiddenWhy.push(sk.why);
      }
      // 화면 크기 표시(끝 표시·연장선 넘침): 이 선분 묶음과 같이 보이고 숨는다
      if (sk.markKind.length) {
        annotationMarks ??= {};
        annotationMarks[id] = {
          geom: Float64Array.from(sk.markGeom),
          kind: Uint8Array.from(sk.markKind),
          span: Float64Array.from(sk.markSpan),
          node: Int32Array.from(sk.markNode),
        };
      }
      // 나무가 있으면 선분 구간마다 놓인 노드(화면이 그룹·컴포넌트를 숨기면 그 안 주석 선도 숨긴다 — 장면이 숨기는 맨 위 주석 묶음 노드도)
      if (T || annGroupPages.length) {
        annRuns[id] = { start: Uint32Array.from(sk.runStart), node: Int32Array.from(sk.runNode) };
        if (sk.runNode.some((x) => x !== -1)) annNodes = true;
      }
    }
    if (annNodes) annotationRuns = annRuns;
    const ptSinks = new Map<string, { tag: string; why: number; pos: number[]; origin: [number, number, number] | null }>();
    for (const g of guidePoints) {
      const far = farWorld(g.p);
      const key = `${g.tag}|${g.why}${far ? far.key : ''}`;
      let sk = ptSinks.get(key);
      if (!sk) ptSinks.set(key, (sk = { tag: g.tag, why: g.why, pos: [], origin: far ? far.origin : null }));
      sk.pos.push(g.p[0], g.p[1], g.p[2]);
    }
    for (const sk of ptSinks.values()) {
      const id = `skp-guide-points-${points.length}`;
      const ps: PointSet3d = { id, name: `${sk.why ? '숨긴 ' : ''}보조점 · ${sk.tag}`, positions: toF32(sk.pos, sk.origin), color: GUIDE_COLOR, size: 5, group: sk.tag };
      // 76차: 보조점도 보조선처럼 화면 맞춤 범위에서 뺀다(fit: false)
      ps.fit = false;
      if (sk.origin) ps.origin = sk.origin;
      points.push(ps);
      annItems.guides.push(id);
      if (sk.why) {
        hiddenIds.push(id);
        hiddenWhy.push(sk.why);
      }
    }
  }
  if (brokenSections) warnings.push('깨진 단면을 건너뛰었습니다');
  if (brokenDims) warnings.push('깨진 치수를 건너뛰었습니다');
  if (brokenGuideLines) warnings.push('깨진 보조선을 건너뛰었습니다');
  if (brokenGuidePoints) warnings.push('깨진 보조점을 건너뛰었습니다');
  if (brokenTexts) warnings.push('깨진 문자를 건너뛰었습니다');

  // 나눌 단계를 정할 때 열쇠만 셈하고 끝내 옮기지 않은 묶음(너무 깊은 배치 등): 예전처럼 처음 삼각화하는 몫의 경고 수(삼각화 실패·무늬 투영)를 센다
  for (const e of keysOnly) {
    if (emptied.has(e)) continue;
    const p = prep(e);
    cache.delete(e);
    freePrepared(p);
  }
  if (counter.failed) warnings.push(`삼각형으로 나누지 못한 면 ${counter.failed.toLocaleString('en-US')}개를 건너뛰었습니다(면적이 0인 면 등)`);
  if (missingDefs) warnings.push(`정의를 찾지 못한 인스턴스 ${missingDefs.toLocaleString('en-US')}개를 건너뛰었습니다`);
  // 434차: 386차 읽기(나올 수 없는 배치는 변환이 없는 것과 같다)와 같은 원문 한 줄(수를 이어 붙이지 않는다 — 240차 문장부호 감사 표 밖 조립 0)
  if (overflowPlacements) warnings.push('정의·변환이 없는 인스턴스를 건너뛰었습니다');
  if (cycles) warnings.push(`자기 자신을 품거나 너무 깊은 인스턴스 ${cycles.toLocaleString('en-US')}개를 건너뛰었습니다`);
  if (placementsStopped)
    warnings.push(
      `인스턴스 배치가 너무 많아(${maxPlacements.toLocaleString('en-US')}번 한도) 일부만 그렸습니다 — 서로를 여러 번 품는 컴포넌트 정의가 있을 수 있습니다`,
    );
  if (uvLimited) warnings.push(`무늬를 입힐 면이 너무 많아(정점 ${maxUv.toLocaleString('en-US')}개 한도) 일부 면은 무늬 없이 평균색으로 그렸습니다`);
  if (prepTex?.singular) warnings.push(`무늬 위치 행렬을 뒤집을 수 없는 면 ${prepTex.singular.toLocaleString('en-US')}개는 기본 투영으로 칠했습니다`);
  if (prepTex?.flat) warnings.push(`원근으로 일그러뜨린 무늬 중 ${prepTex.flat.toLocaleString('en-US')}개 면은 원근 없이 칠했습니다(투영이 면 위에서 뒤집힘)`);

  // 550차: 그린 면이 없는 재질(쓰지 않음, 숨긴 면·놓지 않은 정의에만 씀)도 면 0으로 넣는다 — 태그는 그릴 것이 없어도 목록에 있는데 재질은 빠져
  // 정보 탭의 재질 수와 목록이 어긋나고, 그 재질의 색·속성을 볼 길이 없었다
  for (const [id, stored] of model.materials) matStatOf(matLabel(id), stored, colorOf(id));

  const parts: SceneParts = {
    meshes,
    lines,
    warnings,
    stats: { triangles, segments, placements },
    tags: [...tagStats.values()],
    materials: [...matStats.values()],
    points,
    faceRuns,
  };
  if (segmentCurves.some((c) => c)) parts.segmentCurves = segmentCurves;
  if (edgeColoring && edgeColored) parts.edgeColoring = edgeColoring;
  if (annSeen) {
    parts.texts = texts;
    parts.dimensions = dims;
    parts.sectionPlanes = sections;
    parts.sectionPids = sectionPids;
    parts.annotationItems = annItems;
    if (annGroupPages.length)
      parts.pageAnnotations = model.pages!.map((_, i) => {
        if (!geoPages.includes(i)) return undefined;
        const out: number[] = [];
        annGroupPages.forEach((by, k) => {
          if (by.includes(i)) out.push(k);
        });
        return out;
      });
    if (annotationRuns) parts.annotationRuns = annotationRuns;
    if (annotationMarks) parts.annotationMarks = annotationMarks;
  }
  // 속성 사전: 모형 속성(0x0209 모형 속성 + 뿌리 묶음 머리 사전)을 먼저, 나무 노드·정의는 아래에서
  const pool = new AttrPool(readUnits(model.units, unitsFor(model.lengthUnit).label));
  const modelDicts = model.properties || model.root.attrs ? { ...(model.properties ?? {}), ...(model.root.attrs ?? {}) } : undefined;
  const modelAttrs = pool.add(modelDicts);
  if (modelAttrs >= 0) parts.modelAttrs = modelAttrs;
  if (placementsStopped) parts.limited = true;
  if (min[0] <= max[0]) parts.bounds = { min, max };
  if (extras) parts.extras = { soft: softIds, hidden: hiddenIds, hiddenWhy, softSegments, hiddenFaces, hiddenSegments, objectFaces, objectSegments };

  // ── 나무·outline ──
  const nMesh = meshes.length;
  const slotCount = slotNode.length;
  /** 칸 s 이상인 첫 항목 차례(s = 0…slotCount) */
  const firstAtSlot = (slots: number[]): Int32Array => {
    const out = new Int32Array(slotCount + 1);
    let i = 0;
    for (let s = 0; s <= slotCount; s++) {
      while (i < slots.length && slots[i]! < s) i++;
      out[s] = i;
    }
    return out;
  };
  const meshAt = firstAtSlot(meshSlots);
  const lineAt = firstAtSlot(lineSlots);
  const rangeIds = (s0: number, s1: number): string[] => {
    const ids: string[] = [];
    for (let i = meshAt[s0]!; i < meshAt[s1]!; i++) ids.push(meshes[i]!.id);
    for (let i = lineAt[s0]!; i < lineAt[s1]!; i++) ids.push(lines[i]!.id);
    return ids;
  };
  const looseEntry = (): SkpOutlineEntry | null => {
    const loose = slotStats.get(0);
    return loose
      ? { name: '모형에 바로 놓인 형상', kind: 'loose', tag: defaultTagName, faces: loose.faces, edges: loose.edges, area: loose.area, ids: rangeIds(0, 1) }
      : null;
  };
  /** 노드 종류: 그림 정의면 어느 목록에 있든 그림 */
  const kindOf = (inst: SkpInstance, def: SkpDefinition | undefined): 'group' | 'component' | 'image' =>
    inst.kind === 'image' || def?.kind === 'image' ? 'image' : (inst.kind ?? 'component');

  if (T) {
    const n = T.n;
    const faces = new Float64Array(n);
    const edges = new Float64Array(n);
    const area = new Float64Array(n);
    for (let i = n - 1; i >= 0; i--) {
      faces[i]! += ownFaces![i]!;
      edges[i]! += ownEdges![i]!;
      area[i]! += ownArea![i]!;
      const p = T.parent[i]!;
      // 545차: 숨긴 인스턴스의 몫은 부모에 더하지 않는다(부모의 합 = 그린 면 — 전과 같다)
      if (p >= 0 && !(T.inst[i]!.flags & FLAG_HIDDEN)) {
        faces[p]! += faces[i]!;
        edges[p]! += edges[i]!;
        area[p]! += area[i]!;
      }
    }
    const defIndex = new Map<string, number>();
    const definitionNames: string[] = [];
    const tagIndex = new Map<string, number>();
    const tagNames: string[] = [];
    const idx = (map: Map<string, number>, list: string[], s: string): number => {
      let i = map.get(s);
      if (i === undefined) {
        map.set(s, (i = list.length));
        list.push(s);
      }
      return i;
    };
    /** definitionNames 차례마다 처음 만난 정의(이름이 같은 정의는 한 줄로 묶인다) */
    const defOfIndex: (SkpDefinition | undefined)[] = [];
    const defIdx = (inst: SkpInstance): number => {
      const def = model.definitions.get(inst.definition);
      // 정의를 못 찾은 인스턴스는 언어 없는 「#번호」(215차 — 해석기의 이름 없는 정의와 같은 꼴)
      const i = idx(defIndex, definitionNames, def?.name ?? `#${inst.definition}`);
      if (defOfIndex.length <= i) defOfIndex[i] = def;
      return i;
    };
    const tagOf = (inst: SkpInstance): string => (inst.layer !== undefined && inst.layer !== model.defaultLayer ? layerName(inst.layer) : defaultTagName);
    const tree: SkpTree = {
      count: n,
      parent: Int32Array.from(T.parent),
      depth: Uint8Array.from(T.depth, (d) => Math.min(255, d)),
      kind: Uint8Array.from(T.inst, (i) => {
        const k = kindOf(i, model.definitions.get(i.definition));
        return k === 'group' ? 0 : k === 'image' ? 2 : 1;
      }),
      flags: Uint8Array.from({ length: n }, (_, i) => (T.hidden[i] ? TREE_HIDDEN : 0) | (T.more[i] ? TREE_MORE : 0)),
      names: T.inst.map((i) => i.name ?? ''),
      definition: Int32Array.from(T.inst, (i) => defIdx(i)),
      definitionNames,
      tag: Int32Array.from(T.inst, (i) => idx(tagIndex, tagNames, tagOf(i))),
      tagNames,
      faces: Uint32Array.from(faces),
      edges: Uint32Array.from(edges),
      firstChild: Int32Array.from(T.firstChild),
      childCount: Uint32Array.from(T.childCount),
      rootCount: T.rootCount,
      meshFirst: new Int32Array(n).fill(-1),
      meshEnd: new Int32Array(n).fill(-1),
      lineFirst: new Int32Array(n).fill(-1),
      lineEnd: new Int32Array(n).fill(-1),
      runFirst: runsDropped ? new Uint32Array(n) : runFirst!,
      runEnd: runsDropped ? new Uint32Array(n) : runEnd!,
      runItem: new Uint32Array(0),
      runStart: new Uint32Array(0),
      runNode: new Int32Array(0),
      runsDropped,
      itemOwner: new Int32Array(nMesh + lines.length),
      splitDepth,
      listedDepth: T.listedDepth,
      unlisted: T.unlisted,
    };
    for (let i = 0; i < n; i++) {
      const s0 = nodeSlot![i]!;
      const s1 = nodeSlotEnd![i]!;
      if (s0 < 0 || s1 < 0) continue;
      tree.meshFirst[i] = meshAt[s0]!;
      tree.meshEnd[i] = meshAt[s1]!;
      tree.lineFirst[i] = lineAt[s0]!;
      tree.lineEnd[i] = lineAt[s1]!;
    }
    for (let i = 0; i < nMesh; i++) tree.itemOwner[i] = slotNode[meshSlots[i]!] ?? -1;
    for (let i = 0; i < lines.length; i++) tree.itemOwner[nMesh + i] = slotNode[lineSlots[i]!] ?? -1;
    if (!runsDropped) {
      const items = runItem.done();
      for (let i = 0; i < items.length; i++) items[i] = serialItem[items[i]!]!;
      tree.runItem = items;
      tree.runStart = runStart.done();
      tree.runNode = Int32Array.from(runNode1.done(), (v) => v - 1);
    } else warnings.push('그룹·컴포넌트가 너무 많아 깊은 단계는 3D에서 눌러 고를 수 없습니다(목록에서는 고를 수 있습니다)');
    parts.tree = tree;
    parts.nodePids = T.inst.map((i) => i.pid);

    // 나무 정보: 노드마다 GUID·속성·크기(정의 로컬 범위 × 배치 변환의 축 배율)·넓이·잠김, 정의마다 설명·GUID·속성
    const size = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const lb = localBounds(T.ents[i]!);
      if (!lb) continue;
      // 놓지 않은 노드(배치 한도에서 멈춤·넘친 자리)는 놓을 때 적은 배율이 없어 윗단계 배치를 곱해 구한다(548차 — 전에는 제 배율만 써서 두 배 늘린 그룹 안의
      // 상자가 절반으로 나왔다). 안쪽에 비스듬히 놓인 것이 있으면 이것도 어림이고, 그리지 않아 정점으로 셀 수 없다(축 0)
      let axis: number[] | null = null;
      if (!(nodeAxis![3 * i] || nodeAxis![3 * i + 1] || nodeAxis![3 * i + 2])) {
        let m = T.inst[i]!.matrix;
        for (let up = T.parent[i]!; up >= 0; up = T.parent[up]!) m = mul4(T.inst[up]!.matrix, m);
        axis = A.linearColumns(m).map((v) => A.len(v) * Math.abs(scale));
        if (looseBounds(T.ents[i]!)) {
          looseNodes.push(i);
          for (let c = 0; c < 9; c++) looseAxes.push(0);
        }
      }
      for (let c = 0; c < 3; c++) size[3 * i + c] = (lb[3 + c]! - lb[c]!) * (axis ? axis[c]! : nodeAxis![3 * i + c]!);
    }
    const info: SkpTreeInfo = {
      guid: T.inst.map((i) => (i.kind === 'image' || typeof i.guid !== 'string' ? '' : i.guid)),
      attrs: Int32Array.from(T.inst, (i) => pool.add(i.attrs)),
      size,
      area,
      locked: Uint8Array.from(T.inst, (i) => (i.flags & FLAG_LOCKED ? 1 : 0)),
      definitionDescription: definitionNames.map((_, k) => defOfIndex[k]?.description ?? ''),
      definitionGuid: definitionNames.map((_, k) => defOfIndex[k]?.guid ?? ''),
      definitionAttrs: Int32Array.from(definitionNames, (_, k) => pool.add(defOfIndex[k]?.entities.attrs)),
      definitionFaceCamera: Uint8Array.from(definitionNames, (_, k) => (defOfIndex[k]?.behavior?.alwaysFaceCamera ? 1 : 0)),
    };
    if (nodeVolume!.some(Number.isFinite)) info.volume = nodeVolume!;
    if (opts.placements) {
      info.matrix = new Float64Array(16 * n);
      T.inst.forEach((i, k) => info.matrix!.set(i.matrix, 16 * k));
    }
    if (looseNodes.n) {
      info.looseNodes = looseNodes.done();
      info.looseAxes = looseAxes.done();
      // 548차: 배치를 멈춘 장면은 빠진 것이 있어 정점으로 세면 작다 — 어림값(「≈」)으로 둔다
      if (placementsStopped) info.looseAxes.fill(0);
    }
    // 불러온 파일·미리보기 그림 경로는 가진 정의가 있을 때만(없는 파일의 장면은 예전과 같다)
    const definitionPath = definitionNames.map((_, k) => defOfIndex[k]?.path ?? '');
    if (definitionPath.some(Boolean)) info.definitionPath = definitionPath;
    const definitionThumbnail = definitionNames.map((_, k) => defOfIndex[k]?.thumbnail ?? '');
    if (definitionThumbnail.some(Boolean)) info.definitionThumbnail = definitionThumbnail;
    parts.treeInfo = info;

    if (!outlineSkipped) {
      const outline: SkpOutlineEntry[] = [];
      const loose = looseEntry();
      if (loose) outline.push(loose);
      for (let i = 0; i < T.rootCount; i++) {
        if (T.hidden[i]) continue;
        const s0 = nodeSlot![i]!;
        const s1 = nodeSlotEnd![i]!;
        if (s0 < 0 || s1 < 0 || (!faces[i] && !edges[i])) continue;
        const inst = T.inst[i]!;
        const def = model.definitions.get(inst.definition)!;
        outline.push({
          name: inst.name || def.name,
          kind: kindOf(inst, def),
          definition: def.name,
          tag: tagOf(inst),
          faces: faces[i]!,
          edges: edges[i]!,
          area: area[i]!,
          ids: rangeIds(s0, s1),
          node: i,
        });
      }
      parts.outline = outline;
    }
  } else if (opts.outline && !outlineSkipped) {
    // 그룹·컴포넌트가 없는 모형: 바로 놓인 형상만
    const loose = looseEntry();
    parts.outline = loose ? [loose] : [];
  }
  if (outlineSkipped) parts.outlineSkipped = outlineSkipped;
  // 재질 속성 사전: 모형·나무·정의 뒤에 넣는다(그것들의 meta.attributes 차례는 그대로)
  for (const ms of matStats.values()) {
    const i = ms.folder !== undefined ? pool.add(materials.get(ms.folder)?.attrs) : -1;
    if (i >= 0) ms.attrs = i;
  }
  if (pool.list.length) parts.attributes = pool.list;
  if (Object.keys(revealBacks).length) parts.revealBacks = revealBacks;
  if (revealOwners.size)
    parts.revealItems = [...revealOwners.keys()]
      .sort((a, b) => a - b)
      .map((node) => ({ node, ids: [...revealOwners.get(node)!].map((bk) => revealOut.get(bk)!).sort((a, b) => a - b).map((k) => revealOutIds[k]!) }));
  return parts;
}
