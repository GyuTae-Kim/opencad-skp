// @vitest-environment jsdom
/**
 * 352차: 큰 목록 DOM 크기 감사(NC 338차 꼴 — 공통 기준 topic-nc338 (A)).
 * 파일이 크면 항목이 수천~수만이 되는 패널 목록(구성 나무·찾은 줄·한 단계 목록·정의 표·장면 카드·경고·태그·재질)을 두 크기로 실제 패널
 * (Panel — 탭 몸통 조각 infotab.ts)에 그려 DOM 마디 수가 항목 수에 비례하는지 세고(568차부터 600·3천 두 크기 — 표 .runtime/r352/biglist-table.md와 같음), 잘라 그린 목록은
 * ② 화면 낭독기가 전체 수와 지금 자리를 아는지(나무 줄·목록 줄 aria-setsize·aria-posinset, 표 aria-rowcount·aria-rowindex, 보이는 「처음 N개만 보입니다.」),
 * ③ 끝까지 닿는지(찾은 줄 「… n개 더 보기」 — 키보드 End·누름), ④ 찾은 결과 수를 자르는 한도가 없는지(2026-11-02 사용자 「처리는 로컬이니 파일 크기로
 * 거절하거나 자르지 말 것」 — 보이는 줄만 나눠 그리는 것은 다르다) 단언한다. 506차: 정의 표·장면 카드·장면 그림·경고·구성 나무(줄 4,000)도 「… n개 더 보기」로 끝까지. 어긴 것 목록 전체를 메시지로 낸다.
 * 문서는 시험 안에서 만든다(rowDoc에 넓은 나무·장면·경고·태그·재질을 얹음 — 파일 픽스처 0). 가볍게(로컬 3초 안 목표) — 3D 코어 없이 패널만.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { MaterialRow, OutlineRow, SkpDoc, TagRow } from '../../src/app/doc';
import { CHILD_LIMIT, LIST_LIMIT, Panel, loadPanelTabs, type PanelHost } from '../../src/app/panel';
import { SEARCH_LIMIT } from '../../src/app/search';
import type { TreeView } from '../../src/app/tree';
import { rowDoc } from './rowdoc';

// 탭 몸통 조각은 패널을 그리기 전에 받아 둔다(ci-guard 5 — kbd.test 꼴)
beforeAll(async () => {
  await loadPanelTabs();
});
afterEach(() => {
  document.body.innerHTML = '';
});

const ko = (n: number): string => n.toLocaleString('ko-KR');
const nodes = (el: Element | null | undefined): number => (el ? el.querySelectorAll('*').length : -1);
const pos = (el: Element | null | undefined): string => `${el?.getAttribute('aria-posinset')}/${el?.getAttribute('aria-setsize')}`;
const key = (el: Element, k: string): void => void el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));

/** 넓은 나무(해석기 SkpTree 꼴 — 구성 탭이 읽는 칸만): 모형 바로 아래 그룹 「조립」(노드 0) 하나, 그 안 컴포넌트 n개(「부품 i」 — 정의도 하나씩이라 정의 표 n줄) */
function wide(n: number): TreeView {
  const count = 1 + n;
  const i32 = (v: number): Int32Array => new Int32Array(count).fill(v);
  const t = {
    count,
    rootCount: 1,
    names: Array.from({ length: count }, (_, i) => (i ? `부품 ${i}` : '조립')),
    definitionNames: Array.from({ length: n }, (_, i) => `정의 ${i + 1}`),
    tagNames: [] as string[],
    parent: i32(0),
    depth: new Uint8Array(count).fill(2),
    kind: new Uint8Array(count).fill(1),
    flags: new Uint8Array(count),
    definition: Int32Array.from({ length: count }, (_, i) => i - 1),
    tag: i32(-1),
    faces: new Uint32Array(count).fill(6),
    edges: new Uint32Array(count).fill(12),
    firstChild: i32(-1),
    childCount: new Uint32Array(count),
    meshFirst: i32(-1),
    meshEnd: i32(-1),
    lineFirst: i32(-1),
    lineEnd: i32(-1),
    runsDropped: false,
    splitDepth: 9,
    listedDepth: 2,
    unlisted: false,
    itemIndex: new Map<string, number>(),
    meshCount: 0,
  };
  t.parent[0] = -1;
  t.depth[0] = 1;
  t.kind[0] = 0;
  t.firstChild[0] = 1;
  t.childCount[0] = n;
  return t as unknown as TreeView;
}

