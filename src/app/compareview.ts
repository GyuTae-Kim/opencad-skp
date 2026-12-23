/**
 * 561차: 앞 판과 견주기 — 정보 탭 「앞 판과 견주기…」에서 고른 SKP와 지금 문서를 견준 결과를 「견주기」 탭과 3D 보기에 보인다(파일을 고른 뒤 받는 조각).
 *
 * - 두 파일은 새 해석 워커에서 읽어 견주고(src/compare.ts), 끝나면 그 워커를 끝낸다. 지금 문서의 장면·카메라·숨긴 것·고른 것·측정 기록은 건드리지 않는다
 * - 3D: 문서는 옅게 두고 더해진 것은 파란 실선, 빠진 것은 주황 점선, 바뀐 것은 보라 실선(앞 자리는 보라 점선)으로 겹쳐 그린다 — 색을 못 갈라도 선 꼴로 갈린다.
 *   덧그림이 대신 그리는 그룹은 문서 쪽을 가린다(같은 자리에 두 번 그리면 깜박인다). 끄면 그물을 빼고 옅게 한 것·가린 것·그리기 방식을 되돌린다
 * - 562차: 주석(문자·치수·단면·보조선)과 장면의 줄은 형상 줄 뒤에 두고 갈래째 끌 수 있다. 장면 줄을 누르면 지금 문서의 그 장면 카메라로 본다(태그·스타일은 바꾸지 않는다)
 * - 564차: 장면의 그림자·그리기 축·켜진 단면·스타일과 모형의 스타일, 글·치수의 글꼴·색도 적는다. 한쪽 파일에 값이 없어 견주지 못한 것은 줄이 아니라 안내로 알린다
 * - 「끄면 켜기 전과 같다」: 차이로 오가며 옮긴 카메라도 그 뒤 사용자가 돌리지 않았으면 되돌린다
 */
import type { Box3, CameraState, IndexRange, Mesh3d, RenderMode, Rgba, Viewer3d } from 'opencad-viewer3d';
import { BLIND, CMP, LAYERS, partOf, type CmpArrow, type CmpFont, type CmpLayer, type CmpLook, type CmpLookValue, type CmpMesh, type CmpPart, type CmpPlace, type CmpResult, type CmpRow } from '../comparetypes';
import { ParseClient } from './client';
import { chunkFailText, isChunkLoadError } from './core';
import { nodeOff, nodeSelection, type Selection, type SkpDoc } from './doc';
import { h, icon } from './dom';
import { fileText as F, joinMixed, mix, namePath, nameText, type FileText, type Mixed } from './filetext';
import { fmtCount, fmtNum, opacityText } from './format';
import { errorParts, frameNodes, mixNodes, mixText, uiText } from './i18n';
import { pickSkp } from './infotab';
import { moreBtn } from './more';
import { groupSection, hint, row, section } from './panel';
import { nameOf, num, save, table, text } from './partscsv';
import { latLonText, northAngleText, shadowTimeText, tzText } from './placetext';
import { mergeNodeRanges, normalizeRanges } from './tree';
import { plainUnit, usesDecimalComma, type UnitsDisplay } from './units';

/** 앱이 넘기는 몫 */
export interface CompareHost {
  viewer(): Viewer3d | null;
  doc(): SkpDoc | null;
  /** 문서의 고른 것을 바꾼다(카메라는 그대로) */
  select(sel: Selection | null): void;
  /** 항목 보이기를 다시 맞춘다(가릴 노드가 바뀌었다 — cover) */
  refresh(): void;
  /** 견주기 탭을 다시 그린다. open이면 패널을 열어 그 탭으로 */
  show(open?: boolean): void;
  fly(to: CameraState): void;
  camera(box: Box3): CameraState | null;
  /** 지금 문서의 장면이 기억하는 카메라 */
  scene(name: string): CameraState | null;
  mode(m?: RenderMode): RenderMode;
  notify(kind: 'info' | 'error', title: Mixed, text: Mixed): void;
  /** 다른 파일과 견준다 */
  other(file: File): void;
}

type Kind = 'add' | 'rem' | 'chg';
/** 갈래: 이름 · 색(파랑·주황·보라 — 적록 색각에도 갈린다) · 점선인지 */
const KINDS: readonly (readonly [Kind, string, Rgba, boolean])[] = [
  ['add', '더해짐', [0.08, 0.45, 0.95, 1], false],
  ['rem', '빠짐', [0.92, 0.4, 0.02, 1], true],
  ['chg', '바뀜', [0.56, 0.22, 0.82, 1], false],
];
const kindOf = (r: CmpRow): Kind => (r.what & CMP.ADDED ? 'add' : r.what & CMP.REMOVED ? 'rem' : 'chg');
/** 564차: 견주지 못한 것 */
const BLINDS: Record<(typeof BLIND)[number], string> = { font: '글꼴', color: '색', arrow: '화살표', place: '치수 글 놓기', shadow: '그림자 설정', axes: '그리기 축', cut: '켜진 단면', style: '스타일' };
/** 562차: 줄의 갈래(둘 이상 있을 때만 고르게 한다) */
const PARTS: readonly (readonly [CmpPart, string])[] = [
  ['shape', '그룹·형상·재질'],
  ['note', '문자·치수·단면·보조선'],
  ['scene', '장면·스타일'],
];
const colorOf = (l: CmpLayer): Rgba => KINDS.find(([k]) => k === (l === 'old' ? 'chg' : l))?.[2] ?? KINDS[2]![2];
const DRAWN: readonly CmpLayer[] = LAYERS.filter((l) => l !== 'off');
const idOf = (l: CmpLayer): string => `cmp-${l}`;
const css = (c: Rgba): string => `rgb(${c.slice(0, 3).map((v) => Math.round(v * 255)).join(' ')})`;
/** 문서를 옅게 · 덧그림 면의 불투명도(안쪽에서 바뀐 것도 비치게) */
const FADE = 0.22;
const ALPHA: Record<string, number> = { add: 0.75, rem: 0.2, chg: 0.6 };
/** 지금 차이 */
const HERE: Rgba = [1, 0.72, 0.05, 0.75];
/** 목록을 처음 그리는 수 */
const ROWS = 100;

