import { describe, expect, it, vi } from 'vitest';
import { createDoc, selectionDefinition, selectedDefinitionNodes, selectionEntity, selectionIds, selectionRanges, selectionText } from '../../src/app/doc';
import { foundExcerpt, normalizeQuery, parentPath, searchOutline, searchTree, type FindSource } from '../../src/app/search';
import { definitionNodes, nodeDefinition, nodeName } from '../../src/app/tree';
import { sampleSkpBytes } from '../../src/app/sample';
import { skpToScene } from '../../src/index';
import { mfcOf, vffOf, type Ents, type Model } from '../twowriters';
import { translate } from '../../site/i18n.mjs';

/** 화면 언어(558차 — 번역층 installLocalization 대신) */
const ui = vi.hoisted(() => ({ lang: 'ko' }));
vi.mock('../../src/app/i18n', async (original) => ({ ...(await original<typeof import('../../src/app/i18n')>()), uiText: (text: string) => translate(text, ui.lang) }));

const doc = () => createDoc('예제.skp', 1, { scene: skpToScene(sampleSkpBytes(), { name: '예제', outline: true }), ms: 1 });

describe('구성 찾기', () => {
  it('이름·정의·태그에 든 글(대소문자·앞뒤 빈칸 무시)로 노드를 찾는다', () => {
    const d = doc();
    const t = d.tree!;
    expect(normalizeQuery('  ChAiR ')).toBe('chair');
    // 의자 넷과 그 안쪽(이름·정의에 "의자"가 든 부품)
    const chairs = searchTree(t, '의자');
    expect(chairs.nodes.filter((n) => nodeDefinition(t, n) === '의자').length).toBe(4);
    expect(chairs.nodes.every((n) => `${nodeName(t, n)} ${nodeDefinition(t, n)}`.includes('의자'))).toBe(true);
    // 태그로도 찾는다(가구 태그 = 의자 넷 + 탁자)
    expect(searchTree(t, '가구').total).toBeGreaterThanOrEqual(5);
    expect(searchTree(t, '없는 이름').total).toBe(0);
    expect(searchTree(t, '   ')).toEqual({ nodes: [], total: 0 });
    // 한도
    const one = searchTree(t, '의자', 1);
    expect(one).toEqual({ nodes: [chairs.nodes[0]], total: chairs.total });
  });

  it('555차: 전각·반각, 한 글자로 쓴 단위, 소문자로 바꿔도 다른 대소문자를 어느 쪽으로 쳐도 찾는다 — 전에 찾던 것은 그대로', () => {
    const d = doc();
    const t = d.tree!;
    const names = ['ＴＡＢＬＥ　１', 'table 1', 'ﾃｰﾌﾞﾙ', 'テーブル', 'STRASSE', 'straße', '500㎜ 장', '500mm 장', 'ㄱㅏ', '가', 'ｶﾞﾗｽ', '①번'];
    // 이름만 바꾼 나무(정의·태그는 하나로)
    const tree = (list: string[]): typeof t => ({ ...t, count: list.length, names: list, definition: new Int32Array(list.length), definitionNames: ['—'], tag: new Int32Array(list.length), tagNames: ['—'] });
    const view = tree(names);
    const found = (q: string): string[] => searchTree(view, q).nodes.map((n) => names[n]!);
    const EACH: [string, string[]][] = [
      ['table 1', ['ＴＡＢＬＥ　１', 'table 1']],
      ['ｔａｂｌｅ', ['ＴＡＢＬＥ　１', 'table 1']],
      ['テーブル', ['ﾃｰﾌﾞﾙ', 'テーブル']],
      ['ﾃｰﾌﾞﾙ', ['ﾃｰﾌﾞﾙ', 'テーブル']],
      ['Straße', ['STRASSE', 'straße']],
      ['strasse', ['STRASSE', 'straße']],
      ['500MM', ['500㎜ 장', '500mm 장']],
      ['㎜', ['500㎜ 장', '500mm 장']],
      ['1번', ['①번']],
      // 전에 찾던 것(호환 분해하면 합쳐지는 글자)도 그대로
      ['ㄱ', ['ㄱㅏ']],
      ['ｶ', ['ｶﾞﾗｽ']],
      ['가', ['ㄱㅏ', '가']],
      ['없는 이름', []],
    ];
    for (const [q, want] of EACH) expect.soft(found(q), q).toEqual(want);
    // 고치기 전 규칙(NFC·소문자)이 찾던 것은 모두 찾는다 — 이름마다 그 이름과 앞 글자로
    const before = (s: string): string => s.normalize('NFC').toLocaleLowerCase();
    for (const q of names.flatMap((n) => [n, n.slice(0, 1), n.toUpperCase()]).filter((s) => s.trim()))
      for (const n of names.filter((x) => before(x).includes(before(q).trim()))) expect.soft(found(q), `${q} → ${n}`).toContain(n);
    // 윗단계 목록도 같은 규칙
    const rows = names.map((name) => ({ ...d.outline.find((r) => r.kind !== 'loose')!, name, definition: null, tag: '' }));
    for (const [q, want] of EACH) expect.soft(searchOutline(rows, q).rows.map((r) => r.name), `목록 ${q}`).toEqual(want);
  });

  it('556차: 재질 이름·정의 설명·속성(열쇠와 값)으로도 찾는다 — 이름으로 찾던 것이 앞(차례 그대로), 까닭과 함께, 빈 속성·쓰지 않은 재질·「기본 재질」은 빼고(두 꼴)', () => {
    const box = (mat?: number, back?: number): Ents => ({
      pts: [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]],
      faces: [{ loops: [[0, 1, 2, 3]], ...(mat !== undefined ? { mat } : {}), ...(back !== undefined ? { back } : {}) }],
    });
    const at = (x: number): number[] => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, 0, 0, 1];
    const long = `${'이 문은 '.repeat(40)}방화 인증 KFI-77 제품 ${'끝 글 '.repeat(40)}`;
    const m: Model = {
      layers: [{ name: 'Layer0' }, { name: '오크 가구' }],
      materials: [{ name: '회색', rgb: [200, 200, 200] }, { name: '오크 무늬목', rgb: [200, 150, 90] }, { name: 'Ｓｔｅｅｌ', rgb: [120, 130, 140] }, { name: '안 쓴 오크', rgb: [1, 2, 3] }],
      defs: [
        { name: '상판', kind: 'component', ents: box(1), description: '식탁 윗판' },
        { name: '다리', kind: 'component', ents: box(0, 1) },
        { name: '상자', kind: 'component', ents: box() },
        { name: 'Group#1', kind: 'group', ents: { ...box(0), insts: [{ kind: 'component', def: 0, name: '', m: at(0) }, { kind: 'component', def: 1, name: '', m: at(20), attrs: [['부품', [['번호', 'A-102'], ['수량', { i32: 4 }]]]] }] } },
        { name: '문', kind: 'component', ents: box(0), description: long },
      ],
      root: {
        insts: [
          { kind: 'group', def: 3, name: '식탁', m: at(0) },
          { kind: 'component', def: 2, name: '칠한 상자', m: at(60), mat: 2 },
          { kind: 'component', def: 2, name: '오크 상자', m: at(80), attrs: [['부품', [['번호', 'B-7'], ['재질', '오크']]]] },
          { kind: 'component', def: 4, name: '현관', m: at(100), layer: 1 },
          { kind: 'component', def: 2, name: '자료', m: at(140), attrs: [['SU_InstanceSet', [['Owner', ''], ['Status', '']]], ['치수', [['폭', { f64: 12.5 }], ['잠금', true]]]] },
        ],
      },
    };
    for (const [form, bytes] of [['2021+', vffOf(m)], ['2020', mfcOf(m)]] as const) {
      const d = createDoc('찾기.skp', 1, { scene: skpToScene(bytes, { name: '찾기', outline: true }), ms: 1 });
      const t = d.tree!;
      const found = (q: string, limit?: number): string[] => {
        const r = searchTree(t, q, limit, d);
        return r.nodes.map((n) => {
          const w = r.why!(n);
          return nodeName(t, n) + (w ? ` ← ${w.by}${w.key ? ` ${w.key}` : ''}: ${foundExcerpt(w.text, q)}` : '');
        });
      };
      const EACH: [string, string[]][] = [
        // 이름(오크 상자)·태그(현관)로 맞은 것이 노드 차례로 먼저, 바로 든 면의 재질(뒷면도)로 맞은 것이 뒤에. 식탁 그룹은 안쪽만 오크
        ['오크', ['오크 상자', '현관', '상판 ← 재질: 오크 무늬목', '다리 ← 재질: 오크 무늬목']],
        // 인스턴스에 칠한 재질, 전각
        ['steel', ['칠한 상자 ← 재질: Ｓｔｅｅｌ']],
        ['식탁', ['식탁', '상판 ← 설명: 식탁 윗판']],
        ['a-102', ['다리 ← 속성 번호: A-102']],
        ['번호', ['오크 상자 ← 속성 번호: B-7', '다리 ← 속성 번호: A-102']],
        ['12.5', ['자료 ← 속성 폭: 12.5']],
        ['kfi', ['현관 ← 설명: …이 문은 방화 인증 KFI-77 제품 끝 글 끝 글 끝 글 끝 글 끝 글 끝 글 끝…']],
        // SketchUp이 모든 컴포넌트에 두는 빈 칸, 쓰지 않은 재질, 앱이 붙인 이름
        ['owner', []],
        ['안 쓴', []],
        ['기본 재질', []],
        ['없는 글', []],
      ];
      for (const [q, want] of EACH) expect.soft(found(q), `${form} ${q}`).toEqual(want);
      // 한도: 보일 줄은 앞에서부터, 수는 모두
      expect.soft([found('오크', 3), searchTree(t, '오크', 3, d).total], form).toEqual([['오크 상자', '현관', '상판 ← 재질: 오크 무늬목'], 4]);
      // 문서 없이 부르면(이름·정의·태그만) 전과 같다
      expect.soft(searchTree(t, '오크').nodes.map((n) => nodeName(t, n)), form).toEqual(['오크 상자', '현관']);
    }
  });

  it('556차: 정의에 적힌 속성도 찾고(인스턴스 것이 먼저), 재질·속성이 많아도 글자마다 다시 다듬지 않는다', () => {
    const d = doc();
    const t = d.tree!;
    const n = searchTree(t, '탁자').nodes[0]!;
    const def = t.definition[n]!;
    const info = { ...d.treeInfo!, attrs: new Int32Array(t.count).fill(-1), definitionAttrs: new Int32Array(t.definitionNames.length).fill(-1), definitionDescription: t.definitionNames.map(() => '') };
    info.definitionAttrs[def] = 0;
    info.attrs[n] = 1;
    const x: FindSource = { ...d, treeInfo: info, attributes: [{ 제품: { 제조사: 'ACME 목공', 재고: 3 } }, { 제품: { 제조사: 'ACME 지점' } }] };
    const r = searchTree(t, 'acme', Infinity, x);
    expect(r.nodes.map((i) => r.why!(i))).toEqual([{ by: '속성', key: '제조사', text: 'ACME 지점' }]);
    expect(searchTree(t, '목공', Infinity, x).nodes).toEqual([n]);
    const calls = vi.spyOn(String.prototype, 'normalize');
    try {
      searchTree(t, 'ac', Infinity, x);
      // 찾는 글만(두 꼴) — 이름·재질·속성은 처음 찾을 때 다듬어 둔 것
      expect(calls.mock.calls.length).toBeLessThanOrEqual(4);
    } finally {
      calls.mockRestore();
    }
  });

  it('나무가 없는 윗단계 목록도 거른다(바로 놓인 형상은 태그로 찾지 않는다)', () => {
    const d = doc();
    const res = searchOutline(d.outline, '나무');
    expect(res.total).toBe(3);
    expect(res.rows.every((r) => r.definition === '나무')).toBe(true);
    expect(searchOutline(d.outline, '').total).toBe(0);
  });

  it('557차: 그룹 밖에 바로 놓인 형상도 보이는 재질 이름으로 찾는다 — 나무가 없는 모형도, 나무 노드와 같은 규칙으로(쓰지 않은 재질·「기본 재질」은 빼고, 두 꼴)', () => {
    const quad = (x: number, o: { mat?: number; back?: number; hidden?: boolean }): Ents => ({ pts: [[x, 0, 0], [x + 10, 0, 0], [x + 10, 10, 0], [x, 10, 0]], faces: [{ loops: [[0, 1, 2, 3]], ...o }] });
    const join = (...qs: Ents[]): Ents => ({ pts: qs.flatMap((q) => q.pts!), faces: qs.flatMap((q, k) => q.faces!.map((f) => ({ ...f, loops: f.loops.map((l) => l.map((i) => i + 4 * k)) }))) });
    const own = join(quad(0, { mat: 1 }), quad(20, { back: 2 }), quad(40, {}), quad(60, { mat: 3, hidden: true }));
    const m: Model = {
      layers: [{ name: 'Layer0' }],
      materials: ['회색', '오크 무늬목', '뒤판 자작', '숨긴 단풍', '안 쓴 벚'].map((name, i) => ({ name, rgb: [10 * i, 20, 30] })),
      defs: [{ name: '상자', kind: 'component', ents: join(quad(0, { mat: 0 }), quad(20, { mat: 3, hidden: true })) }],
      root: own,
    };
    const placed: Model = { ...m, root: { ...own, insts: [{ kind: 'component', def: 0, name: '오크 상자', m: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 50, 0, 1] }] } };
    for (const [form, bytes, tree] of [['2021+', vffOf(m), false], ['2020', mfcOf(m), false], ['2021+ 나무', vffOf(placed), true], ['2020 나무', mfcOf(placed), true]] as const) {
      const d = createDoc('찾기.skp', 1, { scene: skpToScene(bytes, { name: '찾기', outline: true, extras: true }), ms: 1 });
      expect.soft(!!d.tree, form).toBe(tree);
      const found = (q: string): (string | null)[] => {
        const r = searchOutline(d.outline, q, undefined, d);
        expect.soft(r.total, `${form} ${q}`).toBe(r.rows.length);
        return r.rows.map((x) => (r.why(x) ? `${x.kind} ← ${r.why(x)!.by}: ${r.why(x)!.text}` : x.name));
      };
      // 이름으로 맞은 줄이 먼저, 재질로 맞은 줄이 뒤에(전각으로 쳐도)
      expect.soft(found('오크'), form).toEqual([...(tree ? ['오크 상자'] : []), 'loose ← 재질: 오크 무늬목']);
      expect.soft(found('자작'), form).toEqual(['loose ← 재질: 뒤판 자작']);
      expect.soft(found('회색'), form).toEqual(tree ? ['component ← 재질: 회색'] : []);
      // 숨긴 면에만 쓴 재질도 나무 노드와 바로 놓인 형상이 같게 찾아진다(「숨긴 형상 보기」로 볼 수 있는 면)
      expect.soft(found('단풍'), form).toEqual(['loose ← 재질: 숨긴 단풍', ...(tree ? ['component ← 재질: 숨긴 단풍'] : [])]);
      if (d.tree) expect.soft(searchTree(d.tree, '단풍', undefined, d).total, form).toBe(1);
      for (const q of ['벚', '기본 재질', 'layer0']) expect.soft(found(q).filter((x) => x?.startsWith('loose')), `${form} ${q}`).toEqual([]);
      // 이름(앱이 붙인 자리 이름)으로는 전처럼 찾고 까닭이 없다. 문서 없이 부르면 재질을 보지 않는다
      expect.soft(found('바로 놓인'), form).toEqual(['모형에 바로 놓인 형상']);
      expect.soft(searchOutline(d.outline, '자작').total, form).toBe(0);
      // 글자를 칠 때마다 줄·재질 이름을 다시 다듬지 않는다(찾는 글만 — 나무와 목록을 잇달아 찾아도 한 번)
      const spy = vi.spyOn(String.prototype, 'normalize');
      try {
        if (d.tree) searchTree(d.tree, '자작나', undefined, d);
        searchOutline(d.outline, '자작나', undefined, d);
        expect.soft(spy.mock.calls.length, form).toBeLessThanOrEqual(3);
      } finally {
        spy.mockRestore();
      }
      // 한도: 보일 줄은 앞에서부터, 수는 모두
      expect.soft([searchOutline(d.outline, '오크', 1, d).rows.length, searchOutline(d.outline, '오크', 1, d).total], form).toEqual([1, tree ? 2 : 1]);
    }
  });

  it('558차: 앱이 붙인 이름(「모형에 바로 놓인 형상」·「(이름 없음)」)은 화면에 보이는 언어의 글로도 찾는다 — 한국어로 치던 것은 그대로, 파일이 적은 이름은 옮기지 않는다(두 꼴)', () => {
    const quad: Ents = { pts: [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]], faces: [{ loops: [[0, 1, 2, 3]] }] };
    const at = (x: number): number[] => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, 0, 0, 1];
    const m: Model = {
      layers: [{ name: 'Layer0' }],
      defs: [{ name: '', kind: 'group', ents: quad }, { name: '의자', kind: 'component', ents: quad }],
      root: { ...quad, insts: [{ kind: 'group', def: 0, m: at(20) }, { kind: 'component', def: 1, m: at(40) }, { kind: 'component', def: 1, name: 'No name plate', m: at(60) }] },
    };
    try {
      for (const [form, bytes] of [['2021+', vffOf(m)], ['2020', mfcOf(m)]] as const) {
        const d = createDoc('찾기.skp', 1, { scene: skpToScene(bytes, { name: '찾기', outline: true, extras: true }), ms: 1 });
        const t = d.tree!;
        /** 나무에서 찾은 이름들과 목록에서 찾은 이름들(까닭이 붙으면 이름이 아니라 다른 것으로 맞은 것) */
        const found = (q: string): [string[], string[]] => {
          const a = searchTree(t, q, undefined, d);
          const b = searchOutline(d.outline, q, undefined, d);
          expect.soft([a.nodes.map((n) => a.why!(n)), b.rows.map((r) => b.why(r))].flat().every((w) => w === null), `${form} ${q}`).toBe(true);
          return [a.nodes.map((n) => nodeName(t, n)), b.rows.map((r) => r.name).filter((x) => x === '모형에 바로 놓인 형상')];
        };
        const none: [string[], string[]] = [[], []];
        // 이름 없는 정의를 2020 이하 꼴은 「#번호」로 적으므로 「(이름 없음)」은 2021 이후 꼴에만 있다
        const blank = form === '2021+' ? ['(이름 없음)'] : [];
        expect.soft(Array.from({ length: t.count }, (_, n) => nodeName(t, n)).filter((x) => x === '(이름 없음)'), form).toEqual(blank);
        for (const lang of ['ko', 'en', 'de', 'ja', 'zh-CN']) {
          ui.lang = lang;
          const [loose, unnamed] = [translate('모형에 바로 놓인 형상', lang), translate('(이름 없음)', lang)];
          // 화면에 보이는 글 통째로도, 앞부분만으로도(괄호 없이)
          for (const q of [loose, loose.slice(0, 6), loose.toUpperCase()]) expect.soft(found(q)[1], `${form} ${lang} ${q}`).toEqual(['모형에 바로 놓인 형상']);
          for (const q of [unnamed, unnamed.slice(1, 4)]) expect.soft(found(q)[0].filter((x) => x !== 'No name plate'), `${form} ${lang} ${q}`).toEqual(blank);
          // 전에 찾던 글(한국어)도 그대로, 파일 이름은 원래 글로만
          expect.soft([found('바로 놓인')[1], found('이름 없음')[0], found('의자')[0]], `${form} ${lang}`).toEqual([['모형에 바로 놓인 형상'], blank, ['의자', 'No name plate']]);
          expect.soft([found('chair'), found('stuhl'), found('椅子')], `${form} ${lang}`).toEqual([none, none, none]);
          // 파일 이름이 같은 글이면 함께(차례는 나무 차례)
          expect.soft(found('no name')[0], `${form} ${lang}`).toEqual([...(lang === 'en' ? blank : []), 'No name plate']);
          expect.soft(found('directly')[1], `${form} ${lang}`).toEqual(lang === 'en' ? ['모형에 바로 놓인 형상'] : []);
        }
      }
    } finally {
      ui.lang = 'ko';
    }
  });

  it('경로 글은 부모들(맨 위부터)', () => {
    const d = doc();
    const t = d.tree!;
    const deep = Array.from({ length: t.count }, (_, i) => i).find((i) => t.parent[i]! >= 0)!;
    expect(parentPath(t, deep)).toBe(nodeName(t, t.parent[deep]!));
    expect(parentPath(t, 0)).toBe('');
  });
});

