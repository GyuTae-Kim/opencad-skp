/**
 * 구성(아웃라이너) 찾기(순수 함수, DOM 없음) — SketchUp 아웃라이너의 거르기 칸처럼. 이름·정의·태그에 찾는 글이 들어 있으면(대소문자·한글 조합·전각과 반각 무시) 맞는다.
 * 556차부터 재질 이름·정의 설명·속성 사전(열쇠와 값)도 본다 — 이름으로 맞은 줄이 앞(차례 그대로), 그 밖으로만 맞은 줄은 그 뒤에 까닭과 함께.
 * 558차부터 앱이 붙인 이름(「모형에 바로 놓인 형상」·「(이름 없음)」)은 화면에 보이는 언어의 글로도 맞는다(전에는 다른 언어 화면에서도 한국어로 쳐야 했다). 파일이 적은 이름은 옮기지 않는다.
 */
import type { SkpAttrDictsMeta } from '../meta';
import type { OutlineRow, SkpDoc } from './doc';
import { attributeText } from './entity';
import { isAppName } from './filetext';
import { uiText } from './i18n';
import { nodeName, type TreeData } from './tree';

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

/**
 * 555차: 호환 글자까지 맞춘 꼴 — 전각·반각(ＴＡＢＬＥ ↔ table, ﾃｰﾌﾞﾙ ↔ テーブル)과 한 글자로 쓴 단위·동그라미 숫자(㎜ ↔ mm, ① ↔ 1)는 Unicode 호환 분해(NFKC),
 * 소문자로 바꿔도 다른 대소문자(STRASSE ↔ straße)는 대문자를 거쳐
 */
const wide = (text: string): string => normalizeQuery(text.normalize('NFKC').toUpperCase());
/** 이름의 두 꼴(다르면 줄을 바꿔 함께 — 찾는 글에는 줄 바꿈이 없다). 앞 꼴을 그대로 두어 전에 찾던 것은 모두 찾는다 */
const fold = (text: string): string => {
  const plain = text.normalize('NFC').replace(IGNORABLE, '').toLocaleLowerCase();
  const w = wide(text);
  return w === plain ? plain : `${plain}\n${w}`;
};
/** 찾는 글(다듬은 것 — normalizeQuery)의 두 꼴 가운데 하나라도 든 이름인지 */
const matcher = (q: string): ((folded: string | undefined) => boolean) => {
  const w = wide(q);
  return (s) => !!s && (s.includes(q) || (!!w && s.includes(w)));
};
/** 557차: 찾는 글 하나의 다듬은 꼴과 견줌 — 나무와 「바로 놓인 형상」 줄을 잇달아 찾을 때 글을 한 번만 다듬는다 */
let asked: { query: string; q: string; has: (folded: string | undefined) => boolean } | null = null;
function ask(query: string): { q: string; has: (folded: string | undefined) => boolean } {
  if (asked?.query !== query) {
    const q = normalizeQuery(query);
    asked = { query, q, has: matcher(q) };
  }
  return asked;
}
/** 558차: 앱이 붙인 이름을 지금 화면 언어의 글로 견줌(이름마다 한 번 — 앱이 붙인 이름은 몇 가지뿐이다). 언어를 바꾸면 다시 찾을 때 새 언어로 */
function shownHas(has: (folded: string | undefined) => boolean): (name: string | undefined) => boolean {
  const seen = new Map<string, boolean>();
  return (name) => {
    if (name === undefined) return false;
    let hit = seen.get(name);
    if (hit === undefined) {
      // 한국어 화면이면 이미 견준 글이다
      const text = uiText(name);
      seen.set(name, (hit = text !== name && has(fold(text))));
    }
    return hit;
  };
}
/**
 * 302차: 나무마다 다듬은(NFC·소문자) 노드 이름·정의 이름·태그 이름 — 처음 찾을 때 한 번 만들어 쥔다(전에는 글자를 칠 때마다 노드마다 셋을 다시 다듬었다 —
 * 노드 5만이면 한 글자에 15만 번). 나무 자료는 문서마다 새로 읽고 바꾸지 않는다. 558차: 끝 칸은 앱이 붙인 이름을 보이는 노드와 그 이름
 */
const folded = new WeakMap<TreeData, [string[], string[], string[], Map<number, string>]>();
/** 557차: 윗단계 목록 줄의 다듬은 이름·정의·태그(바로 놓인 형상은 태그로 찾지 않는다). 위와 같이 처음 찾을 때 한 번 */
const foldedRow = new WeakMap<OutlineRow, string[]>();

/** 556차: 이름·정의·태그 밖에서 찾을 곳을 쥔 문서 */
export type FindSource = Pick<SkpDoc, 'scene' | 'meshMaterial' | 'meshBackMaterial' | 'treeInfo' | 'attributes'>;