/** [시작, 줄] 쌍에서 줄마다 구간. keep이 참인 줄만 */
export function rowRanges(list: Uint32Array, total: number, keep: (row: number) => boolean): IndexRange[] {
  const out: IndexRange[] = [];
  for (let i = 0; i < list.length; i += 2) {
    const start = list[i]!;
    const count = (i + 2 < list.length ? list[i + 2]! : total) - start;
    if (count > 0 && keep(list[i + 1]!)) out.push({ start, count });
  }
  return normalizeRanges(out);
}
const rowAt = (list: Uint32Array, n: number): number => {
  let at = -1;
  for (let i = 0; i < list.length && list[i]! <= n; i += 2) at = list[i + 1]!;
  return at;
};

/** 덧그림 갈래 하나 → 뷰어 그물. 면이 없는 갈래(앞 자리의 점선)는 넓이 0인 삼각형 하나로 그 범위만 알린다 */
export function overlayMesh(l: CmpLayer, m: CmpMesh, origin: [number, number, number]): Mesh3d | null {
  if (!m.indices.length && m.edges.length < 6) return null;
  const c = colorOf(l);
  const mesh: Mesh3d = { id: idOf(l), positions: m.positions, indices: m.indices, color: [c[0], c[1], c[2], ALPHA[l] ?? 1], origin, triangleEdges: false };
  if (!m.indices.length) {
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    m.edges.forEach((v, i) => {
      box[i % 3] = Math.min(box[i % 3]!, v);
      box[(i % 3) + 3] = Math.max(box[(i % 3) + 3]!, v);
    });
    mesh.positions = Float32Array.from(box);
    mesh.indices = Uint32Array.of(0, 1, 1);
  }
  if (m.edges.length) mesh.edges = m.edges;
  return mesh;
}

/** 줄 하나의 선분(xyz,xyz): 모서리가 있으면 그것, 없으면(재질만 바뀐 면) 면의 바깥 테두리 */
export function rowSegments(r: Pick<CmpResult, 'layers'>, at: number): Float32Array {
  const seg: number[] = [];
  for (const l of LAYERS) {
    const m = r.layers[l];
    for (const x of rowRanges(m.segs, m.edges.length / 6, (k) => k === at)) for (let i = 6 * x.start; i < 6 * (x.start + x.count); i++) seg.push(m.edges[i]!);
  }
  if (!seg.length)
    for (const l of LAYERS) {
      const m = r.layers[l];
      const once = new Map<string, [number, number]>();
      for (const x of rowRanges(m.tris, m.indices.length / 3, (k) => k === at))
        for (let i = 3 * x.start; i < 3 * (x.start + x.count); i++) {
          const a = m.indices[i]!;
          const b = m.indices[i % 3 === 2 ? i - 2 : i + 1]!;
          const key = a < b ? `${a} ${b}` : `${b} ${a}`;
          if (!once.delete(key)) once.set(key, [a, b]);
        }
      for (const e of once.values()) for (const p of e) seg.push(m.positions[3 * p]!, m.positions[3 * p + 1]!, m.positions[3 * p + 2]!);
    }
  return Float32Array.from(seg);
}

// ───────────────────────── 글 ─────────────────────────

const WHAT: readonly (readonly [number, string])[] = [
  [CMP.SHAPE, '모양 바뀜'],
  [CMP.SIZE, '크기 바뀜'],
  [CMP.MOVED, '옮김'],
  [CMP.MATERIAL, '재질 바뀜'],
  [CMP.TAG, '태그 바뀜'],
  [CMP.NAME, '이름 바뀜'],
  [CMP.TEXT, '글 바뀜'],
  [CMP.VIEW, '카메라 바뀜'],
  [CMP.SHOW, '보이는 태그 바뀜'],
  [CMP.FONT, '글꼴 바뀜'],
  [CMP.COLOR, '색 바뀜'],
  [CMP.SHADOW, '그림자 바뀜'],
  [CMP.AXES, '그리기 축 바뀜'],
  [CMP.CUT, '켜진 단면 바뀜'],
  [CMP.STYLE, '스타일 바뀜'],
  [CMP.DRAWN, '보이는 면·모서리 바뀜'],
  [CMP.SHADE, '음영 바뀜'],
  [CMP.MARK, '지시선·화살표 바뀜'],
  [CMP.PLACE, '글 놓기 바뀜'],
];
/** 달라진 것(앱 글들) */
export function whatTexts(r: CmpRow): string[] {
  if (r.kind === 'tags' || r.kind === 'mats') return ['이름 바뀜'];
  if (r.what & (CMP.ADDED | CMP.REMOVED)) return [KINDS.find(([k]) => k === kindOf(r))![1]];
  const out = WHAT.filter(([b]) => r.what & b).map(([b, t]) => (r.kind === 'dim' && b === CMP.SIZE ? '잰 값 바뀜' : t));
  if (r.hidden) out.push(r.hidden[1] ? '숨김' : '다시 보임');
  return out;
}
const app = (s: string): FileText => ({ file: s, ui: true });
const orNone = (s: string, none: string): FileText => (s ? nameText(s) : app(none));

