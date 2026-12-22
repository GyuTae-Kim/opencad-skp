/**
 * 고른 것의 정보 행 만들기(순수 함수, DOM 없음) — SketchUp 엔티티 정보 창과 같은 차례로 이름·정의·놓인 수·태그·재질·크기·넓이·
 * 설명·GUID·상태를 행으로, 속성 사전을 사전 이름·열쇠 차례의 목록으로 낸다.
 *
 * 입력은 꾸러미 꼴(EntityInput)이라 그룹·컴포넌트 노드뿐 아니라 재질·바로 놓인 형상·모형에도 쓴다(없는 칸은 행을 만들지 않는다).
 * 길이·넓이는 장면 단위로 받아 mm로 바꾼 뒤 모형 단위 글(units.ts)로 쓴다.
 * 규칙은 비공개 참조 뷰어의 엔티티 정보와 속성 표시 코드에서 옮겼다.
 */
import type { SkpAttrDictsMeta, SkpAttrValueMeta, SkpTreeInfo } from '../meta';
import { attrNumberText, formatArea, formatLength, formatVolume, withLengthUnit, type UnitsDisplay } from './units';
import { nodeDefinition, nodeName, nodePath, nodeTag, type TreeData } from './tree';
import { isAppName, namePath, plainText, type Mixed } from './filetext';

/** 경로 값(뿌리 쪽부터 이름들): 앱 자리 이름이 끼면 섞은 글(그 조각만 화면 언어 — 215차), 아니면 이은 파일 글(예전과 같다) */
export const pathValue = (names: readonly string[]): string | Mixed => (names.some(isAppName) ? namePath(names) : names.join(' › '));

/** 속성 값 글은 이 글자 수에서 자른다 */
export const ATTR_VALUE_CHARS = 2000;
/** 사전 하나에서 처음 그릴 열쇠 수 · 처음 그릴 사전 수(나머지는 more·moreDicts — 칸의 「… n개 더 보기」가 이만큼씩 잇는다, 505차) */
export const ATTR_KEY_LIMIT = 1000;
export const ATTR_DICT_LIMIT = 200;

export type EntityKind = 'group' | 'component' | 'image' | 'loose' | 'material' | 'face' | 'edge' | 'text' | 'dimension' | 'section' | 'model' | 'mixed';

export const ENTITY_KIND_LABEL: Record<EntityKind, string> = {
  group: '그룹',
  component: '컴포넌트',
  image: '그림',
  loose: '형상',
  material: '재질',
  face: '면',
  edge: '모서리',
  text: '문자',
  dimension: '치수',
  section: '단면',
  model: '모형',
  mixed: '여러 종류',
};