/** 큰 문서: 나무(또는 나무 없는 한 단계 목록) n·장면 n·경고 n·태그 n·재질 n */
function bigDoc(n: number, tree = true): SkpDoc {
  const d = rowDoc();
  const loose: OutlineRow = { index: 0, node: null, name: '바로 놓인 형상', kind: 'loose', definition: null, tag: 'Layer0', faces: 1, edges: 4, area: null, ids: [] };
  d.tree = tree ? wide(n) : null;
  d.expanded.add(0);
  d.outline = tree ? [loose] : Array.from({ length: n }, (_, i): OutlineRow => ({ ...loose, index: i, name: `부품 ${i + 1}`, kind: 'component', definition: `정의 ${i + 1}` }));
  d.pages = Array.from({ length: n }, (_, i) => ({ name: `장면 ${i + 1}번` }));
  d.scene.warnings = Array.from({ length: n }, (_, i) => `경고 ${i + 1}`);
  d.tags = Array.from(
    { length: n },
    (_, i): TagRow => ({ name: `태그 ${i + 1}`, default: false, faces: 6, edges: 12, hasGeometry: true, visible: true, color: null, folder: -1, lineStyle: null }),
  );
  d.materials = Array.from(
    { length: n },
    (_, i): MaterialRow => ({ name: `재질 ${i + 1}`, folder: null, color: [0.5, 0.5, 0.5, 1], textured: false, texture: null, faces: 6, backFaces: 0, area: null, meshIds: [] }),
  );
  return d;
}

const noop = (): void => {};
const host = (): PanelHost => ({
  setTagVisible: noop, setAllTagsVisible: noop, setOutlineVisible: noop, setNodeVisible: noop, setExpanded: noop, collapseAll: noop, setPickMode: noop,
  setShowSoft: noop, setShowHidden: noop, setFolderVisible: noop, setAnnotationVisible: noop, setFileSection: noop, applyPage: noop,
  hideSelection: noop, isolateSelection: noop, unhideAll: noop, isolated: false, measureHint: null, measureLogList: [],
  copyMeasure: noop, clearMeasureLog: noop,
  select: noop, selectPickedPart: noop, zoomToSelection: noop, closePanel: noop, measuring: false, view: null,
});

/** 실제 패널에 문서를 보이고 그 탭을 그린다 */
function stage(d: SkpDoc, tab: SkpDoc['panelTab']): Panel {
  const p = new Panel(host());
  document.body.append(p.el);
  p.el.hidden = false;
  d.panelTab = tab;
  p.show(d);
  return p;
}
const tab = (p: Panel, d: SkpDoc, t: SkpDoc['panelTab']): void => {
  d.panelTab = t;
  p.rerender();
};
/** 제목이 head에 맞는 절 */
const sec = (p: Panel, head: RegExp): HTMLElement | undefined => [...p.el.querySelectorAll<HTMLElement>('section')].find((s) => head.test(s.querySelector('h3')?.textContent ?? ''));
/** 그 목록이 든 절의 「… n개 더 보기」(506차 — more.ts) */
const moreOf = (el: Element | null | undefined): HTMLButtonElement | null => el?.closest('section')?.querySelector<HTMLButtonElement>(':scope > .more-btn') ?? null;
const treeItems = (p: Panel): HTMLElement[] => [...p.el.querySelectorAll<HTMLElement>('[role=tree] [role=treeitem]')];