/** 무엇이 달라졌는지 */
export function rowTitle(r: CmpRow): Mixed {
  if (r.kind === 'whole') return ['모형 전체'];
  if (r.kind === 'loose') return ['모형에 바로 놓인 형상'];
  if (r.kind === 'tags') return mix`태그 ${F(r.rename![1])}`;
  if (r.kind === 'mats' || r.kind === 'mat') return mix`재질 ${nameText(r.rename?.[1] ?? r.name)}`;
  if (r.kind === 'guide') return ['보조선'];
  if (r.kind === 'style') return ['모형 스타일'];
  if (r.count) return [r.kind === 'dim' ? `치수 ${fmtCount(r.count)}개` : `문자 ${fmtCount(r.count)}개`];
  if (r.kind === 'dim' && !r.name) return ['치수'];
  const name = orNone(r.name, '(이름 없음)');
  if (r.kind === 'text') return mix`문자 ${name}`;
  if (r.kind === 'dim') return mix`치수 ${name}`;
  if (r.kind === 'section') return mix`단면 ${name}`;
  if (r.kind === 'scene') return mix`장면 ${name}`;
  return [nameText(r.name || r.def || '(이름 없음)')];
}
/** 태그 이름들(기본 태그는 '') */
const tagList = (l: readonly string[]): FileText => F(l.map((t) => t || uiText('태그 없음')).join(', '));
/** 564차: 바뀐 값의 이름(사전에 있는 앱 글). 면 스타일·모서리 색 방식은 값도 앱 글이다 */
const LOOKS: Record<CmpLook[0], string> = {
  keepShadow: '그림자 설정', shadow: '그림자 보이기', sun: '해로 음영 칠하기', time: '그림자 날짜·시각', light: '밝음·어둠', onFaces: '면에 드리우는 그림자', onGround: '땅에 드리우는 그림자', place: '위도·경도', tz: '시간대', north: '북쪽 각',
  keepAxes: '그리기 축', origin: '그리기 축 원점', turn: '그리기 축을 돌린 각',
  keepCut: '켜진 단면', cut: '켜진 단면',
  keepStyle: '스타일', style: '스타일', faceStyle: '면 스타일', xray: 'X-ray', edges: '모서리', profiles: '외곽선', profileWidth: '외곽선 굵기', backEdges: '가려진 모서리', edgeColor: '모서리 색', edgeColorMode: '모서리 색 방식', background: '배경', sky: '하늘', ground: '땅', front: '앞면 색', back: '뒷면 색',
  hiddenGeometry: '숨긴 형상 보기', hiddenObjects: '숨긴 개체 보기', axes: '좌표축 보이기', texts: '글 보기', dimensions: '치수 보기', guides: '보조선 보기', sectionPlanes: '단면 기호 보기', sectionCuts: '단면으로 자르기', sectionFill: '잘린 면 채우기', colorByTag: '태그 색으로 칠하기', fog: '안개', fogColor: '안개 색', fogRange: '안개 거리',
};
const WORDS: Record<string, string> = { wireframe: '와이어프레임', hiddenLine: '숨은 선', monochrome: '단색', shaded: '무늬 없음', textured: '음영', same: '모두 같게', material: '재질별', axis: '축별' };
const ARROWS: Record<CmpArrow, string> = { none: '없음', slash: '사선', dot: '둥근 점', closed: '닫힌 화살표', open: '열린 화살표' };
const PLACES: Record<CmpPlace, string> = { screen: '화면에 맞춤', center: '치수선 가운데', above: '치수선 위', outside: '치수선 바깥' };
/** 572차: 화면에 보이는 면·모서리와 음영에서 달라진 것 */
function drawnTexts(r: CmpRow): string[] {
  const { faces, edges } = r.drawn ?? { faces: [0, 0], edges: [0, 0] };
  const list: [string, number][] = [['안 보이게 된 모서리', edges[0]], ['보이게 된 모서리', edges[1]], ['안 보이게 된 면', faces[0]], ['보이게 된 면', faces[1]], ['음영이 달라진 면', r.shaded ?? 0]];
  return list.filter(([, n]) => n).map(([t, n]) => `${t} ${fmtCount(n)}`);
}
/** 바뀐 값 하나 → 글 */
function lookText([key, was, now]: CmpLook, n: (mm: number) => string, unit: string): Mixed {
  const show = (v: CmpLookValue): FileText => {
    if (typeof v === 'boolean') return app(key.startsWith('keep') ? (v ? '기억함' : '기억 안 함') : v ? '켬' : '끔');
    if (key === 'cut') return F((v as string[]).map((x) => x || uiText('(이름 없음)')).join(', ') || uiText('없음'));
    if (v === null) return app(key === 'fogColor' ? '배경' : '끔');
    if (typeof v === 'string') return key === 'style' ? nameText(v) : app(WORDS[v] ?? v);
    if (key === 'time') return F(shadowTimeText(v as number));
    if (key === 'tz') return F(tzText(v as number));
    if (key === 'north') return F(northAngleText(v as number) ?? '0°');
    if (typeof v === 'number') return F(fmtNum(v, 2));
    if (key === 'place') return F(latLonText(v[0] as number, v[1] as number));
    if (key === 'origin') return F(`(${(v as number[]).map(n).join(', ')}) ${unit}`);
    if (key === 'fogRange') return F(`${(v as number[]).map((x) => (x < 0 ? uiText('자동') : n(x))).join(' ~ ')} ${unit}`);
    return F((v as number[]).map((x) => fmtNum(x, 0)).join('·'));
  };
  if (key === 'turn') return mix`${app(LOOKS.turn)} ${F(`${fmtNum(now as number, 2)}°`)}`;
  return mix`${app(LOOKS[key])} ${show(was)} → ${show(now)}`;
}
/** 글꼴 앞뒤 */
function fontText(f: CmpFont, n: (mm: number) => string, unit: string): FileText {
  const size = f.height !== undefined ? `${n(f.height)} ${unit}` : f.size !== undefined ? `${fmtNum(f.size, 1)} pt` : '';
  return F([f.face, size, f.bold ? uiText('굵게') : '', f.italic ? uiText('기울임') : ''].filter(Boolean).join(' '));
}
/** 562차: 주석·장면의 세부 */
function noteDetails(r: CmpRow, n: (mm: number) => string, unit: string): Mixed[] {
  const out: Mixed[] = [];
  if (r.value) out.push([`잰 값 ${r.value.map((v) => `${n(v)} ${unit}`).join(' → ')}`]);
  if (r.text) out.push(mix`글 ${orNone(r.text[0], '없음')} → ${orNone(r.text[1], '없음')}`);
  if (r.seen) out.push(mix`새로 보이는 태그 ${tagList(r.seen)}`);
  if (r.unseen) out.push(mix`새로 숨긴 태그 ${tagList(r.unseen)}`);
  if (r.font) out.push(mix`${app('글꼴')} ${fontText(r.font[0], n, unit)} → ${fontText(r.font[1], n, unit)}`);
  if (r.leader) out.push([r.leader[1] ? '지시선 없음 → 있음' : '지시선 있음 → 없음']);
  if (r.arrow) out.push(mix`${app('화살표')} ${app(ARROWS[r.arrow[0]])} → ${app(ARROWS[r.arrow[1]])}`);
  if (r.place) out.push(mix`${app('치수 글 놓기')} ${app(PLACES[r.place[0]])} → ${app(PLACES[r.place[1]])}`);
  for (const l of r.looks ?? []) out.push(lookText(l, n, unit));
  return out;
}