/** 정보를 만들 고른 것(모두 선택 칸 — 없는 칸은 행을 만들지 않는다) */
export interface EntityInput {
  kind: EntityKind;
  /** 고른 수(여럿이면 제목에 "n개") */
  count?: number;
  /** 인스턴스 이름(그룹·컴포넌트·그림) 또는 이름 */
  name?: string | null;
  /** 정의 이름 */
  definition?: string | null;
  /** 그 정의가 모형에 놓인 수 */
  instances?: number | null;
  /** 나무 경로("집 › 1층"). 이름이 없는 그룹(앱 자리 이름 「(이름 없음)」)이 끼면 섞은 글(215차 — pathValue) */
  path?: string | Mixed | null;
  tag?: string | null;
  /** 재질 이름. 칸이 있고 null이면 "기본값" */
  material?: string | null;
  /** 517차: 면의 앞과 다른 뒷면 재질 이름(없으면 줄을 두지 않는다) */
  backMaterial?: string | null;
  /** 인스턴스(또는 그것 자신)의 GUID */
  guid?: string | null;
  /** 정의 GUID(컴포넌트) */
  definitionGuid?: string | null;
  /** 정의를 불러온 파일 경로(SketchUp 컴포넌트 창의 "불러온 곳") */
  definitionPath?: string | null;
  description?: string | null;
  /** 가로·세로·높이(장면 단위) */
  size?: readonly number[] | null;
  /** 547차: 크기가 상자 어림이다(실제보다 클 수 있음 — 「≈」를 앞에) */
  sizeLoose?: boolean;
  /** 넓이(장면 단위²). 면 하나면 "넓이", 그룹·컴포넌트·재질·모형처럼 여러 면이면 "면 넓이 합" */
  area?: number | null;
  /** SketchUp 입체(닫힌 그룹·컴포넌트)의 부피(장면 단위³) — 있으면 제목이 "입체 그룹·입체 컴포넌트" */
  volume?: number | null;
  /** 길이(장면 단위) — 모서리 하나, 곡선이면 곡선 전체 */
  length?: number | null;
  /** 곡선이 한 원 위에 있으면 반지름(장면 단위) */
  radius?: number | null;
  /** 548차: float32 장면 점에서 센 값의 잡음(mm·mm² — units.ts coordNoise). 이 안의 차이는 반올림(「~」)으로 보지 않는다. 없으면 double에서 센 값 */
  noise?: { size?: number; length?: number; radius?: number; area?: number };
  /** 곡선의 선분 수 */
  segments?: number | null;
  faces?: number | null;
  /** 518차: 이 재질을 뒷면에 칠한 면 수(재질만 — 재질 탭 줄의 「뒷면 n」과 같은 수) */
  backFaces?: number | null;
  edges?: number | null;
  locked?: boolean | null;
  hidden?: boolean | null;
  /** 인스턴스(또는 그것 자신)의 속성 사전 */
  attrs?: SkpAttrDictsMeta | null;
  /** 정의의 속성 사전 */
  definitionAttrs?: SkpAttrDictsMeta | null;
  /** 더 붙일 행(재질 색 등, 끝에 붙는다) */
  extra?: readonly InfoRow[];
}

export interface InfoRow {
  label: string;
  value: string;
  /** 도움말(전체 글·단위를 붙인 글) */
  title?: string;
  /** 값이 파일 글(이름·정의·경로·태그·재질·설명·GUID — 화면 번역에서 뺀다, 52차) */
  file?: boolean;
  /** 파일 글과 앱 자리 이름이 섞인 값(215차 — 경로의 「(이름 없음)」, 화면은 mixText로 그 조각만 옮긴다. value는 원문) */
  parts?: Mixed;
}

export interface AttrDictView {
  name: string;
  /** 'instance' = 고른 것 자신, 'definition' = 그 정의 */
  source: 'instance' | 'definition';
  /** [열쇠, 값 글] — 열쇠 차례 */
  entries: [string, string][];
  /** ATTR_KEY_LIMIT 뒤의 나머지 열쇠(열쇠 차례 — 값 글은 그릴 때 만든다) */
  more: string[];
  /** 원래 사전 객체(앞부분만 받은 긴 값의 자리를 찾는 열쇠·나머지 열쇠의 값 — attrview.ts) */
  src?: object;
}

export interface EntityInfo {
  title: string;
  rows: InfoRow[];
  dicts: AttrDictView[];
  /** ATTR_DICT_LIMIT 뒤의 나머지 사전 */
  moreDicts: AttrDictView[];
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const collator = new Intl.Collator('ko', { numeric: true, sensitivity: 'base' });
const byText = (a: string, b: string): number => collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);

/** 속성 값 → 화면 글(목록은 [a, b], 객체는 JSON, 긴 글은 ATTR_VALUE_CHARS에서 자르고 …) */
export function attributeText(value: unknown): string {
  let s: string;
  if (value === null || value === undefined) s = '';
  else if (typeof value === 'boolean') s = value ? 'true' : 'false';
  // 531차: 수는 목록 안·점 성분과 같은 꼴(units.ts attrNumberText — 전에는 유효 숫자 12자리라 1234567890123.4가 「1234567890120」)
  else if (typeof value === 'number') s = attrNumberText(value);
  else if (Array.isArray(value)) s = `[${value.map((x) => attributeText(x)).join(', ')}]`;
  else if (typeof value === 'object') {
    try {
      s = JSON.stringify(value);
    } catch {
      s = String(value);
    }
  } else s = String(value);
  if (s.length <= ATTR_VALUE_CHARS) return s;
  // 500차: UTF-16 자리에서 자르므로 마지막 자리가 서로게이트 짝의 앞 반쪽이면 그 짝을 통째로 뺀다(전에는 짝 없는 반쪽이 … 앞에 남아 대체 글자 U+FFFD로 보임)
  const head = s.charCodeAt(ATTR_VALUE_CHARS - 1);
  return `${s.slice(0, head >= 0xd800 && head <= 0xdbff ? ATTR_VALUE_CHARS - 1 : ATTR_VALUE_CHARS)}…`;
}