describe('352차 (가)(나) 목록 표 — 600·3천 두 크기의 줄 수·DOM 마디 수', () => {
  it('나눠·잘라 그린 목록(나무·찾은 줄·정의 표·장면 카드·경고)은 두 크기에서 마디 수가 같고, 전부 그린 태그·재질은 5배', () => {
    expect([CHILD_LIMIT, SEARCH_LIMIT, LIST_LIMIT]).toEqual([200, 500, 2000]);
    const rows: Record<string, number[]> = {};
    const put = (k: string, v: number): void => void (rows[k] ??= []).push(v);
    for (const n of [600, 3000]) {
      const d = bigDoc(n);
      const p = stage(d, 'outline');
      const tree = p.el.querySelector('[role=tree]');
      put('나무 줄', treeItems(p).length);
      put('나무 마디', nodes(tree));
      const table = p.el.querySelector('table.ptable');
      put('정의 표 줄', table?.querySelectorAll('tbody tr').length ?? -1);
      put('정의 표 마디', nodes(table));
      d.outlineQuery = '부품';
      p.rerender();
      put('찾은 줄', treeItems(p).length);
      put('찾은 줄 마디', nodes(p.el.querySelector('[role=tree]')));
      d.outlineQuery = '';
      tab(p, d, 'info');
      const grid = p.el.querySelector('.scene-grid');
      put('장면 카드', grid?.children.length ?? -1);
      put('장면 카드 마디', nodes(grid));
      const warns = p.el.querySelector('ul.warns');
      put('경고 줄', warns?.children.length ?? -1);
      put('경고 마디', nodes(warns));
      tab(p, d, 'tags');
      const tags = sec(p, /^태그 /)?.querySelector('.plist');
      put('태그 줄', tags?.children.length ?? -1);
      put('태그 마디', nodes(tags));
      const mats = sec(p, /^재질 /)?.querySelector('.plist');
      put('재질 줄', mats?.children.length ?? -1);
      put('재질 마디', nodes(mats));
      p.el.remove();
    }
    // 표에 옮길 셈(--reporter=verbose로 보인다)
    console.log(`biglist352 ${JSON.stringify(rows)}`);
    const bad: string[] = [];
    const want: Record<string, [number, number]> = {
      // 바로 놓인 형상 + 조립 + 부품 200(CHILD_LIMIT) + 「더 보기」
      '나무 줄': [203, 203],
      // 찾은 부품 500(SEARCH_LIMIT) + 「더 보기」(352차)
      '찾은 줄': [501, 501],
      '정의 표 줄': [500, 500],
      '장면 카드': [200, 200],
      '경고 줄': [300, 300],
      '태그 줄': [600, 3000],
      // 505차: 재질도 태그처럼 모두 그린다(전에는 2,000에서 잘라 그 밖은 볼 길이 없었음)
      '재질 줄': [600, 3000],
    };
    for (const [k, v] of Object.entries(want)) if (JSON.stringify(rows[k]) !== JSON.stringify(v)) bad.push(`${k}: ${JSON.stringify(rows[k])}(기대 ${JSON.stringify(v)})`);
    // 마디: 나눠·잘라 그린 것은 크기와 상관없이 같고, 태그·재질(전부 그림 — 재질은 505차부터)은 5배
    for (const k of ['나무 마디', '찾은 줄 마디', '정의 표 마디', '장면 카드 마디', '경고 마디']) if (rows[k]![0] !== rows[k]![1] || rows[k]![0]! <= 0) bad.push(`${k}: ${rows[k]}(두 크기 같아야)`);
    if (rows['태그 마디']![1] !== 5 * rows['태그 마디']![0]!) bad.push(`태그 마디: ${rows['태그 마디']}(5배여야)`);
    if (rows['재질 마디']![1] !== 5 * rows['재질 마디']![0]!) bad.push(`재질 마디: ${rows['재질 마디']}(5배여야)`);
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('태그 줄 흐림 맞추기(패널 refreshVisibility)는 태그 수에 비례 — 이름 → 태그를 한 번 모은다(전에는 줄마다 태그 전체를 훑어 1만이면 이 시험의 태그 탭 그리기가 jsdom 14초)', () => {
    const src = readFileSync(resolve(__dirname, '../../src/app/panel.ts'), 'utf8');
    const body = src.slice(src.indexOf('  refreshVisibility(): void {'), src.indexOf('  private render('));
    expect(body).toMatch(/const byName = new Map\(d\.tags\.map\(/);
    expect(body).not.toMatch(/d\.tags\.find\(/);
  });
});

describe('352차 ② 잘라 그린 목록의 전체 수·지금 자리', () => {
  it('나무 줄·「더 보기」·찾은 줄(aria-setsize·aria-posinset), 정의 표(aria-rowcount·aria-rowindex·「… n개 더 보기」), 장면 카드(「… n개 더 보기」), 경고 줄 — 3천', () => {
    const n = 3000;
    const bad: string[] = [];
    const see = (what: string, ok: boolean): void => void (ok || bad.push(what));
    const d = bigDoc(n);
    const p = stage(d, 'outline');
    const items = treeItems(p);
    // 1단계: 바로 놓인 형상·조립 — 2개 중 1·2. 2단계: 부품 n개 중 1~200, 「더 보기」는 201째 자리
    see(`바로 놓인 형상 줄 ${pos(items[0])}`, pos(items[0]) === '1/2');
    see(`조립 줄 ${pos(items[1])}`, pos(items[1]) === '2/2');
    see(`첫 부품 줄 ${pos(items[2])}`, pos(items[2]) === `1/${n}`);
    see(`200째 부품 줄 ${pos(items[201])}`, pos(items[201]) === `200/${n}`);
    see(`나무 「더 보기」 ${items[202]?.textContent} ${pos(items[202])}`, !!items[202]?.classList.contains('more-btn') && pos(items[202]) === `201/${n}`);
    const table = p.el.querySelector('table.ptable')!;
    const trs = [...table.querySelectorAll('tr')];
    see(`정의 표 aria-rowcount ${table.getAttribute('aria-rowcount')}`, table.getAttribute('aria-rowcount') === String(n + 1));
    see(`정의 표 머리 줄 aria-rowindex ${trs[0]?.getAttribute('aria-rowindex')}`, trs[0]?.getAttribute('aria-rowindex') === '1');
    see(`정의 표 끝 줄 aria-rowindex ${trs.at(-1)?.getAttribute('aria-rowindex')}`, trs.at(-1)?.getAttribute('aria-rowindex') === '501');
    see('정의 표 절 「… n개 더 보기」', moreOf(table)?.textContent === `… ${ko(n - 500)}개 더 보기`);
    d.outlineQuery = '부품';
    p.rerender();
    const found = treeItems(p);
    see(`찾은 첫 줄 ${pos(found[0])}`, pos(found[0]) === `1/${n}`);
    see(`찾은 500째 줄 ${pos(found[499])}`, pos(found[499]) === `500/${n}`);
    // ④ 찾은 결과는 모두 쥔다 — 「더 보기」가 나머지 수를 안다
    see(`찾은 줄 「더 보기」 ${found[500]?.textContent} ${pos(found[500])}`, found[500]?.textContent === `… ${ko(n - 500)}개 더 보기` && pos(found[500]) === `501/${n}`);
    see(`찾은 수 글 ${p.el.querySelector('.search-note')?.textContent}`, p.el.querySelector('.search-note')?.textContent === `찾은 항목 ${ko(n)}개 중 처음 ${ko(500)}개`);
    d.outlineQuery = '';
    tab(p, d, 'info');
    see('장면 절 「… n개 더 보기」', moreOf(p.el.querySelector('.scene-grid'))?.textContent === `… ${ko(n - 200)}개 더 보기`);
    const li = [...p.el.querySelectorAll('ul.warns > li')];
    see(`경고 첫 줄 ${pos(li[0])}`, pos(li[0]) === `1/${n}`);
    see(`경고 끝 줄 ${pos(li.at(-1))}`, pos(li.at(-1)) === `300/${n}`);
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('나무 없는 한 단계 목록(3,000 — 처음 2,000줄)·찾은 줄도 줄마다 전체 수·자리, 한도 밑 목록(100)은 표·장면에 잘림 표시 없음', () => {
    const bad: string[] = [];
    const see = (what: string, ok: boolean): void => void (ok || bad.push(what));
    const d = bigDoc(3000, false);
    const p = stage(d, 'outline');
    const items = treeItems(p);
    see(`한 단계 목록 줄 ${items.length}`, items.length === LIST_LIMIT);
    see(`한 단계 첫 줄 ${pos(items[0])}`, pos(items[0]) === '1/3000');
    see(`한 단계 끝 줄 ${pos(items.at(-1))}`, pos(items.at(-1)) === '2000/3000');
    d.outlineQuery = '부품';
    p.rerender();
    const found = treeItems(p);
    see(`한 단계 찾은 줄 ${found.length}`, found.length === SEARCH_LIMIT + 1);
    see(`한 단계 찾은 첫 줄 ${pos(found[0])}`, pos(found[0]) === '1/3000');
    see(`한 단계 찾은 「더 보기」 ${found.at(-1)?.textContent} ${pos(found.at(-1))}`, found.at(-1)?.textContent === `… ${ko(2500)}개 더 보기` && pos(found.at(-1)) === '501/3000');
    p.el.remove();
    // 한도 밑: 다 그린 목록에는 잘림 표시를 달지 않는다(표 줄 수 = DOM 줄 수)
    const s = bigDoc(100);
    const q = stage(s, 'outline');
    see(`작은 정의 표 aria-rowcount ${q.el.querySelector('table.ptable')?.getAttribute('aria-rowcount')}`, !q.el.querySelector('table.ptable')?.hasAttribute('aria-rowcount'));
    see('작은 정의 표 잘림 글·「더 보기」 없음', !/개만 보입니다|더 보기/.test(q.el.textContent!));
    see(`작은 나무 부품 줄 ${pos(treeItems(q)[2])}`, pos(treeItems(q)[2]) === '1/100');
    tab(q, s, 'info');
    see('작은 장면 절 잘림 글·「더 보기」 없음', !/개만 보입니다|더 보기/.test(q.el.textContent!));
    expect(bad, bad.join('\n')).toEqual([]);
  });
});

describe('352차 ③④ 찾은 줄은 모두 쥐고 「… n개 더 보기」로 끝까지', () => {
  // 한 단계 목록(나무 없는 문서)도 같은 foundShown·foundMore — 줄·자리·「더 보기」 글은 위 ② 시험이 본다(가볍게 — 누름 길은 나무 하나로)
  it('키보드: 첫 줄에서 End → 「더 보기」, 누르면 나머지를 보이고 새로 보인 첫 줄로 — 다시 그려도 그대로, 글자를 새로 치면 처음 500줄부터(구성 나무)', async () => {
    for (const tree of [true]) {
      const n = 700;
      const what = tree ? '나무' : '한 단계 목록';
      const d = bigDoc(n, tree);
      const p = stage(d, 'outline');
      d.outlineQuery = '부품';
      p.rerender();
      const first = treeItems(p)[0]!;
      first.focus();
      key(first, 'End');
      const more = treeItems(p).at(-1)!;
      expect(document.activeElement, `${what}: End → 끝 줄`).toBe(more);
      expect(more.textContent, what).toBe(`… ${ko(n - SEARCH_LIMIT)}개 더 보기`);
      more.click();
      expect(treeItems(p), `${what}: 다 보임`).toHaveLength(n);
      expect(document.activeElement, `${what}: 새로 보인 첫 줄로`).toBe(treeItems(p)[SEARCH_LIMIT]);
      expect(pos(treeItems(p).at(-1)), `${what}: 끝 줄 자리`).toBe(`${n}/${n}`);
      expect(p.el.querySelector('.search-note')?.textContent, what).toBe(`찾은 항목 ${ko(n)}개`);
      p.rerender();
      expect(treeItems(p), `${what}: 다시 그려도 그대로`).toHaveLength(n);
      const input = p.el.querySelector<HTMLInputElement>('#outline-search')!;
      input.dispatchEvent(new Event('input'));
      await vi.waitFor(() => expect(treeItems(p), `${what}: 새로 치면 처음부터`).toHaveLength(SEARCH_LIMIT + 1), { timeout: 3000, interval: 10 });
      p.el.remove();
    }
  });
});

// 구성 나무 줄 4,000은 kbd.test.ts(193차 묶음)가 본다
describe('506차 정의 표·장면 카드·장면 그림·경고도 「… n개 더 보기」로 끝까지(전에는 「처음 N개만 보입니다」 글뿐이거나 글도 없이 잘림)', () => {
  const N = 1300;
  /** 끝까지 누른다 — 누를 때마다 초점이 새로 보인 첫 칸(처음 그린 수 자리)으로 가는지 보고, 끝 줄 수를 돌려준다 */
  function toEnd(list: Element, what: string, bad: string[]): number {
    for (let guard = 0; guard < 10 && moreOf(list); guard++) {
      const b = moreOf(list)!;
      const had = list.children.length;
      b.focus();
      b.click();
      const at = document.activeElement;
      const want = list.children[had];
      if (at !== want && !want?.contains(at)) bad.push(`${what}: ${had}줄 뒤 누름 — 초점 ${at?.tagName}.${at?.className}`);
    }
    return list.children.length;
  }

  it(`정의 표 ${N}: 끝 줄까지(aria-rowindex)·이은 줄도 고른 표시, 다시 그려도 그대로`, () => {
    const bad: string[] = [];
    const d = bigDoc(N);
    d.selection = { kind: 'definition', name: `정의 ${N}` };
    const p = stage(d, 'outline');
    const body = (): Element => p.el.querySelector('table.ptable tbody')!;
    expect(body().children.length).toBe(500);
    expect([toEnd(body(), '정의 표', bad), bad]).toEqual([N, []]);
    const last = [...body().children].find((r) => r.textContent!.startsWith(`정의 ${N}`))!;
    expect([last.classList.contains('sel'), last.querySelector('button')!.getAttribute('aria-pressed')]).toEqual([true, 'true']);
    expect([p.el.querySelector('table.ptable')!.getAttribute('aria-rowcount'), body().lastElementChild!.getAttribute('aria-rowindex')]).toEqual([String(N + 1), String(N + 1)]);
    p.rerender();
    expect(body().children.length).toBe(N);
    p.el.remove();
  });

  it(`장면 카드 ${N}(이름·누르면 그 장면)·경고 ${N}(+ 코어 고침 — 전체 수 안 자리)·장면 그림 ${N}`, () => {
    const bad: string[] = [];
    const d = bigDoc(N);
    d.coreIssues = [{ code: 'positions', count: 1234 }] as unknown as SkpDoc['coreIssues'];
    const applied: number[] = [];
    const p = new Panel({ ...host(), applyPage: (i: number) => void applied.push(i) });
    document.body.append(p.el);
    p.el.hidden = false;
    d.panelTab = 'info';
    p.show(d);
    const grid = (): Element => p.el.querySelector('.scene-grid')!;
    const warns = (): Element => p.el.querySelector('ul.warns')!;
    expect([grid().children.length, warns().children.length]).toEqual([200, 300]);
    expect([toEnd(grid(), '장면 카드', bad), toEnd(warns(), '경고', bad), bad]).toEqual([N, N + 1, []]);
    (grid().lastElementChild as HTMLElement).click();
    expect([applied, grid().lastElementChild!.textContent]).toEqual([[N - 1], `장면 ${N}번`]);
    expect([pos(warns().children[N - 1]), pos(warns().lastElementChild)]).toEqual([`${N}/${N + 1}`, `${N + 1}/${N + 1}`]);
    expect(warns().lastElementChild!.textContent).toContain('좌표가 깨진 정점 1,234개');
    // 장면을 누르면 패널이 다시 그려진다 — 이어 본 만큼 그대로
    p.rerender();
    expect([grid().children.length, warns().children.length]).toEqual([N, N + 1]);
    p.el.remove();
    // 장면 목록을 읽지 못한 파일: 장면 그림만
    const e = bigDoc(1);
    e.pages = [];
    e.images = { scenes: Array.from({ length: N }, (_, i) => ({ name: `그림 ${i + 1}`, path: `s${i}`, url: 'data:,' })), components: new Map(), materials: new Map() } as never;
    const q = stage(e, 'info');
    const pics = q.el.querySelector('.scene-grid')!;
    expect(pics.children.length).toBe(100);
    expect([toEnd(pics, '장면 그림', bad), bad, pics.lastElementChild!.textContent]).toEqual([N, [], `그림 ${N}`]);
    q.el.remove();
  });
});