/** 줄의 세부(앞의 것일수록 중요하다 — 목록에는 앞의 둘) */
export function rowDetails(r: CmpRow, u: UnitsDisplay): Mixed[] {
  const { per, name: unit } = plainUnit(u);
  const digits = 1 + Math.ceil(Math.log10(per));
  const n = (mm: number): string => fmtNum(mm / per, digits);
  const out: Mixed[] = [];
  if (r.kind === 'tags' || r.kind === 'mats') out.push(mix`이름 ${F(r.rename![0])} → ${F(r.rename![1])}`);
  out.push(...noteDetails(r, n, unit));
  if (r.moved) out.push([`옮긴 거리 ${n(r.moved)} ${unit}${r.shift ? ` (X ${n(r.shift[0])}, Y ${n(r.shift[1])}, Z ${n(r.shift[2])})` : ''}`]);
  if (r.turn) out.push([`돌린 각 ${fmtNum(r.turn, 2)}°${r.axis ? ` (${r.axis})` : ''}`]);
  if (r.mirror) out.push(['뒤집힘(거울상)']);
  const box = (s: readonly number[]): string => `${s.map(n).join(' × ')} ${unit}`;
  if (r.size) out.push([`크기 ${box(r.size[0])} → ${box(r.size[1])}`]);
  const s = r.shape;
  if (s) {
    const pair = (label: string, v: readonly [number, number], f: (x: number) => string): void => {
      if (f(v[0]) !== f(v[1])) out.push([`${label} ${f(v[0])} → ${f(v[1])}`]);
    };
    const power = (p: number, mark: string) => (x: number): string => `${fmtNum(x / per ** p, digits)} ${unit}${mark}`;
    pair('면', s.faces, fmtCount);
    pair('모서리', s.edges, fmtCount);
    const some = (label: string, k: number): void => void (k && out.push([`${label} ${fmtCount(k)}`]));
    some('빠진 면', s.lost[0]);
    some('더해진 면', s.got[0]);
    if (!s.lost[0] && !s.got[0]) {
      some('빠진 모서리', s.lost[1]);
      some('더해진 모서리', s.got[1]);
    }
    some('앞뒤가 뒤집힌 면', s.flips ?? 0);
    pair('넓이', s.area, power(2, '²'));
    if (s.volume) pair('부피', s.volume, power(3, '³'));
  }
  for (const t of drawnTexts(r)) out.push([t]);
  if (r.mat) out.push(mix`재질 ${orNone(r.mat[0], '기본 재질')} → ${orNone(r.mat[1], '기본 재질')}`);
  if (r.faces) out.push([`재질이 바뀐 면 ${fmtCount(r.faces)}`]);
  if (r.tag) out.push(mix`태그 ${orNone(r.tag[0], '태그 없음')} → ${orNone(r.tag[1], '태그 없음')}`);
  if (r.tagged) out.push([`태그가 바뀐 면·모서리 ${fmtCount(r.tagged)}`]);
  if (r.rename && r.kind !== 'tags' && r.kind !== 'mats') out.push(mix`이름 ${orNone(r.rename[0], '(이름 없음)')} → ${orNone(r.rename[1], '(이름 없음)')}`);
  if (r.color) out.push([`색 ${r.color[0]} → ${r.color[1]}`]);
  if (r.alpha) out.push([`불투명도 ${opacityText(r.alpha[0])} → ${opacityText(r.alpha[1])}`]);
  if (r.tex) out.push(mix`무늬 ${orNone(r.tex[0], '없음')} → ${orNone(r.tex[1], '없음')}`);
  if (r.name && r.def && r.name !== r.def && r.kind === 'component') out.push(mix`정의 ${F(r.def)}`);
  if (r.placed > 1) out.push([`놓인 것 ${fmtCount(r.placed)}`]);
  if (r.off) out.push(['숨겨 두어 3D에 보이지 않음']);
  if (r.path.length) out.push(mix`감싼 그룹 ${namePath(r.path)}`);
  return out;
}