/** 속성 사전 → 화면 목록(사전 이름·열쇠는 글 차례, 객체가 아닌 사전은 뺀다) */
export function attributeDicts(dicts: SkpAttrDictsMeta | null | undefined, source: AttrDictView['source'] = 'instance'): AttrDictView[] {
  if (!dicts || typeof dicts !== 'object') return [];
  const out: AttrDictView[] = [];
  for (const name of Object.keys(dicts).sort(byText)) {
    const d = (dicts as Record<string, unknown>)[name];
    if (!d || typeof d !== 'object' || Array.isArray(d)) continue;
    const keys = Object.keys(d).sort(byText);
    out.push({
      name,
      source,
      entries: keys.slice(0, ATTR_KEY_LIMIT).map((k) => [k, attributeText((d as Record<string, SkpAttrValueMeta>)[k])]),
      more: keys.slice(ATTR_KEY_LIMIT),
      src: d,
    });
  }
  return out;
}

/** 고른 것의 제목("컴포넌트", 입체면 "입체 컴포넌트", 여럿이면 "면 3개") */
export function entityTitle(e: Pick<EntityInput, 'kind' | 'count' | 'volume'>): string {
  const solid = isNum(e.volume) && (e.kind === 'group' || e.kind === 'component');
  const label = solid ? (e.kind === 'group' ? '입체 그룹' : '입체 컴포넌트') : (ENTITY_KIND_LABEL[e.kind] ?? '고른 것');
  const n = isNum(e.count) ? Math.floor(e.count) : 1;
  return n > 1 ? `${label} ${n.toLocaleString('ko-KR')}개` : label;
}

const INSTANCE_KINDS = new Set<EntityKind>(['group', 'component', 'image']);

/**
 * 고른 것 → 정보(제목·행·속성 사전).
 * mmPerUnit은 장면 한 단위의 mm(mmPerSceneUnit(scene.units)). 단위를 숨긴 모형이면 길이 행의 도움말에 단위를 붙인다.
 */