describe('같은 정의 모두 고르기', () => {
  it('정의 줄 → 인스턴스 모두(따로 나눈 노드는 항목, 깊은 노드는 구간), 엔티티는 컴포넌트 n개', () => {
    const d = doc();
    const t = d.tree!;
    const nodes = definitionNodes(t, '의자');
    expect(nodes.length).toBe(4);
    const sel = { kind: 'definition' as const, name: '의자' };
    expect(selectedDefinitionNodes(d, sel)).toEqual(nodes);
    const ids = selectionIds(d, sel);
    const ranges = selectionRanges(d, sel);
    // 인스턴스 넷이 모두 강조된다(항목째든 구간이든)
    expect(ids.length + (ranges?.size ?? 0)).toBeGreaterThan(0);
    d.selection = sel;
    const e = selectionEntity(d);
    expect(e).toMatchObject({ kind: 'component', count: 4, definition: '의자', instances: 4, faces: 31 * 4 });
    expect(selectionText(d, sel)).toBe('컴포넌트 정의 의자 · 놓인 수 4개');
  });

  it('고른 컴포넌트가 둘 이상 놓였으면 그 정의를 알려 준다(하나뿐이거나 그룹이면 null)', () => {
    const d = doc();
    const chair = d.outline.find((r) => r.definition === '의자')!;
    expect(selectionDefinition(d, { kind: 'outline', index: chair.index })).toEqual({ name: '의자', count: 4 });
    const table = d.outline.find((r) => r.definition === '탁자')!;
    expect(selectionDefinition(d, { kind: 'outline', index: table.index })).toBeNull();
    const house = d.outline.find((r) => r.kind === 'group')!;
    expect(selectionDefinition(d, { kind: 'outline', index: house.index })).toBeNull();
    expect(selectionDefinition(d, null)).toBeNull();
  });
});
