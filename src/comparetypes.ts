/** 561차: 앞 판과 견주기 결과의 형과 상수(셈은 compare.ts — 화면 조각이 해석기를 함께 받지 않게 따로 둔다) */

/** 달라진 것(비트) */
export const CMP = { ADDED: 1, REMOVED: 2, SHAPE: 4, SIZE: 8, MOVED: 16, MATERIAL: 32, TAG: 64, NAME: 128, HIDDEN: 256, TEXT: 512, VIEW: 1024, SHOW: 2048 } as const;

export interface CmpRow {
  /** 달라진 것(CMP 비트). whole은 0일 수 있다 */
  what: number;
  /** loose 그룹 밖 형상 · whole 모형 전체 · mat 재질 자체 · tags·mats 이름만 바뀐 태그·재질 · 562차: text 글 · dim 치수 · section 단면 평면 · guide 안내선 · scene 장면 */
  kind: 'group' | 'component' | 'image' | 'loose' | 'whole' | 'mat' | 'tags' | 'mats' | 'text' | 'dim' | 'section' | 'guide' | 'scene';
  /** 인스턴스 이름(없으면 '')과 정의 이름. 글·치수는 적힌 글(치수가 잰 값을 보이면 ''), 단면·장면은 이름 */
  name: string;
  def: string;
  /** 감싼 그룹·컴포넌트(바깥 것부터, 인스턴스 이름 → 정의 이름) */
  path: string[];
  /** 놓인 것 수(같은 정의 안에서 바뀌면 그 정의가 놓인 만큼) */
  placed: number;
  /** 옮긴 거리(mm, 상자 가운데)와 방향 xyz, 돌린 각(도)과 축(X·Y·Z, 그 밖은 '')·거울 */
  moved?: number;
  shift?: [number, number, number];
  turn?: number;
  axis?: string;
  mirror?: boolean;
  /** 크기(mm, 자기 축 방향 너비·깊이·높이) 앞·뒤 — 배율이 바뀌었거나(what의 SIZE) 모양이 바뀌며 상자가 달라졌을 때 */
  size?: [number[], number[]];
  /** 모양: 바뀐 면·모서리 수(빠진 것·더해진 것)와 전체 수·넓이(mm²)·부피(mm³) 앞·뒤 */
  shape?: { faces: [number, number]; edges: [number, number]; lost: [number, number]; got: [number, number]; area: [number, number]; volume?: [number, number]; flips?: number };
  /** 재질(이름, 없으면 '')·태그·이름 앞뒤. faces: 자기 면 가운데 재질이 바뀐 면 수(mat은 하나로 같을 때만) */
  mat?: [string, string];
  faces?: number;
  tag?: [string, string];
  /** 자기 면·모서리 가운데 태그가 바뀐 수 */
  tagged?: number;
  rename?: [string, string];
  hidden?: [boolean, boolean];
  /** 재질 자체(kind mat): 색(#rrggbb)·불투명도(0~1)·무늬(그림 이름과 크기 mm) 앞뒤 */
  color?: [string, string];
  alpha?: [number, number];
  tex?: [string, string];
  /** 562차: 글(글·치수에 적은 글) 앞뒤 */
  text?: [string, string];
  /** 치수가 잰 값(mm) 앞·뒤(더해지거나 빠졌으면 하나) */
  value?: number[];
  /** 장면에서 새로 보이는 태그와 새로 숨는 태그 */
  seen?: string[];
  unseen?: string[];
  /** 지금 문서의 나무 노드(없으면 빈 목록) */
  nodes: number[];
  /** 차지하는 상자(지금 문서의 장면 좌표) */
  box?: { min: [number, number, number]; max: [number, number, number] };
  /** 숨겨 두어(개체·태그) 그리지 않았다 */
  off?: boolean;
}

/** 562차: 줄의 갈래 — 형상(그룹·컴포넌트·재질·태그)·주석(글·치수·단면·안내선)·장면. 따로 끌 수 있다 */
export type CmpPart = 'shape' | 'note' | 'scene';
export const partOf = (r: Pick<CmpRow, 'kind'>): CmpPart => (r.kind === 'scene' ? 'scene' : ['text', 'dim', 'section', 'guide'].includes(r.kind) ? 'note' : 'shape');

/** 덧그림 갈래: 더해짐 · 빠짐 · 바뀜(지금 자리) · 바뀜(앞 자리 — 선만) · 숨겨 둔 것(선만, 고를 때만 쓴다) */
export const LAYERS = ['add', 'rem', 'chg', 'old', 'off'] as const;
export type CmpLayer = (typeof LAYERS)[number];

export interface CmpMesh {
  positions: Float32Array;
  indices: Uint32Array;
  /** 선분 쌍 xyz,xyz */
  edges: Float32Array;
  /** 줄마다 시작 삼각형·시작 선분: [시작, 줄 차례]가 이어진다 */
  tris: Uint32Array;
  segs: Uint32Array;
}

export interface CmpResult {
  rows: CmpRow[];
  /** 짝이 맞고 달라지지 않은 그룹·컴포넌트 수(놓인 것마다) */
  same: number;
  /** 놓인 그룹·컴포넌트 수 앞·뒤 */
  count: [number, number];
  /** 단위 설정(mm·cm·m·inch·ft·yd) 앞·뒤 */
  units: [string, string];
  /** 영구 번호로 짝을 지었는지 */
  ids: boolean;
  /** 덧그림(지금 문서의 장면 단위, 원점 기준) */
  origin: [number, number, number];
  layers: Record<CmpLayer, CmpMesh>;
  /** 지금 문서에서 덧그림이 대신 그리는 노드(그 구간은 가린다) */
  hide: number[];
  /** 한쪽 파일을 일부만 읽었다 */
  damaged?: boolean;
}