export function entityInfo(e: EntityInput, units: UnitsDisplay, mmPerUnit: number): EntityInfo {
  const k = isNum(mmPerUnit) && mmPerUnit > 0 ? mmPerUnit : 1;
  const rows: InfoRow[] = [];
  const add = (label: string, value: string, title?: string, file?: boolean): void => {
    if (!value) return;
    const r: InfoRow = title && title !== value ? { label, value, title } : { label, value };
    if (file) r.file = true;
    rows.push(r);
  };
  /** 파일 글 행(이름 칸의 앱 자리 글 — "모형에 바로 놓인 형상" 등 — 은 앱 글로) */
  const fileRow = (label: string, value: string, title?: string): void => add(label, value, title, !isAppName(value));
  const length = (v: number, tolerance?: number): string => formatLength(v * k, units, { tolerance });
  const instance = INSTANCE_KINDS.has(e.kind);
  const name = text(e.name);
  const definition = text(e.definition);
  fileRow(instance ? '인스턴스' : '이름', name);
  // 그룹 정의 이름("Group#3")은 SketchUp도 보이지 않는다
  if (definition && e.kind !== 'group' && (instance || definition !== name)) fileRow('정의', definition);
  if (e.kind === 'component' && isNum(e.instances) && e.instances >= 0) add('놓인 수', `${Math.floor(e.instances).toLocaleString('ko-KR')}개`);
  if (typeof e.path === 'object' && e.path) rows.push({ label: '위치', value: plainText(e.path), file: true, parts: e.path });
  else fileRow('위치', text(e.path));
  fileRow('태그', text(e.tag));
  // 재질이 없으면 앱 글 "기본값"
  if ('material' in e && e.material !== undefined) {
    if (text(e.material)) fileRow('재질', text(e.material));
    else add('재질', '기본값');
  }
  fileRow('뒷면 재질', text(e.backMaterial));
  if (Array.isArray(e.size) && e.size.length >= 3 && e.size.slice(0, 3).every(isNum)) {
    const parts = e.size.slice(0, 3).map((v) => formatLength(Math.abs(v) * k, units, { tolerance: e.noise?.size, approx: !e.sizeLoose }));
    const join = (list: string[]): string => (e.sizeLoose ? '≈ ' : '') + list.join(' × ');
    add('크기', join(parts), e.sizeLoose ? '안쪽에 비스듬히 놓인 것을 상자로 어림한 크기입니다. 실제보다 클 수 있습니다.' : units.suppressUnits ? join(parts.map((p) => withLengthUnit(p, units))) : undefined);
  }
  if (isNum(e.length) && e.length >= 0) {
    const value = length(e.length, e.noise?.length);
    add('길이', value, units.suppressUnits ? withLengthUnit(value, units) : undefined);
  }
  if (isNum(e.radius) && e.radius > 0) {
    const value = length(e.radius, e.noise?.radius);
    add('반지름', value, units.suppressUnits ? withLengthUnit(value, units) : undefined);
  }
  if (isNum(e.segments) && e.segments > 1) add('선분', Math.floor(e.segments).toLocaleString('ko-KR'));
  // 면 하나의 넓이와 여러 면의 합을 다른 이름으로(그룹을 눌렀을 때 그룹 전체 합을 누른 면의 넓이로 읽지 않게)
  if (isNum(e.area) && e.area > 0) add(e.kind === 'face' ? '넓이' : '면 넓이 합', formatArea(e.area * k * k, units, { tolerance: e.noise?.area }));
  if (isNum(e.volume) && e.volume >= 0) add('부피', formatVolume(e.volume * k * k * k, units));
  if (isNum(e.faces) && e.faces >= 0) add('면', Math.floor(e.faces).toLocaleString('ko-KR'));
  if (isNum(e.backFaces) && e.backFaces > 0) add('뒷면', Math.floor(e.backFaces).toLocaleString('ko-KR'));
  if (isNum(e.edges) && e.edges >= 0) add('모서리', Math.floor(e.edges).toLocaleString('ko-KR'));
  const description = text(e.description);
  add('설명', description, description, true);
  add('GUID', text(e.guid), undefined, true);
  if (e.kind !== 'group' && text(e.definitionGuid) !== text(e.guid)) add('정의 GUID', text(e.definitionGuid), undefined, true);
  // 불러온 파일: 줄에는 파일 이름, 도움말에 전체 경로(경로는 그 파일을 만든 컴퓨터의 것이라 길다)
  const from = text(e.definitionPath);
  add('불러온 파일', from.replace(/.*[\\/]/, ''), from, true);
  const state = [e.hidden === true ? '숨김' : '', e.locked === true ? '잠김' : ''].filter(Boolean).join(' · ');
  add('상태', state);
  for (const r of e.extra ?? []) if (r && r.label && r.value) rows.push({ ...r });
  const all = [...attributeDicts(e.attrs, 'instance'), ...attributeDicts(e.definitionAttrs, 'definition')];
  return { title: entityTitle(e), rows, dicts: all.slice(0, ATTR_DICT_LIMIT), moreDicts: all.slice(ATTR_DICT_LIMIT) };
}

/** 고른 것 카드(휴대폰)에 보일 행: 치수(크기·길이·넓이)와 놓인 수·태그·재질만, 이 차례로 많아야 CARD_ROWS개 */
const CARD_LABELS = ['크기', '넓이', '길이', '반지름', '부피', '면 넓이 합', '놓인 수', '태그', '재질'];
const CARD_ROWS = 4;

