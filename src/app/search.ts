/**
 * 구성(아웃라이너) 찾기와 정의별 인스턴스 모으기(순수 함수, DOM 없음) — SketchUp 아웃라이너의 거르기 칸과
 * 컴포넌트 창의 "인스턴스 고르기"처럼. 이름·정의·태그에 찾는 글이 들어 있으면(대소문자·한글 조합 무시) 맞는다.
 */
import type { OutlineRow } from './doc';
import { nodeDefinition, nodeName, type TreeData } from './tree';

/** 한 번에 보이는 찾은 항목 수 */
export const SEARCH_LIMIT = 500;

/**
 * 기본 무시 글자(Unicode Default_Ignorable_Code_Point — U+00AD·U+200B~U+200F·U+2060~U+206F·U+FEFF·이체 선택자 등). 501차: 찾기는 이름·찾는 글 모두에서 건너뛴다
 * (W3C Character Model: String Matching §2.9 — 「find」 기능에는 더한 같음이 맞음, Firefox 82 찾기 「ignore non-matching default-ignorable characters」).
 * 343차가 앞끝 FSI(U+2068)·뒤끝 PDI(U+2069)만 벗기던 것(나무·찾은 줄 이름 마디를 복사해 넣은 찾는 글)도 이 안에 든다. includes로 찾으니 맞는 것이 늘기만 한다
 */
const IGNORABLE = /\p{Default_Ignorable_Code_Point}/gu;

/** 찾는 글 다듬기(기본 무시 글자 빼기, 앞뒤 빈칸, 소문자, 한글 조합 NFC) — 보이지 않는 글자뿐이면 빈 글(찾지 않음) */
export function normalizeQuery(q: string): string {
  return q.normalize('NFC').replace(IGNORABLE, '').trim().toLocaleLowerCase();
}

const fold = (text: string): string => text.normalize('NFC').replace(IGNORABLE, '').toLocaleLowerCase();
const has = (text: string, q: string): boolean => fold(text).includes(q);
/**
 * 302차: 나무마다 다듬은(NFC·소문자) 노드 이름·정의 이름·태그 이름 — 처음 찾을 때 한 번 만들어 쥔다(전에는 글자를 칠 때마다 노드마다 셋을 다시 다듬었다 —
 * 노드 5만이면 한 글자에 15만 번). 나무 자료는 문서마다 새로 읽고 바꾸지 않는다
 */
const folded = new WeakMap<TreeData, [string[], string[], string[]]>();

/** 나무 노드 찾기: 이름·정의·태그. 노드 차례(얕은 단계부터)로 limit개까지, total은 맞은 전체 수 */
export function searchTree(t: TreeData, query: string, limit = SEARCH_LIMIT): { nodes: number[]; total: number } {
  const q = normalizeQuery(query);
  const nodes: number[] = [];
  let total = 0;
  if (!q) return { nodes, total };
  let f = folded.get(t);
  if (!f) folded.set(t, (f = [Array.from({ length: t.count }, (_, i) => fold(nodeName(t, i))), t.definitionNames.map(fold), t.tagNames.map(fold)]));
  const [names, defs, tags] = f;
  for (let i = 0; i < t.count; i++) {
    if (!(names[i]!.includes(q) || (defs[t.definition[i]!] ?? '').includes(q) || (tags[t.tag[i]!] ?? '').includes(q))) continue;
    total++;
    if (nodes.length < limit) nodes.push(i);
  }
  return { nodes, total };
}

/** 윗단계 목록(나무가 없을 때) 찾기: 이름·정의·태그 */
export function searchOutline(rows: readonly OutlineRow[], query: string, limit = SEARCH_LIMIT): { rows: OutlineRow[]; total: number } {
  const q = normalizeQuery(query);
  const out: OutlineRow[] = [];
  let total = 0;
  if (!q) return { rows: out, total };
  for (const r of rows) {
    if (!(has(r.name, q) || has(r.definition ?? '', q) || (r.kind !== 'loose' && has(r.tag, q)))) continue;
    total++;
    if (out.length < limit) out.push(r);
  }
  return { rows: out, total };
}

/** 정의 이름이 같은 컴포넌트 노드(모든 단계) */
export function definitionNodes(t: TreeData, name: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < t.count; i++) if (t.kind[i] === 1 && nodeDefinition(t, i) === name) out.push(i);
  return out;
}

/** 나무 노드의 경로 글(부모들, "집 › 1층"). name: 이름마다 바꾸기(215차 — 찾기 줄은 앱 자리 이름 「(이름 없음)」만 화면 언어로, 앱의 uiName) */
export function parentPath(t: TreeData, i: number, name: (s: string) => string = (s) => s): string {
  const names: string[] = [];
  for (let k = t.parent[i]!, n = 0; k >= 0 && n < 64; k = t.parent[k]!, n++) names.push(name(nodeName(t, k)));
  return names.reverse().join(' › ');
}