/** 견준 결과 CSV(partscsv.ts와 같은 꼴 — BOM·CRLF·수식 막기·독일어는 `;`). 길이는 지금 문서의 단위 */
export function compareCsv(r: Pick<CmpResult, 'rows'>, u: UnitsDisplay, lang: string): string {
  const comma = usesDecimalComma(lang);
  const { per, name: unit } = plainUnit(u);
  const digits = Math.ceil(3 + Math.log10(per));
  const plain = 1 + Math.ceil(Math.log10(per));
  const len = (mm: number | undefined): string => (mm === undefined ? '' : num(mm / per, digits, comma));
  const power = (v: number | undefined, p: number): string => (v === undefined ? '' : num(v / per ** p, digits, comma));
  const two = (v: readonly [string, string] | undefined, none: string): string[] => (v ? v.map((s) => text(s || uiText(none))) : ['', '']);
  const lines = r.rows.map((x) => {
    const length = x.moved !== undefined || !!x.size || !!x.shape;
    return [
      text(whatTexts(x).map(uiText).join(' · ')),
      text(mixText(rowTitle(x))),
      text(x.kind === 'component' ? x.def : ''),
      text(mixText(namePath(x.path))),
      String(x.placed),
      ...[x.moved, ...(x.shift ?? [undefined, undefined, undefined])].map(len),
      x.turn ? num(x.turn, 2, comma) : '',
      ...[0, 1].flatMap((k) => [0, 1, 2].map((i) => len(x.size?.[k as 0 | 1][i]))),
      ...[0, 1].map((k) => String(x.shape?.faces[k as 0 | 1] ?? '')),
      ...[0, 1].map((k) => power(x.shape?.area[k as 0 | 1], 2)),
      ...[0, 1].map((k) => power(x.shape?.volume?.[k as 0 | 1], 3)),
      length ? text(unit) : '',
      ...two(x.mat, '기본 재질'),
      ...two(x.tag, '태그 없음'),
      ...two(x.rename, '(이름 없음)'),
      text(
        [x.mirror ? '뒤집힘(거울상)' : '', x.faces ? `재질이 바뀐 면 ${fmtCount(x.faces)}` : '', x.color ? `색 ${x.color[0]} → ${x.color[1]}` : '', x.alpha ? `불투명도 ${opacityText(x.alpha[0])} → ${opacityText(x.alpha[1])}` : '', ...drawnTexts(x), x.off ? '숨겨 두어 3D에 보이지 않음' : '']
          .filter(Boolean)
          .map(uiText)
          .concat(noteDetails(x, (mm) => fmtNum(mm / per, plain), unit).map(mixText))
          .concat(x.tex ? mixText(mix`무늬 ${orNone(x.tex[0], '없음')} → ${orNone(x.tex[1], '없음')}`) : [])
          .join(' · '),
      ),
    ];
  });
  const was = (s: string): string => `${uiText(s)} ${uiText('(앞 판)')}`;
  const now = (s: string): string => `${uiText(s)} ${uiText('(지금)')}`;
  const both = (s: string): string[] => [was(s), now(s)];
  const size = ['가로(X)', '세로(Y)', '높이(Z)'];
  return table(
    ['달라진 것', '이름', '정의', '위치', '놓인 수', '옮긴 거리', 'X', 'Y', 'Z', '돌린 각', ...size.map(was), ...size.map(now), ...both('면'), ...both('넓이'), ...both('부피'), '단위', ...both('재질'), ...both('태그'), ...both('이름'), '비고'],
    lines,
    comma,
  );
}

// ───────────────────────── 견주기 ─────────────────────────

export class CompareView {
  private client: ParseClient | null = null;
  /** 진행(다 됐거나 실패면 null) */
  private busy: { fraction: number; stage: string } | null = null;
  private failed: Mixed | null = null;
  private result: CmpResult | null = null;
  /** 끈 갈래 */
  private readonly off = new Set<Kind | CmpPart>();
  /** 지금 차이(줄 차례, -1 = 아직) */
  private at = -1;
  /** 지금 차이가 고른 것 · 고르는 중 */
  private sel: Selection | null = null;
  private going = false;
  /** 오가기 전 카메라와 마지막으로 옮겨 놓은 카메라(끌 때 되돌린다) */
  private before: CameraState | null = null;
  private gone: CameraState | null = null;
  /** 켜며 바꾼 그리기 방식(되돌릴 것) */
  private mode: RenderMode | null = null;
  private shown = ROWS;
  private body: HTMLElement | null = null;

  constructor(
    private readonly host: CompareHost,
    private readonly d: SkpDoc,
    private readonly file: File,
  ) {}

  /** 읽고 견준다 */
  async start(): Promise<void> {
    const { d, file, host } = this;
    const client = (this.client = new ParseClient());
    this.busy = { fraction: 0, stage: '파일 읽는 중' };
    host.show(true);
    try {
      const r = await client.compare(file.name, file, d.source!, d.name, (fraction, stage) => {
        if (this.client !== client) return;
        this.busy = { fraction, stage };
        const bar = this.body?.querySelector('progress');
        if (bar) bar.value = fraction;
        const at = this.body?.querySelector('.cmp-status');
        if (at && at.textContent !== uiText(stage)) at.textContent = stage;
      });
      if (this.client !== client) return;
      if ('refused' in r) this.failed = [...r.refused.title, ' ', ...r.refused.text];
      else this.result = r;
    } catch (e) {
      if (this.client !== client) return;
      // 견주는 조각을 받지 못함(새 판 배포 뒤 옛 탭·인터넷 끊김) — 날 영어 글 대신 앱의 다른 조각과 같은 안내
      this.failed = isChunkLoadError(e) ? [chunkFailText('viewer', navigator.onLine !== false)] : errorParts(e);
    }
    client.dispose();
    this.client = this.busy = null;
    if (this.result) this.apply();
    const open = !!this.body?.isConnected && host.doc()?.panelTab === 'cmp';
    host.show();
    // 다른 탭이나 닫은 패널에서 기다렸으면 끝난 것을 알린다
    if (!open) host.notify(this.failed ? 'error' : 'info', ['앞 판과 견주기'], this.failed ?? this.summary());
  }

  /** 도는 일을 멈추고 놓는다(다른 문서를 열 때도 — 그때는 장면을 새로 올리니 3D는 그대로 둔다) */
  drop(): void {
    this.client?.dispose();
    this.client = null;
    this.busy = this.result = this.failed = null;
    this.at = -1;
  }