/** 556차: 이름·정의·태그가 아니라 이것이 맞아 찾은 까닭 — key는 속성 열쇠, text는 재질 이름·설명·속성 값 */
export interface FoundBy {
  by: '재질' | '설명' | '속성';
  key?: string;
  text: string;
}

const valueText = (v: unknown): string => (typeof v === 'string' ? v : attributeText(v));

/** 속성 사전 묶음의 열쇠·값 짝(값이 빈 열쇠는 뺀다 — SketchUp이 모든 컴포넌트에 두는 빈 칸(Owner·Status 등)의 열쇠로 온 모형이 걸리지 않게) */
function* attrPairs(dicts: SkpAttrDictsMeta | undefined): Generator<[string, string]> {
  for (const d of Object.values(dicts ?? {}))
    for (const [k, v] of Object.entries(d ?? {})) {
      const s = valueText(v);
      if (s) yield [k, s];
    }
}

/** 556차: 장면마다 다듬은 재질 이름(그 재질의 그물 차례와)·정의 설명·속성 사전 묶음(열쇠·값을 줄로 이은 글 하나 — 묶음마다 한 번만 다듬는다). 위 folded처럼 처음 찾을 때 한 번 */
interface MoreText {
  materials: { name: string; text: string; items: number[] }[];
  descriptions: string[];
  dicts: string[];
}
const moreText = new WeakMap<FindSource['scene'], MoreText>();

function moreOf(d: FindSource): MoreText {
  let m = moreText.get(d.scene);
  if (m) return m;
  const items = new Map<string, number[]>();
  d.scene.meshes.forEach((mesh, i) => {
    for (const name of new Set([d.meshMaterial.get(mesh.id), d.meshBackMaterial.get(mesh.id)])) {
      // 재질이 없는 면(앱이 붙인 「기본 재질」)은 파일의 재질 이름이 아니다
      if (!name || isAppName(name)) continue;
      const list = items.get(name);
      if (list) list.push(i);
      else items.set(name, [i]);
    }
  });
  m = {
    materials: [...items].map(([name, list]) => ({ name, text: fold(name), items: list })),
    descriptions: (d.treeInfo?.definitionDescription ?? []).map((s) => (s ? fold(s) : '')),
    dicts: d.attributes.map((x) => fold([...attrPairs(x)].flat().join('\n'))),
  };
  moreText.set(d.scene, m);
  return m;
}

/**
 * 556차: 재질 이름·정의 설명·속성 사전에 찾는 글이 든 노드인지(노드 → 까닭, 아니면 null). 재질은 그 그룹·컴포넌트에 바로 든 면의 것(앞·뒷면)이고 안쪽 그룹의 것은 안쪽이 맞는다.
 * 견주는 일은 재질·정의·사전 묶음마다 한 번이고(노드마다 아님), 까닭 글은 부를 때(보일 줄만) 고른다
 */
function findMore(t: TreeData, d: FindSource, has: (folded: string | undefined) => boolean): { hit: (n: number) => boolean; why: (n: number) => FoundBy | null } {
  const m = moreOf(d);
  const info = d.treeInfo;
  /** 그물 → 맞은 재질(1부터), 노드 → 바로 든 면의 맞은 재질 */
  const ofItem = new Int32Array(d.scene.meshes.length);
  const mats = new Int32Array(t.count);
  m.materials.forEach((x, k) => {
    if (has(x.text)) for (const i of x.items) ofItem[i] ||= k + 1;
  });
  if (ofItem.some((k) => k > 0))
    for (let r = 0; r < t.runNode.length; r++) {
      const n = t.runNode[r]!;
      if (n >= 0) mats[n] ||= ofItem[t.runItem[r]!] ?? 0;
    }
  const descriptions = m.descriptions.map(has);
  const dicts = m.dicts.map(has);
  /** 맞은 속성 사전 묶음(그 항목의 것이 먼저, 다음은 정의의 것) */
  const dictOf = (n: number): number | undefined => [info?.attrs?.[n], info?.definitionAttrs?.[t.definition[n]!]].find((k) => k !== undefined && dicts[k]);
  return {
    hit: (n) => mats[n]! > 0 || !!descriptions[t.definition[n]!] || dictOf(n) !== undefined,
    why: (n) => {
      if (mats[n]) return { by: '재질', text: m.materials[mats[n]! - 1]!.name };
      const def = t.definition[n]!;
      if (descriptions[def]) return { by: '설명', text: info!.definitionDescription[def]! };
      const k = dictOf(n);
      for (const [key, text] of attrPairs(k === undefined ? undefined : d.attributes[k])) if (has(fold(key)) || has(fold(text))) return { by: '속성', key, text };
      return null;
    },
  };
}