export function cardRows(info: Pick<EntityInfo, 'rows'>): InfoRow[] {
  const out: InfoRow[] = [];
  for (const label of CARD_LABELS) {
    const r = info.rows.find((x) => x.label === label);
    if (r) out.push(r);
    if (out.length >= CARD_ROWS) break;
  }
  return out;
}

/** 고른 것 카드 제목에 붙일 이름(인스턴스 이름, 없으면 정의·이름) */
export function cardName(info: Pick<EntityInfo, 'rows'>): string {
  for (const label of ['인스턴스', '이름', '정의']) {
    const r = info.rows.find((x) => x.label === label);
    if (r?.value) return r.value;
  }
  return '';
}

/** meta.attributes 차례 → 사전(차례가 없거나 -1이면 null) */
function dictsAt(attributes: readonly SkpAttrDictsMeta[] | null | undefined, index: number | undefined): SkpAttrDictsMeta | null {
  if (!attributes || index === undefined || !Number.isInteger(index) || index < 0) return null;
  const d = attributes[index];
  return d && typeof d === 'object' ? d : null;
}

/**
 * 나무 노드 → 정보 입력(meta.tree + meta.treeInfo + meta.attributes). 크기·넓이·GUID·잠김·속성은 treeInfo가 있을 때만.
 * instances는 정의 이름 → 놓인 수(treeDefinitionCounts 등, 없으면 행을 만들지 않는다).
 * hidden은 부른 쪽이 넘긴다(파일 숨김 깃발 NODE_HIDDEN 또는 보기에서 숨김).
 */
export function nodeEntity(
  t: TreeData,
  node: number,
  info: SkpTreeInfo | null | undefined,
  attributes: readonly SkpAttrDictsMeta[] | null | undefined,
  o: { instances?: ReadonlyMap<string, number>; hidden?: boolean } = {},
): EntityInput | null {
  if (!Number.isInteger(node) || node < 0 || node >= t.count) return null;
  const definition = nodeDefinition(t, node);
  const parent = t.parent[node]!;
  const e: EntityInput = {
    kind: t.kind[node] === 0 ? 'group' : 'component',
    name: t.names[node] || '',
    definition,
    instances: o.instances?.get(definition) ?? null,
    path: parent >= 0 ? pathValue(nodePath(t, parent).map((n) => nodeName(t, n))) : null,
    tag: nodeTag(t, node),
    faces: t.faces[node] ?? null,
    edges: t.edges[node] ?? null,
    hidden: o.hidden ?? null,
  };
  if (!info) return e;
  if (info.size && info.size.length >= (node + 1) * 3) e.size = [info.size[node * 3]!, info.size[node * 3 + 1]!, info.size[node * 3 + 2]!];
  // 547차: 안쪽에 비스듬히 돌려 놓은 것이 있으면 어림(고를 때 정점으로 다시 센다 — doc.ts selectionEntity)
  if (info.looseNodes?.includes(node)) e.sizeLoose = true;
  if (info.area && node < info.area.length) e.area = info.area[node]!;
  if (info.volume && node < info.volume.length && Number.isFinite(info.volume[node])) e.volume = info.volume[node]!;
  if (info.locked && node < info.locked.length) e.locked = info.locked[node] !== 0;
  if (info.guid && typeof info.guid[node] === 'string') e.guid = info.guid[node] || null;
  if (info.attrs && node < info.attrs.length) e.attrs = dictsAt(attributes, info.attrs[node]);
  const def = t.definition[node]!;
  if (def >= 0) {
    if (info.definitionDescription && typeof info.definitionDescription[def] === 'string') e.description = info.definitionDescription[def] || null;
    // 정의 GUID는 컴포넌트 정의에만 뜻이 있다(그룹은 entityInfo가 행을 만들지 않는다)
    if (info.definitionGuid && typeof info.definitionGuid[def] === 'string') e.definitionGuid = info.definitionGuid[def] || null;
    if (info.definitionAttrs && def < info.definitionAttrs.length) e.definitionAttrs = dictsAt(attributes, info.definitionAttrs[def]);
    e.definitionPath = info.definitionPath?.[def] || null;
  }
  return e;
}