  /** 끈다: 3D 보기와 카메라를 켜기 전으로 */
  stop(): void {
    const { d, host } = this;
    const v = host.viewer();
    const lit = this.at >= 0;
    const drawn = !!this.result;
    this.drop();
    delete d.compare;
    if (d.panelTab === 'cmp') d.panelTab = 'info';
    if (v && drawn) {
      for (const l of DRAWN) v.removeMesh(idOf(l));
      v.setItemLooks([...d.scene.meshes, ...d.scene.lines].map((m) => [m.id, { opacity: null }] as const));
      if (this.mode && host.mode() === 'shadedEdges') host.mode(this.mode);
      host.refresh();
      if (lit) host.select(null);
      if (this.before && this.gone && near(v.getCamera(), this.gone)) host.fly(this.before);
    }
    host.show();
  }

  private isOff(r: CmpRow): boolean {
    return this.off.has(kindOf(r)) || this.off.has(partOf(r));
  }

  // ───────────────────────── 3D 보기 ─────────────────────────

  private apply(): void {
    const { d, host } = this;
    const v = host.viewer();
    const r = this.result!;
    // 그릴 것이 없으면(장면만 바뀐 것 등) 문서를 옅게 하지 않는다
    if (!v || !DRAWN.some((l) => r.layers[l].indices.length || r.layers[l].edges.length)) return;
    // 색과 모서리가 함께 보이는 방식이어야 갈래가 갈린다
    const mode = host.mode();
    if (mode !== 'shadedEdges' && mode !== 'xray' && mode !== 'noTexture') {
      this.mode = mode;
      host.mode('shadedEdges');
    }
    for (const l of DRAWN) {
      const m = overlayMesh(l, r.layers[l], r.origin);
      if (m) v.setMesh(m);
    }
    v.setItemLooks([
      ...[...d.scene.meshes, ...d.scene.lines].map((m) => [m.id, { opacity: FADE, pickable: true }] as const),
      ...DRAWN.map((l) => [idOf(l), { edgeColor: colorOf(l), ...(l === 'old' ? { opacity: 1, pickable: false } : {}) }] as const),
    ]);
    this.host.refresh();
  }

  /** 끈 갈래의 줄과, 사용자가 숨긴(숨기기·분리해서 보기·태그 끄기) 그룹의 줄을 덧그림에서 가린다 */
  private filter(r: CmpResult): void {
    const v = this.host.viewer();
    if (!v) return;
    const gone = r.rows.map((x) => this.isOff(x) || (!!x.nodes.length && x.nodes.every((n) => nodeOff(this.d, n))));
    for (const l of DRAWN) {
      const m = r.layers[l];
      const prims = rowRanges(m.tris, m.indices.length / 3, (k) => gone[k]!);
      const edges = rowRanges(m.segs, m.edges.length / 6, (k) => gone[k]!);
      v.setHiddenRanges(idOf(l), prims.length || edges.length ? { prims, edges } : null);
    }
  }

  /**
   * 문서의 보이기를 맞출 때(app.ts refreshItemVisibility): 덧그림이 대신 그리는 노드의 구간을 문서의 숨길 구간에 더한다(문서의 숨긴 노드는 그대로).
   * 끈 갈래의 노드는 문서 쪽을 다시 보인다
   */
  cover(out: Map<number, IndexRange[]>): void {
    const { d, result: r } = this;
    if (!r) return;
    this.filter(r);
    if (!d.tree || !r.hide.length) return;
    const back = new Set(this.off.size ? r.rows.flatMap((x) => (partOf(x) === 'shape' && this.isOff(x) ? x.nodes : [])) : []);
    for (const [item, list] of mergeNodeRanges(d.tree, d.scene, r.hide.filter((n) => !back.has(n)))) {
      const cur = out.get(item);
      out.set(item, cur ? normalizeRanges([...cur, ...list]) : list);
    }
  }

  /** 3D에서 누른 것이 덧그림이면 그 차이로 */
  pick(id: string, prim: number): boolean {
    const l = DRAWN.find((x) => idOf(x) === id);
    const k = l && this.result ? rowAt(this.result.layers[l].tris, prim) : -1;
    if (k < 0) return false;
    this.d.panelTab = 'cmp';
    this.host.show();
    this.go(k, false);
    this.reveal();
    return true;
  }

  /** 고른 것을 칠한 뒤(app.ts paintSelection): 지금 차이면 그 강조로 바꾸고, 다른 것을 골랐으면 지금 차이를 놓는다 */
  paint(sel: Selection | null): void {
    const v = this.host.viewer();
    const r = this.result;
    if (!r || this.at < 0 || !v) return;
    if (!this.going && (!sel || sel !== this.sel)) {
      if (sel !== this.d.selection) return;
      this.at = -1;
      this.mark();
      return;
    }
    // 재질 자체가 바뀐 줄은 그 재질을 칠한 면 강조 그대로
    if (sel?.kind === 'material') return;
    v.highlight(null);
    v.highlightRanges(null);
    const seg = rowSegments(r, this.at);
    v.setHighlightSegments(seg.length ? seg : null, { color: HERE, width: 7, hidden: 0.45, origin: r.origin });
  }

  /** 줄 k로: 그 자리를 강조하고 문서에서 고르고 카메라를 옮긴다 */
  private go(k: number, fly = true): void {
    const { d, host } = this;
    const r = this.result?.rows[k];
    if (!r) return;
    this.at = k;
    // 주석 줄의 노드는 든 그룹이다 — 그 그룹을 고르지 않는다
    const n = d.tree && partOf(r) === 'shape' ? r.nodes : [];
    this.sel =
      r.kind === 'mat' && d.materials.some((m) => m.name === r.name)
        ? { kind: 'material', name: r.name }
        : n.length === 1
          ? nodeSelection(d, n[0]!)
          : n.length > 1 && !r.path.length && r.kind === 'component'
            ? { kind: 'definition', name: r.def }
            : null;
    this.going = true;
    host.select(this.sel);
    this.going = false;
    const v = host.viewer();
    let to = v && fly && r.kind === 'scene' && !(r.what & CMP.REMOVED) ? host.scene(r.name) : null;
    if (v && fly && r.box) {
      // 아주 작은 차이도 둘레가 보이게(전체의 1/8 밑으로 당기지 않는다)
      const all = v.fitBounds;
      const pad = Math.max(...all.max.map((m, i) => m - all.min[i]!)) / 16;
      const mid = r.box.min.map((x, i) => (x + r.box!.max[i]!) / 2);
      to = host.camera({ min: r.box.min.map((x, i) => Math.min(x, mid[i]! - pad)), max: r.box.max.map((x, i) => Math.max(x, mid[i]! + pad)) } as Box3);
    }
    if (v && to) {
      this.before ??= v.getCamera();
      this.gone = to;
      host.fly(to);
    }
    this.mark();
  }