/** 까닭 글이 길면 맞은 곳 둘레만(긴 설명·속성 값 — 줄 하나에 통째로 넣지 않는다) */
export function foundExcerpt(text: string, query: string, around = 24): string {
  const line = text.replace(/\s+/g, ' ').trim();
  if (line.length <= 2 * around) return line;
  const at = Math.max(0, line.toLocaleLowerCase().indexOf(normalizeQuery(query)) - around / 2);
  const part = line.slice(at, at + 2 * around).replace(/^[\udc00-\udfff]|[\ud800-\udbff]$/g, '').trim();
  return `${at ? '…' : ''}${part}${at + 2 * around < line.length ? '…' : ''}`;
}

/**
 * 나무 노드 찾기: 이름·정의·태그. 노드 차례(얕은 단계부터)로 limit개까지, total은 맞은 전체 수.
 * 556차: 문서 d를 주면 재질 이름·설명·속성으로만 맞은 노드를 그 뒤에 잇고, why가 그 까닭을 준다(이름으로 맞은 노드는 null)
 */
export function searchTree(t: TreeData, query: string, limit = SEARCH_LIMIT, d?: FindSource): { nodes: number[]; total: number; why?: (n: number) => FoundBy | null } {
  const { q, has } = ask(query);
  const nodes: number[] = [];
  let total = 0;
  if (!q) return { nodes, total };
  let f = folded.get(t);
  if (!f) {
    const own = new Map<number, string>();
    const names = Array.from({ length: t.count }, (_, i) => {
      const name = nodeName(t, i);
      if (isAppName(name)) own.set(i, name);
      return fold(name);
    });
    folded.set(t, (f = [names, t.definitionNames.map(fold), t.tagNames.map(fold), own]));
  }
  const [names, defs, tags, own] = f;
  const more = d && findMore(t, d, has);
  const shown = shownHas(has);
  const named = (i: number): boolean => has(names[i]) || has(defs[t.definition[i]!]) || has(tags[t.tag[i]!]) || shown(own.get(i));
  const rest: number[] = [];
  for (let i = 0; i < t.count; i++) {
    const list = named(i) ? nodes : more?.hit(i) ? rest : null;
    if (!list) continue;
    total++;
    if (list.length < limit) list.push(i);
  }
  for (const i of rest) if (nodes.length < limit) nodes.push(i);
  return more ? { nodes, total, why: (n) => (named(n) ? null : more.why(n)) } : { nodes, total };
}

/**
 * 윗단계 목록(나무가 없을 때와 나무의 「모형에 바로 놓인 형상」 줄) 찾기: 이름·정의·태그.
 * 557차: 문서 d를 주면 그 줄의 면에 보이는 재질 이름으로만 맞은 줄도 그 뒤에 잇고, why가 그 까닭을 준다(searchTree와 같은 규칙 — 앱이 붙인 「기본 재질」은 뺀다)
 */
export function searchOutline(rows: readonly OutlineRow[], query: string, limit = SEARCH_LIMIT, d?: FindSource): { rows: OutlineRow[]; total: number; why: (r: OutlineRow) => FoundBy | null } {
  const { q, has } = ask(query);
  const out: OutlineRow[] = [];
  const by = new Map<OutlineRow, FoundBy>();
  const why = (r: OutlineRow): FoundBy | null => by.get(r) ?? null;
  let total = 0;
  if (!q || !rows.length) return { rows: out, total, why };
  const mats = d ? moreOf(d).materials.filter((x) => has(x.text)) : [];
  const shown = shownHas(has);
  const rest: OutlineRow[] = [];
  for (const r of rows) {
    let texts = foldedRow.get(r);
    if (!texts) foldedRow.set(r, (texts = [r.name, r.definition ?? '', r.kind === 'loose' ? '' : r.tag].map(fold)));
    if (!texts.some(has) && !(isAppName(r.name) && shown(r.name))) {
      const ids = new Set(mats.length ? r.ids : []);
      const mat = mats.find((x) => x.items.some((i) => ids.has(d!.scene.meshes[i]!.id)));
      if (!mat) continue;
      by.set(r, { by: '재질', text: mat.name });
      rest.push(r);
    } else if (out.length < limit) out.push(r);
    total++;
  }
  for (const r of rest) if (out.length < limit) out.push(r);
  return { rows: out, total, why };
}

/** 나무 노드의 경로 글(부모들, "집 › 1층"). name: 이름마다 바꾸기(215차 — 찾기 줄은 앱 자리 이름 「(이름 없음)」만 화면 언어로, 앱의 uiName) */
export function parentPath(t: TreeData, i: number, name: (s: string) => string = (s) => s): string {
  const names: string[] = [];
  for (let k = t.parent[i]!, n = 0; k >= 0 && n < 64; k = t.parent[k]!, n++) names.push(name(nodeName(t, k)));
  return names.reverse().join(' › ');
}