  // ───────────────────────── 탭 ─────────────────────────

  private rows(): number[] {
    return this.result!.rows.flatMap((r, i) => (this.isOff(r) ? [] : [i]));
  }

  private summary(): Mixed {
    const r = this.result!;
    return r.rows.length ? [`차이 ${fmtCount(r.rows.length)}건 · 그대로인 그룹·컴포넌트 ${fmtCount(r.same)}개`] : ['달라진 것이 없습니다.'];
  }

  render(body: HTMLElement): void {
    this.body = body;
    const { d, busy, failed } = this;
    const r = this.result;
    const btn = (label: string, run: () => void, name: string): HTMLButtonElement => {
      const b = h('button', { class: `mini-btn ${name}` }, label);
      b.addEventListener('click', run);
      return b;
    };
    const status = h('p', { class: 'cmp-status', role: failed ? 'alert' : 'status' });
    if (failed || r) {
      status.setAttribute('data-i18n-skip', '');
      status.append(...mixNodes(failed ?? this.summary()));
    } else status.textContent = busy?.stage ?? '';
    const bar = busy ? h('progress', { max: 1, value: busy.fraction, 'aria-label': '앞 판과 견주기', style: 'width:100%' }) : null;
    const notes: (HTMLElement | null)[] = [];
    if (r?.damaged) notes.push(hint('한쪽 파일은 일부만 읽어, 읽지 못한 부분이 빠진 것이나 더해진 것으로 나올 수 있습니다.'));
    if (r && r.units[0] !== r.units[1]) notes.push(hint(`단위 설정이 다릅니다(앞 판 ${r.units[0]}, 지금 문서 ${r.units[1]}). 길이는 같은 단위로 바꿔 견줬습니다.`));
    if (r?.blind) {
      const p = hint('');
      p.setAttribute('data-i18n-skip', '');
      p.append(...frameNodes('한쪽 파일에 값이 없어 견주지 못한 것: {0}', joinMixed(BLIND.filter((k) => r.blind![k]).map((k) => mix`${app(BLINDS[k])} ${fmtCount(r.blind![k]!)}`))));
      notes.push(p);
    }
    if (r?.rows.length && !d.tree && d.outlineSkipped) notes.push(hint('모형이 커서 구성 나무가 없어, 차이를 눌러도 그룹을 고르지 않습니다.'));
    body.append(
      section(
        '견주기',
        h('dl', {}, row('앞 판', this.file.name, true), row('지금 문서', d.name, true)),
        status,
        bar,
        ...notes,
        h('div', { class: 'file-acts' }, busy ? null : btn('다른 파일 고르기…', () => pickSkp(body, (f) => this.host.other(f)), 'cmp-other'), r?.rows.length ? btn('CSV 받기', () => this.csv(), 'cmp-csv') : null, btn(busy ? '취소' : '견주기 끄기', () => this.stop(), 'cmp-off')),
      ),
    );
    if (r?.rows.length) this.renderRows(body, r);
    if (!busy)
      body.append(
        section(
          '견주는 방법',
          hint('그룹과 컴포넌트를 파일에 남은 번호, 이름, 모양, 자리로 짝지어 견줍니다. 짝이 확실하지 않으면 옮긴 것으로 보지 않고 빠짐과 더해짐으로 적습니다.'),
          hint('바깥 그룹만 옮겼으면 안쪽은 적지 않습니다. 0.1 mm보다 작은 차이는 같은 것으로 봅니다.'),
          hint('문자·치수·단면·보조선은 글과 자리, 글꼴과 색, 지시선과 화살표, 치수 글을 놓는 법을 견줍니다. 글꼴이나 색, 화살표만 똑같이 바뀐 것은 한 줄로 묶습니다.'),
          hint('숨기거나 부드럽게 한 면과 모서리는 화면에 보이는 것이 달라질 때만 적습니다.'),
          hint('장면은 카메라와 보이는 태그, 그림자, 그리기 축, 켜진 단면, 스타일을 견줍니다. 해를 쓰지 않는 장면의 날짜처럼 화면에 똑같이 보이는 것은 적지 않습니다.'),
          hint('모형의 지금 그림자·그리기 축·켜진 단면·태그 보임과 워터마크, 무늬 그림의 내용은 견주지 않습니다.'),
        ),
      );
  }

  private renderRows(body: HTMLElement, r: CmpResult): void {
    const toggle = (k: Kind | CmpPart, label: string, n: number, key: HTMLElement | null): HTMLElement => {
      const cb = h('input', { type: 'checkbox', 'aria-label': label });
      cb.checked = !this.off.has(k);
      cb.addEventListener('change', () => {
        if (cb.checked) this.off.delete(k);
        else this.off.add(k);
        if (this.at >= 0 && this.isOff(r.rows[this.at]!)) this.host.select(null);
        this.host.refresh();
        list();
        this.mark();
      });
      return h('label', { class: 'prow opt' }, cb, key, h('span', { class: 'name' }, label), h('span', { class: 'count' }, fmtCount(n)));
    };
    const legend = KINDS.flatMap(([k, label, color, dash]) => {
      const n = r.rows.filter((x) => kindOf(x) === k).length;
      return n ? [toggle(k, label, n, h('span', { class: 'cmp-key', 'aria-hidden': 'true', style: `border-top: 4px ${dash ? 'dashed' : 'solid'} ${css(color)}` }))] : [];
    });
    const parts = PARTS.map(([k, label]) => [k, label, r.rows.filter((x) => partOf(x) === k).length] as const).filter(([, , n]) => n);
    if (parts.length > 1) legend.push(...parts.map(([k, label, n]) => toggle(k, label, n, null)));
    const step = (label: string, by: number): HTMLButtonElement => {
      const b = h('button', { class: `mini-btn ${by < 0 ? 'cmp-prev' : 'cmp-next'}`, title: label, 'aria-label': label, html: icon('chevron', 16) });
      b.addEventListener('click', () => {
        const all = this.rows();
        if (!all.length) return;
        const i = all.indexOf(this.at);
        this.go(all[i < 0 ? (by > 0 ? 0 : all.length - 1) : (i + by + all.length) % all.length]!);
        this.reveal();
      });
      return b;
    };
    const box = h('div', { class: 'cmp-list' });
    const add = (ul: HTMLElement, k: number): HTMLElement => {
      const x = r.rows[k]!;
      const [, , color, dash] = KINDS.find(([n]) => n === kindOf(x))!;
      const b = h(
        'button',
        { class: 'cmp-row', 'data-row': k },
        h('span', { class: 'cmp-key', 'aria-hidden': 'true', style: `border-top: 4px ${dash ? 'dashed' : 'solid'} ${css(color)}` }),
        h('span', { class: 'cmp-what' }, whatTexts(x).join(' · ')),
        h('span', { class: 'cmp-name', 'data-i18n-skip': '' }, ...mixNodes(rowTitle(x))),
        h('small', { 'data-i18n-skip': '' }, ...mixNodes(joinMixed(rowDetails(x, this.d.units).slice(0, 2)))),
      );
      b.addEventListener('click', () => this.go(k));
      ul.append(h('li', {}, b));
      return b;
    };
    const list = (): void => {
      const all = this.rows();
      const n = Math.min(this.shown, all.length);
      const ul = h('ul', {});
      for (let i = 0; i < n; i++) add(ul, all[i]!);
      const more = moreBtn(all.length, n, ROWS, (from, to) => {
        this.shown = to;
        const first = add(ul, all[from]!);
        for (let i = from + 1; i < to; i++) add(ul, all[i]!);
        this.mark();
        return first;
      });
      box.replaceChildren(ul, ...(more ? [more] : []));
    };
    list();
    body.append(
      groupSection('보일 것', ...legend),
      h('div', { class: 'cmp-nav', role: 'group', 'aria-label': '차이 오가기' }, step('이전 차이', -1), step('다음 차이', 1), h('span', { class: 'cmp-at', role: 'status' }), h('div', { class: 'cmp-here' })),
      groupSection('차이', box),
    );
    this.mark();
  }

  /** 지금 차이가 보이게 굴린다: 오가는 줄이 붙어 있으면(넓은 창) 목록의 그 줄, 아니면(휴대폰 시트) 세부가 있는 오가는 줄 */
  private reveal(): void {
    const nav = this.body?.querySelector('.cmp-nav');
    if (nav && getComputedStyle(nav).position !== 'sticky') nav.scrollIntoView?.({ block: 'start' });
    else this.body?.querySelector('.cmp-row[aria-current]')?.scrollIntoView?.({ block: 'nearest' });
  }

  /** 지금 차이만 다시 그린다(목록·초점은 그대로) */
  private mark(): void {
    const body = this.body;
    const r = this.result;
    const at = body?.querySelector('.cmp-at');
    const here = body?.querySelector('.cmp-here');
    if (!body || !r || !at || !here || this.d.panelTab !== 'cmp') return;
    const all = this.rows();
    const i = all.indexOf(this.at);
    at.textContent = `${i < 0 ? '–' : fmtCount(i + 1)} / ${fmtCount(all.length)}`;
    for (const b of body.querySelectorAll<HTMLElement>('.cmp-row')) {
      if (Number(b.dataset.row) === this.at) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    }
    if (i < 0) return here.replaceChildren(h('p', { class: 'hint' }, '차이를 누르면 그 자리로 갑니다. 3D 보기에서 색이 든 것을 눌러도 됩니다.'));
    const x = r.rows[this.at]!;
    here.replaceChildren(
      h('p', { 'data-i18n-skip': '' }, h('b', {}, whatTexts(x).map(uiText).join(' · ')), ' ', ...mixNodes(rowTitle(x))),
      h('ul', { 'data-i18n-skip': '' }, ...rowDetails(x, this.d.units).map((m) => h('li', {}, ...mixNodes(m)))),
    );
    // 붙은 줄이 목록을 가리는 만큼 목록의 줄이 내려와 멈춘다(초점 든 줄이 그 밑에 숨지 않게). 세부가 길어 목록을 다 덮을 만큼이면 붙이지 않는다
    const nav = body.querySelector<HTMLElement>('.cmp-nav')!;
    body.style.setProperty('--cmp-nav', `${nav.offsetHeight}px`);
    nav.classList.toggle('is-tall', nav.offsetHeight > innerHeight / 3);
  }

  private csv(): void {
    save(compareCsv(this.result!, this.d.units, document.documentElement.lang), nameOf(this.d.name, '-compare.csv'));
  }
}

/** 두 카메라가 같은 자리인지(옮긴 뒤 사용자가 돌리지 않았는지) */
function near(a: CameraState, b: CameraState): boolean {
  const s = Math.max(1e-9, b.distance) * 1e-3;
  return a.target.every((v, i) => Math.abs(v - b.target[i]!) < s) && Math.abs(a.distance - b.distance) < s && Math.abs(a.yaw - b.yaw) < 1e-3 && Math.abs(a.pitch - b.pitch) < 1e-3;
}
