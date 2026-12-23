// @vitest-environment jsdom
/**
 * 파일에서 온 글(이름·설명·속성 사전 등)이 화면 번역층에 바뀌지 않는지(52차).
 * 번역층은 사전 열쇠와 같은 글 마디를 통째로 바꾸고(재질 이름 "무늬" → "Texture"), 다른 언어 사전의 번역 글을 원문으로 되찾으며
 * (일본어 화면의 이름 "Texture" → "テクスチャ"), 틀이 맞지 않으면 " · "·" — "로 나눈 조각마다 옮긴다("태그 무늬 · 이" → "Tag 무늬 · This").
 * 사전 열쇠·번역 글과 같은 이름, 나눔 글을 품은 이름, HTML 같은 이름을 가진 합성 모형을 패널(태그·구성·선택·정보 탭, 속성 사전, 아래 띠)로
 * 그리고 영어·독일어·일본어·중국어와 다시 한국어로 바꾸며, 이름이었던 글 마디·속성이 다른 글로 바뀐 일이 없는지와 앱 글은 옮겨지는지 본다.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { skpToScene } from '../../src/index';
import { createDoc, selectionParts, selectionText, type Selection, type SkpDoc } from '../../src/app/doc';
import { entityInfo, type EntityInput } from '../../src/app/entity';
import { DEFAULT_UNITS } from '../../src/app/units';
import { fileText, fillSlots, isAppName, joinMixed, mix, nameText, plainText, slotText } from '../../src/app/filetext';
import { warningParts } from '../../src/app/warntext';
import { errorParts, installLocalization, mixNodes, mixText, uiName } from '../../src/app/i18n';
import { infoSections } from '../../src/app/infotab';
import { readPages } from '../../src/app/pages';
import { Panel, loadPanelTabs, type PanelHost } from '../../src/app/panel';
import { catalogs, registerCatalog, sourceMessage, translate } from '../../site/i18n.mjs';
import { dimPoint, edge, entities, face, f64, instance, materialXml, modelDat, sectionPlanes, skpFile, texts, tlv, utf8, val, vertex } from '../build';
import { fastClosest } from './fast-closest';

// 278차(시간만 — 단언 그대로): 이 파일 동안만 jsdom closest를 matches 오르기로 — 번역층(src/app/i18n.ts update)이 글 마디·요소마다 부르는 closest의 선택자 다시 풀기가
// 이 파일 CPU 시간의 59%였다(278차 표본 — 거의 모두 네 언어 패널 둘러보기의 번역층). 도우미 tests/app/fast-closest.ts
// 366차(시간만 — 단언 그대로): 279차 memo도 켠다(같은 DOM 판 동안 matches·closest 답 기억 — uilang214·238 꼴, README 남은 일 「uilang232·filenames에도 memo」)
fastClosest({ memo: true });

const XSS_IMG = '<img src=x onerror="window.__xss=1">';
const XSS_B = '<b data-xss="1">굵게</b>';
/** 사전 열쇠(무늬·이·나무)·다른 언어 번역 글(Texture·Glass·Front·Glas·テクスチャ)·나눔 글을 품은 이름·HTML 같은 이름 */
const NAMES = ['무늬', '이', '나무', 'Texture', 'Glass', 'Front', 'Glas', 'テクスチャ', '무늬 · 이', '이 — 면', '이 · 면', XSS_IMG, XSS_B];

let n = 100;
const id = (): number => ++n;
/** 한 변 s인치 상자 요소 묶음 */
function box(s: number, o: { material?: number; defId?: number; components?: Uint8Array[]; groups?: Uint8Array[]; extra?: Uint8Array[]; attrs?: [string, [string, Uint8Array][]][] } = {}): Uint8Array {
  const P: [number, number, number][] = [[0, 0, 0], [s, 0, 0], [s, s, 0], [0, s, 0], [0, 0, s], [s, 0, s], [s, s, s], [0, s, s]];
  const vid = P.map(() => id());
  const em = new Map<string, { id: number; a: number }>();
  const edges: Uint8Array[] = [];
  const e = (a: number, b: number): [number, boolean] => {
    const k = a < b ? `${a}-${b}` : `${b}-${a}`;
    let r = em.get(k);
    if (!r) {
      em.set(k, (r = { id: id(), a }));
      edges.push(edge(r.id, vid[a]!, vid[b]!));
    }
    return [r.id, r.a !== a];
  };
  const quads: [number[], [number, number, number, number]][] = [
    [[0, 3, 2, 1], [0, 0, -1, 0]],
    [[4, 5, 6, 7], [0, 0, 1, -s]],
    [[0, 1, 5, 4], [0, -1, 0, 0]],
    [[1, 2, 6, 5], [1, 0, 0, -s]],
    [[2, 3, 7, 6], [0, 1, 0, -s]],
    [[3, 0, 4, 7], [-1, 0, 0, 0]],
  ];
  const faces = quads.map(([q, pl]) => face(id(), pl, [q.map((a, i) => e(a, q[(i + 1) % 4]!))], o.material !== undefined ? { material: o.material } : {}));
  return entities(o.defId ?? (o.attrs ? id() : undefined), {
    vertices: P.map((p, i) => vertex(vid[i]!, ...p)),
    edges,
    faces,
    ...(o.components ? { components: o.components } : {}),
    ...(o.groups ? { groups: o.groups } : {}),
    ...(o.extra ? { extra: o.extra } : {}),
    ...(o.attrs ? { attrs: o.attrs } : {}),
  });
}
const at = (x: number): number[] => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, 0, 0, 1];

function collideFile(): Uint8Array {
  n = 100;
  const mats: [number, string][] = [[1, '무늬'], [2, '이 — 면'], [3, XSS_B], [4, 'Glass']];
  const defTree = 9001;
  const defGroup = 9002;
  const attrs: [string, [string, Uint8Array][]][] = [
    ['재질', [['이', val.str('무늬')], ['면', val.str('이 · 면')], [XSS_IMG, val.str(XSS_IMG)]]],
    [XSS_B, [['Texture', val.str('Front')]]],
  ];
  const sec = id();
  const root = box(30, {
    material: 2,
    groups: [instance(id(), defGroup, at(100), { name: '무늬 · 이', layer: 5, material: 1, attrs })],
    components: [
      instance(id(), defTree, at(200), { name: '이', layer: 2, material: 4 }),
      instance(id(), defTree, at(300), { name: 'Front', layer: 3 }),
      instance(id(), defTree, at(400), { name: XSS_IMG, layer: 4, material: 3 }),
    ],
    extra: [
      texts([{ id: id(), text: '무늬', point: dimPoint(1, [10, 10, 40]) }]),
      sectionPlanes([{ id: sec, plane: [-1, 0, 0, 100], name: 'Texture', layer: 2 }]),
    ],
    attrs: [['이', [['무늬', val.str('Glas')]]]],
  });
  const cam = { eye: [-200, -300, 200] as [number, number, number], target: [150, 0, 0] as [number, number, number], up: [0, 0, 1] as [number, number, number] };
  const shadow = tlv(0x0204, tlv(0x6590, tlv(0x6593, utf8('무늬')), tlv(0x6594, utf8('Texture')), tlv(0x6595, f64(127)), tlv(0x6596, f64(37.5))));
  return skpFile(
    modelDat({
      materials: mats,
      tags: [{ id: 1, name: 'Layer0' }, { id: 2, name: '이' }, { id: 3, name: 'Texture' }, { id: 4, name: XSS_IMG }, { id: 5, name: '무늬 · 이' }],
      tagFolders: [{ id: id(), name: 'テクスチャ', tags: [2, 3] }],
      defaultLayer: 1,
      definitions: [
        { name: '나무', entities: box(10, { material: 1, defId: defTree }), description: '무늬' },
        { name: 'Group#1', entities: box(12, { defId: defGroup }), kind: 1 },
      ],
      root,
      lengthUnit: 2,
      properties: [['ModelProperties', [['Name', val.str('무늬')], ['Description', val.str('이 — 면')]]]],
      camera: cam,
      pages: {
        list: [
          { id: id(), name: '무늬', description: 'Texture', flags: 0x01, camera: cam },
          { id: id(), name: 'Front', flags: 0x41, camera: cam, sections: [sec] },
          { id: id(), name: XSS_IMG, description: '이 · 면', flags: 0x01, camera: cam },
        ],
      },
      sections: [shadow],
    }),
    { materials: mats.map(([, nm]): [string, string] => [nm, materialXml(nm, [120, 120, 120])]) },
  );
}

/** 이름이었던 글 마디·속성이 그 이름을 잃은 바뀜(조각 — " · "·" — "·" › "·": ·괄호·따옴표로 나눈 것 — 가운데 하나가 이름이고 새 글에 그 조각이 없으면) */
function watch(root: Node): { hits: string[]; stop: () => void } {
  const names = new Set(NAMES);
  const toks = (s: string | null): string[] => (s ?? '').split(/\n| · | \| | — | › |: |[()"]/).map((x) => x.trim()).filter(Boolean);
  const hits: string[] = [];
  const check = (old: string | null, now: string | null, where: string): void => {
    if (old === null || old === now) return;
    const t = new Set(toks(now));
    for (const k of new Set([...toks(old), old.trim()])) if (names.has(k) && !t.has(k) && !(k.length > 2 && (now ?? '').includes(k))) hits.push(`${where}: ${old} → ${now}`);
  };
  const mo = new MutationObserver((recs) => {
    for (const r of recs) {
      if (r.type === 'characterData') check(r.oldValue, r.target.nodeValue, (r.target.parentElement?.className as string) || 'text');
      else if (r.type === 'attributes') check(r.oldValue, (r.target as Element).getAttribute(r.attributeName!), `${(r.target as Element).tagName}@${r.attributeName}`);
    }
  });
  mo.observe(root, { subtree: true, characterData: true, characterDataOldValue: true, attributes: true, attributeOldValue: true, attributeFilter: ['title', 'aria-label', 'alt'] });
  return { hits, stop: () => mo.disconnect() };
}

/**
 * 번역층·다시 그리기를 기다린다(CI 14차 마무리, 225차 — 공용 규칙 13번·223차 i18n-collide174 tick 꼴: setTimeout(0) k번 → 조건과 마감 시간):
 * DOM이 매크로 작업 k 차례 잇달아 조용할 때까지(MutationObserver — 앞 k번보다 짧지 않다), 마감 5초
 */
const tick = async (k = 4): Promise<void> => {
  let changed = false;
  const watch = new MutationObserver(() => {
    changed = true;
  });
  watch.observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  try {
    for (let quiet = 0, end = Date.now() + 5_000; quiet < k && Date.now() < end; ) {
      changed = false;
      await new Promise((r) => setTimeout(r, 0));
      quiet = changed ? 0 : quiet + 1;
    }
  } finally {
    watch.disconnect();
  }
};
/** 처음 그릴 때 받는 조각(정보 탭·속성 사전 칸)을 시간으로 기다린다 */
const until = async (ok: () => boolean, ms = 5000): Promise<void> => {
  const t0 = Date.now();
  while (!ok() && Date.now() - t0 < ms) await new Promise((r) => setTimeout(r, 10));
  if (!ok()) throw new Error(`${ms} ms 안에 기다린 일이 일어나지 않음: ${String(ok)}`);
  await tick();
};

function host(d: SkpDoc, panel: () => Panel): PanelHost {
  const noop = (): void => {};
  return {
    setTagVisible: noop, setAllTagsVisible: noop, setOutlineVisible: noop, setNodeVisible: noop,
    setExpanded: (node, on) => {
      if (on) d.expanded.add(node);
      else d.expanded.delete(node);
      panel().rerender();
    },
    collapseAll: noop, setPickMode: noop, setShowSoft: noop, setShowHidden: noop, setFolderVisible: noop, setAnnotationVisible: noop,
    setFileSection: (i) => {
      d.fileSections = i === null ? [] : [i];
      panel().rerender();
    },
    applyPage: noop, hideSelection: noop, isolateSelection: noop, unhideAll: noop,
    isolated: false, measureHint: null, measureLogList: [],
    copyMeasure: noop, clearMeasureLog: noop,
    select: (sel: Selection | null) => {
      d.selection = sel;
      panel().refreshSelection();
    },
    selectPickedPart: noop, zoomToSelection: noop, closePanel: noop, measuring: false,
  };
}

let dispose: (() => void) | undefined;
// 226차: 패널 구성·선택·정보 탭 몸통은 탭 몸통 조각(infotab.ts)이라 패널을 그리기 전에 받아 둔다(앱은 문서를 보인 패널이 미리 받음 — 받은 뒤 그리기는 옮기기 전과 같다, ci-guard 5)
beforeAll(async () => {
  await loadPanelTabs();
});
afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('파일 글을 앱 글과 섞기(filetext·mixText)', () => {
  it('mix·joinMixed·plainText: 파일 글 자리와 원문', () => {
    const m = mix`태그 ${fileText('무늬 · 이')} · 면 ${12}`;
    expect(m).toEqual(['태그 ', { file: '무늬 · 이' }, ' · 면 12']);
    expect(plainText(joinMixed([m, ['면 3']]))).toBe('태그 무늬 · 이 · 면 12 · 면 3');
    expect(mix`${fileText('a')}${fileText('b')}`).toEqual([{ file: 'a' }, { file: 'b' }]);
    expect(isAppName('기본 재질')).toBe(true);
    expect(isAppName('재질 12')).toBe(true);
    expect(isAppName('(이름 없음)')).toBe(true);
    expect(isAppName('무늬')).toBe(false);
    expect(nameText('모형에 바로 놓인 형상')).toEqual({ file: '모형에 바로 놓인 형상', ui: true });
  });

  it('지금 언어로 옮기되 파일 글은 그대로(이름이 사전 열쇠와 같거나 나눔 글을 품어도), 앱 자리 글은 옮긴다', async () => {
    history.replaceState(null, '', '/opencad-skp/en/');
    dispose = await installLocalization(document.body);
    // 예전 꼴(한 글로 이은 것)은 이름까지 바뀌었다
    expect(translate('태그 무늬 · 나무 · 면 18', 'en')).toBe('Tag 무늬 · Tree · Face 18');
    expect(mixText(mix`태그 ${fileText('무늬 · 나무')} · 면 18`)).toBe('Tag 무늬 · 나무 · Face 18');
    expect(mixText(mix`태그 ${fileText('무늬 · 이')} · 면 18`)).toBe('Tag 무늬 · 이 · Face 18');
    expect(mixText(mix`${fileText('무늬 · 이')}: 면 ${6} · 모서리 ${12}`)).toBe('무늬 · 이: Face 6 · Edge 12');
    expect(mixText(mix`${fileText('무늬 · 이')} 보이기`)).toBe('Show 무늬 · 이');
    expect(mixText(mix`${fileText('무늬')}`)).toBe('무늬');
    expect(mixText(mix`${nameText('(이름 없음)')} 보이기`)).toBe(`Show ${translate('(이름 없음)', 'en')}`);
    expect(uiName('(이름 없음)')).toBe(translate('(이름 없음)', 'en'));
    expect(uiName('무늬')).toBe('무늬');
    // 화면 마디: 파일 글은 translate="no" 묶음, 앱 글은 옮긴 글
    const box = document.createElement('div');
    box.append(...mixNodes(mix`그룹 ${fileText('을')} (${fileText('무늬')}) · 태그 ${fileText('이 — 면')} · 면 3`));
    expect(box.textContent).toBe('Group 을 (무늬) · Tag 이 — 면 · Face 3');
    expect([...box.querySelectorAll('[translate="no"]')].map((e) => e.textContent)).toEqual(['을', '무늬', '이 — 면']);
    // 사용 영역 글자를 품은 이름도 그대로
    expect(mixText(mix`태그 ${fileText('x')}`)).toBe('Tag x');
  });

  it('해석기 경고·알림의 꾸러미 항목 이름(재질·스타일 폴더)과 파일 이름은 그대로, 앱 글은 옮긴다(53차)', async () => {
    const BAD = '무늬 · 면 · 이';
    expect(warningParts(`재질 파일을 읽지 못했습니다: materials/${BAD}/material.xml`)).toEqual(['재질 파일을 읽지 못했습니다: ', { file: `materials/${BAD}/material.xml` }]);
    expect(warningParts(`SketchUp 파일을 읽지 못했습니다: ZIP 항목이 잘렸습니다: materials/${BAD}/a.png`)).toEqual([
      'SketchUp 파일을 읽지 못했습니다: ZIP 항목이 잘렸습니다: ',
      { file: `materials/${BAD}/a.png` },
    ]);
    // 59차: 앞 글에 이어 붙은 해석기 까닭 글은 앱 글 조각(ui)으로 — 끝의 항목 이름에 한글이 없으면 까닭 글째(아래 59차 시험)
    expect(warningParts('model.dat를 끝까지 풀지 못해 앞부분만 읽었습니다(ZIP 항목이 잘렸습니다: model.dat)')).toEqual([
      'model.dat를 끝까지 풀지 못해 앞부분만 읽었습니다(',
      { file: 'ZIP 항목이 잘렸습니다: model.dat', ui: true },
      ')',
    ]);
    expect(warningParts('지원하지 않는 ZIP 압축 방식 9: styles/면.style')).toEqual(['지원하지 않는 ZIP 압축 방식 9: ', { file: 'styles/면.style' }]);
    expect(warningParts('삼각형으로 나누지 못한 면 3개를 건너뛰었습니다(면적이 0인 면 등)')).toEqual(['삼각형으로 나누지 못한 면 3개를 건너뛰었습니다(면적이 0인 면 등)']);
    // 예전 꼴(한 글)은 나눔 글로 조각낸 이름의 "면"까지 옮겼다
    const w = `재질 파일을 읽지 못했습니다: materials/${BAD}/material.xml`;
    expect(translate(w, 'en')).not.toContain(BAD);
    for (const code of ['en', 'de', 'ja', 'zh-CN']) {
      const tr = (s: string): string => translate(s, code);
      const got = fillSlots(...slotText(warningParts(w), tr));
      expect(got).toContain(`materials/${BAD}/material.xml`);
      expect(got.replace(BAD, '')).not.toMatch(/[가-힣]/);
      const title = fillSlots(...slotText(mix`"${fileText(`${BAD}.skp`)}" 파일을 열지 못했습니다`, tr));
      expect(title).toContain(`${BAD}.skp`);
      expect(title.replace(BAD, '')).not.toMatch(/[가-힣]/);
    }
    history.replaceState(null, '', '/opencad-skp/de/');
    dispose = await installLocalization(document.body);
    expect(mixText(warningParts(w))).toBe(fillSlots(...slotText(warningParts(w), (s) => translate(s, 'de'))));
  });

  it('65차: 이름을 끼워 만든 해석기 경고와 수 꼬리가 붙은 경고도 네 언어에서 한글 없이 옮긴다', () => {
    const HANGUL = /[가-힣]/;
    const tr = (code: string) => (s: string, ui?: boolean): string => translate(s, code, ui);
    const show = (w: string, code: string): string => fillSlots(...slotText(warningParts(w), tr(code)));
    const codes = ['en', 'de', 'ja', 'zh-CN'];
    const josa = (w: string): boolean => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c < 11172 && c % 28 !== 0; };
    // 해석기 소스의 이름 표에서 바로 뽑는다 — 이름을 늘리면 사전에 넣을 때까지 이 시험이 실패한다
    const model = readFileSync(resolve(process.cwd(), 'src/model.ts'), 'utf8');
    const root = readFileSync(resolve(process.cwd(), 'src/vffroot.ts'), 'utf8');
    const sections = [...model.matchAll(/this\.section\([^,]+,\s*TAG\.\w+,\s*'([^']+)'/g)].map((m) => m[1]!);
    const pages = [...root.matchAll(/\bids\(TAG\.\w+,\s*'([^']+)'\)/g)].map((m) => m[1]!);
    expect(sections.length).toBeGreaterThanOrEqual(12);
    // 숨긴 개체·태그·태그 폴더(68차)·단면
    expect(pages.length).toBe(4);
    const warnings = [
      ...sections.map((w) => `${w}${josa(w) ? '을' : '를'} 읽지 못했습니다`),
      ...pages.flatMap((w) => [`깨진 장면 ${w} 목록의 뒷부분을 건너뛰었습니다`, `장면 ${w} 목록의 너무 큰 번호를 건너뛰었습니다`]),
      '"항상 카메라 보기" 컴포넌트가 너무 많아(500개 한도) 12개는 저장된 방향 그대로 둡니다',
      '깨진 면을 건너뛰었습니다',
      '모서리 목록이 깨져 뒷부분을 읽지 못했습니다',
    ];
    for (const w of warnings)
      for (const tail of ['', ' (3개)', ' (1,234개)']) for (const code of codes) expect(show(`${w}${tail}`, code), `${code}: ${w}${tail}`).not.toMatch(HANGUL);
    // 사전 틀 "{0} ({1}개)"는 앞 글을 그대로 끼우므로 예전(경고 한 글을 통째로 옮김)은 앞 글이 한국어로 남았다
    expect(translate('깨진 면을 건너뛰었습니다 (3개)', 'en')).toMatch(HANGUL);
    expect(warningParts('깨진 면을 건너뛰었습니다 (3개)')).toEqual([{ file: '깨진 면을 건너뛰었습니다', ui: true }, ' (3개)']);
    expect(show('깨진 면을 건너뛰었습니다 (3개)', 'en')).toBe('Skipped a broken face (3 pieces)');
    expect(show('글꼴 목록을 읽지 못했습니다', 'en')).toBe('Could not read the font list');
    // 한국어 화면은 원문 그대로
    expect(show('깨진 면을 건너뛰었습니다 (3개)', 'ko')).toBe('깨진 면을 건너뛰었습니다 (3개)');
    // 이름이 붙은 글·까닭 글은 수 꼬리처럼 다루지 않는다(이름·까닭은 예전 길)
    expect(warningParts('재질 파일을 읽지 못했습니다: materials/a (2개)')).toEqual(['재질 파일을 읽지 못했습니다: ', { file: 'materials/a (2개)' }]);
    expect(warningParts('SketchUp 파일을 읽지 못했습니다: 파일을 끝까지 읽지 못했습니다 (2개)')).toEqual([
      'SketchUp 파일을 읽지 못했습니다: ',
      { file: '파일을 끝까지 읽지 못했습니다 (2개)', ui: true },
    ]);
  });

  it('59차: 앞 글 틀의 {0}에 이어 붙은 해석기 까닭 글도 화면 언어로 옮긴다(앱 글 조각 — 까닭 글 안의 틀까지), 항목 이름은 그대로', async () => {
    const HANGUL = /[가-힣]/;
    const tr = (code: string) => (s: string, ui?: boolean): string => translate(s, code, ui);
    const show = (w: string, code: string): string => fillSlots(...slotText(warningParts(w), tr(code)));
    // 머리마다(끝·괄호 안) 해석기가 던지는 까닭 글(사전 틀 글 — 두 겹: "{0}({1}바이트 자리)" 안의 까닭, 항목 이름이 붙은 까닭)
    const reasons = [
      'ZIP 중앙 목록이 깨졌습니다',
      'TLV 머리가 잘렸습니다(@120)',
      '파일이 끝나기 전에 잘렸습니다(1,234바이트 자리)',
      'DEFLATE: 알 수 없는 블록 종류 3',
      'ZIP 항목이 잘렸습니다: model.dat',
      '파일을 끝까지 읽지 못했습니다',
      '형상 앞에서 읽기를 멈췄습니다: 파일이 끝나기 전에 잘렸습니다(88바이트 자리)',
    ];
    const heads: [string, string][] = [
      ['SketchUp 파일을 읽지 못했습니다: ', ''],
      ['SketchUp 꾸러미(ZIP)가 깨졌습니다: ', ''],
      ['장면을 만들지 못했습니다: ', ''],
      ['형상을 읽다 멈췄습니다 — 그 앞까지만 그립니다: ', ''],
      ['형상 뒤의 장면·스타일을 읽지 못했습니다(형상은 다 읽었습니다): ', ''],
      ['model.dat를 끝까지 풀지 못해 앞부분만 읽었습니다(', ')'],
      ['장면 목록을 풀지 못했습니다(', ')'],
    ];
    let before = 0;
    for (const [head, close] of heads)
      for (const r of reasons) {
        const w = `${head}${r}${close}`;
        expect(warningParts(w), w).toEqual(close ? [head, { file: r, ui: true }, close] : [head, { file: r, ui: true }]);
        for (const code of ['en', 'de', 'ja', 'zh-CN']) {
          expect(show(w, code), `${code}: ${w}`).not.toMatch(HANGUL);
          if (HANGUL.test(translate(w, code))) before++;
        }
      }
    // 예전(경고 한 글을 통째로 옮김)은 까닭 글이 한국어로 남았다
    expect(before).toBe(heads.length * reasons.length * 4);
    expect(show('SketchUp 파일을 읽지 못했습니다: ZIP 항목이 잘렸습니다: model.dat', 'en')).toBe('Failed to read SketchUp file: ZIP entry was truncated: model.dat');
    expect(show('형상을 읽다 멈췄습니다 — 그 앞까지만 그립니다: 파일이 끝나기 전에 잘렸습니다(1,234바이트 자리)', 'en')).toBe(
      'Stopped while reading geometry — only what came before is drawn: The file was truncated before reaching its end. (at byte 1,234)',
    );
    // 까닭 끝의 항목 이름에 한글이 있으면 이름을 파일 글로(예전처럼 — 까닭 머리는 한국어로 남지만 이름 조각이 바뀌지 않는다)
    const BAD = '무늬 · 면 · 이';
    const named = `SketchUp 파일을 읽지 못했습니다: ZIP 항목이 잘렸습니다: materials/${BAD}/a.png`;
    expect(warningParts(named)).toEqual(['SketchUp 파일을 읽지 못했습니다: ZIP 항목이 잘렸습니다: ', { file: `materials/${BAD}/a.png` }]);
    for (const code of ['en', 'de', 'ja', 'zh-CN']) expect(show(named, code)).toContain(`materials/${BAD}/a.png`);
    // 이름 칸의 앱 자리 글(ui — 52차)은 틀에 한글이 든 값이 없어 예전과 같게 옮긴다
    for (const code of ['en', 'de', 'ja', 'zh-CN'])
      for (const n of ['기본 재질', '모형에 바로 놓인 형상', '(이름 없음)', '(이름 없는 폴더)', '재질 12']) {
        expect(isAppName(n)).toBe(true);
        expect(translate(n, code, true), `${code}: ${n}`).toBe(translate(n, code));
      }
    // 화면 번역층 길(i18n.ts mixText)도 같은 글
    history.replaceState(null, '', '/opencad-skp/ja/');
    dispose = await installLocalization(document.body);
    const w = 'model.dat를 끝까지 풀지 못해 앞부분만 읽었습니다(DEFLATE: 알 수 없는 블록 종류 3)';
    expect(mixText(warningParts(w))).toBe(show(w, 'ja'));
    expect(mixText(warningParts(w))).not.toMatch(HANGUL);
  });

  it('60차: 알림의 실행 중 오류 글은 사전 글일 때만 화면 언어로 옮기고(틀 자리의 까닭 글까지), 한글이 남는 글은 반쯤 옮기지 않고 원문 그대로', async () => {
    const HANGUL = /[가-힣]/;
    const CODES = ['en', 'de', 'ja', 'zh-CN'];
    // 화면 언어마다 번역층을 깔고(그 글을 그릴 때의 언어로 고른다 — 62차부터 ui는 읽을 때마다 고르므로 그 언어에서 읽은 값을 적어 둔다) 알림 글 칸과 같은 길(mixText)로 본다
    const parts: Record<string, Map<unknown, ReturnType<typeof errorParts>>> = {};
    const shown: Record<string, Map<unknown, string>> = {};
    const errs: unknown[] = [];
    const snap = (m: ReturnType<typeof errorParts>): ReturnType<typeof errorParts> => m.map((p) => (typeof p === 'string' ? p : { file: p.file, ui: p.ui }));
    const use = async (code: string): Promise<void> => {
      dispose?.();
      history.replaceState(null, '', code === 'ko' ? '/opencad-skp/' : `/opencad-skp/${code}/`);
      dispose = await installLocalization(document.body);
      parts[code] = new Map(errs.map((e) => [e, snap(errorParts(e))]));
      shown[code] = new Map(errs.map((e) => [e, mixText(errorParts(e))]));
    };
    const show = (e: unknown, code: string): string => shown[code]!.get(e)!;
    const errorPartsIn = (e: unknown, code: string): ReturnType<typeof errorParts> => parts[code]!.get(e)!;
    // 사전 글: 코어·해석기가 던지는 글(열쇠), 틀 글(자리 값이 수), 틀 자리에 사전 까닭 글이 든 글 — 네 언어 모두 한글 없이
    const dict = [
      new Error('이 브라우저는 WebGL2를 지원하지 않아 3D 보기를 열 수 없습니다'),
      new Error('ZIP64 꾸러미는 아직 읽지 못합니다'),
      new Error('TLV 머리가 잘렸습니다(@120)'),
      'SketchUp 파일을 읽지 못했습니다: ZIP 항목이 잘렸습니다: model.dat',
      // 119차: 그림 저장 실패 알림의 자세한 글이 되는 코어 글(0.114.0 — 문맥을 잃은 동안 toBlob 거절, 캔버스가 그림을 주지 않음)
      new Error('3D 보기 문맥이 없어 그림을 만들 수 없습니다'),
      new Error('그림을 만들지 못했습니다'),
    ];
    // 위 코어 글은 받은 코어가 던지는 글 그대로다(코어가 글을 바꾸면 여기서 걸려 사전 열쇠를 함께 고친다)
    const coreSource = readFileSync(resolve(__dirname, '../../node_modules/opencad-viewer3d/src/viewer.ts'), 'utf8');
    for (const e of [dict[0], dict[4], dict[5]] as Error[]) expect(coreSource, e.message).toContain(`'${e.message}'`);
    const fetchFail = new TypeError('Failed to fetch');
    // 사전에 없는 한국어 글: 예전(통째로 번역층)은 나눔 글 조각·틀 머리만 옮겨 한국어와 섞였다 → 원문 그대로(파일 글)
    const BAD = '무늬 · 면 · 이';
    const partial = [new Error('알 수 없는 오류 · 면'), new Error(`ZIP 항목이 잘렸습니다: materials/${BAD}/a.png`), new Error('SketchUp 파일을 읽지 못했습니다: 사전에 없는 까닭')];
    errs.push(...dict, fetchFail, ...partial);
    for (const code of ['ko', ...CODES]) await use(code);
    for (const e of dict) {
      expect(errorPartsIn(e, 'en'), String(e)).toEqual([{ file: e instanceof Error ? e.message : e, ui: true }]);
      for (const code of CODES) expect(show(e, code), `${code}: ${e}`).not.toMatch(HANGUL);
    }
    expect(show(dict[3], 'en')).toBe('Failed to read SketchUp file: ZIP entry was truncated: model.dat');
    // 브라우저 글(영어)·한국어 화면: 앱 글 조각이지만 번역기도 그대로 둔다
    expect(errorPartsIn(fetchFail, 'de')).toEqual([{ file: 'Failed to fetch', ui: true }]);
    expect(show(fetchFail, 'de')).toBe('Failed to fetch');
    for (const e of [...dict, ...partial]) expect(errorPartsIn(e, 'ko')).toEqual([{ file: e instanceof Error ? e.message : e, ui: true }]);
    expect(show(dict[1], 'ko')).toBe('ZIP64 꾸러미는 아직 읽지 못합니다');
    let mixedBefore = 0;
    for (const e of partial)
      for (const code of CODES) {
        const before = translate(e.message, code);
        if (before !== e.message && HANGUL.test(before)) mixedBefore++;
        expect(errorPartsIn(e, code), `${code}: ${e.message}`).toEqual([{ file: e.message, ui: false }]);
        expect(show(e, code), `${code}: ${e.message}`).toBe(e.message);
      }
    expect(mixedBefore).toBe(partial.length * CODES.length);
    // 화면 마디: 담는 알림 글 칸은 번역층 밖(data-i18n-skip), 원문 글은 translate="no" 묶음
    const nodes = mixNodes(errorPartsIn(partial[0]!, 'en'));
    expect(nodes.length).toBe(1);
    expect((nodes[0] as HTMLElement).getAttribute('translate')).toBe('no');
    expect((nodes[0] as HTMLElement).textContent).toBe('알 수 없는 오류 · 면');
    const app = readFileSync(resolve(__dirname, '../../src/app/app.ts'), 'utf8');
    expect(app).not.toMatch(/errorText\(/);
    // 유입 ④-2 +1: 공유용 HTML 저장 실패(빈 파일·한도 넘음은 사전 까닭 글, 그 밖은 errorParts). 558차 +1: CSV 저장 실패
    expect(app.match(/this\.showNotice\('error', [^\n]*errorParts\((e|error)\)\)/g)?.length).toBe(8);
    expect(app).toMatch(/h\('div', \{ class: 'notice-text', 'data-i18n-skip': '' \}/);
  });

  it('62차: 한국어 화면에서 띄운 오류 알림을 연 채 언어를 바꾸면 새 언어로 다시 고른다(사전 글은 옮기고, 사전에 없는 글은 조각마다 옮기지 않고 원문)', async () => {
    const HANGUL = /[가-힣]/;
    const go = async (code: string): Promise<void> => {
      dispose?.();
      history.replaceState(null, '', code === 'ko' ? '/opencad-skp/' : `/opencad-skp/${code}/`);
      dispose = await installLocalization(document.body);
    };
    const dict = new Error('ZIP64 꾸러미는 아직 읽지 못합니다');
    const partial = [new Error('알 수 없는 오류 · 면'), new Error('SketchUp 파일을 읽지 못했습니다: 사전에 없는 까닭')];
    const fetchFail = new TypeError('Failed to fetch');
    const errs = [dict, ...partial, fetchFail];
    const plain = errs.map((e) => e.message);
    await go('ko');
    // 알림을 띄울 때(한국어 화면) 만든 글 — 알림 띠는 이 섞은 글을 들고 있다가 언어를 바꾸면 다시 그린다(app.ts noticeText)
    const opened = errs.map((e) => errorParts(e));
    expect(opened.map((m) => mixText(m))).toEqual(plain);
    let mixedBefore = 0;
    for (const code of ['en', 'de', 'ja', 'zh-CN']) {
      await go(code);
      const now = opened.map((m) => mixText(m));
      // 사전 글은 그 언어로(새로 만든 글과 같다), 브라우저 글은 그대로
      expect(now[0], code).toBe(mixText(errorParts(dict)));
      expect(now[0], code).not.toMatch(HANGUL);
      expect(now[3], code).toBe('Failed to fetch');
      partial.forEach((e, k) => {
        // 60·61차(띄울 때 고른 앱 글 조각)는 번역기가 나눔 글 조각·틀 머리만 옮겨 한국어와 섞였다
        const frozen = mixText([{ file: e.message, ui: true }]);
        if (frozen !== e.message && HANGUL.test(frozen)) mixedBefore++;
        expect(now[k + 1], `${code}: ${e.message}`).toBe(e.message);
      });
    }
    expect(mixedBefore).toBe(partial.length * 4);
    // 한국어로 되돌리면 다시 원문
    await go('ko');
    expect(opened.map((m) => mixText(m))).toEqual(plain);
    // 화면 마디도 그릴 때의 언어로(원문은 translate="no" 묶음)
    await go('en');
    const nodes = mixNodes(opened[1]!);
    expect(nodes.length).toBe(1);
    expect((nodes[0] as HTMLElement).getAttribute('translate')).toBe('no');
    expect((nodes[0] as HTMLElement).textContent).toBe(partial[0]!.message);
  });

  it('59차 해석기 글 열쇠(사전에 없던 까닭 글 4·조사가 붙은 이름을 틀이 잡던 경고 문장 19)는 네 언어에 있고, 사전 파일에 겹친 열쇠가 없고, 더해도 화면 번역층이 옮기는 다른 글은 바뀌지 않는다', () => {
    const lists = ['요소 묶음', '정점 목록', '모서리 목록', '면 목록', '인스턴스 목록', '문자 목록', '치수 목록', '보조선 목록', '보조점 목록', '단면 목록'];
    const items = ['정점을', '모서리를', '면을', '인스턴스를', '문자를', '치수를', '보조선을', '보조점을', '단면을'];
    const added = [
      '파일을 끝까지 읽지 못했습니다',
      '모서리 번호가 표 밖입니다',
      '표를 비운 정의를 다시 삼각화하려 했습니다',
      'ZIP 중앙 목록이 주어진 바이트 밖에 있습니다',
      ...lists.map((l) => `${l}이 깨져 뒷부분을 읽지 못했습니다`),
      ...items.map((i) => `깨진 ${i} 건너뛰었습니다`),
    ];
    expect(added.length).toBe(23);
    const CODES = ['en', 'de', 'ja', 'zh-CN'];
    // 사전 파일의 열쇠 줄 수 = 읽은 열쇠 수(같은 열쇠를 두 번 적으면 뒤의 것이 앞 번역을 몰래 덮는다)
    for (const code of CODES) {
      const raw = readFileSync(resolve(__dirname, `../../site/locales/${code}.json`), 'utf8');
      expect(raw.split('\n').filter((l) => /^\s*"/.test(l)).length, code).toBe(Object.keys(JSON.parse(raw)).length);
    }
    for (const code of CODES)
      for (const k of added) {
        expect(catalogs[code]![k], `${code}: ${k}`).toBeTruthy();
        expect(translate(k, code), `${code}: ${k}`).not.toMatch(/[가-힣]/);
      }
    const samples = ['A', '3', '벽', '그룹 1', 'Wood · Layer0', '면을', '요소 묶음이'];
    const keys = Object.keys(catalogs.en!).filter((k) => !added.includes(k));
    const corpus = new Set<string>(['깨진 무늬 투영을 건너뛰었습니다(기본 투영으로 칠합니다)', '장면 목록이 깨져 뒷부분을 읽지 못했습니다', '곡선 목록이 깨져 뒷부분을 읽지 못했습니다', '면 · 넓이 12.5 m²']);
    for (const k of keys) {
      corpus.add(k);
      if (/\{\d+\}/.test(k)) for (const s of samples) corpus.add(k.replace(/\{\d+\}/g, s));
    }
    // 틀을 채운 글이 새 열쇠 글 그대로면(예: "깨진 {0} 건너뛰었습니다" + "면을") 그것은 바뀌어야 하는 글이다
    for (const k of added) corpus.delete(k);
    const full = Object.fromEntries(CODES.map((c) => [c, { ...catalogs[c] }]));
    const run = (): Map<string, string> => {
      const out = new Map<string, string>();
      for (const c of CODES) {
        for (const t of corpus) out.set(`${c}\t${t}`, translate(t, c));
        for (const k of keys) out.set(`src\t${c}\t${k}`, sourceMessage(full[c]![k]!));
      }
      return out;
    };
    const after = run();
    try {
      for (const c of CODES) registerCatalog(c, Object.fromEntries(Object.entries(full[c]!).filter(([k]) => !added.includes(k))));
      const before = run();
      expect(before.size).toBe(after.size);
      expect([...before].filter(([k, v]) => after.get(k) !== v)).toEqual([]);
    } finally {
      for (const c of CODES) registerCatalog(c, full[c]!);
    }
  });

  it('번역층: data-i18n-keep 속성과 translate="no" 이름은 두고, 다른 언어 사전의 번역 글과 같은 이름도 되찾아 바꾸지 않는다', async () => {
    history.replaceState(null, '', '/opencad-skp/ja/');
    dispose = await installLocalization(document.body);
    const kept = document.createElement('button');
    kept.setAttribute('title', '무늬');
    kept.setAttribute('data-i18n-keep', 'title');
    kept.setAttribute('aria-label', '무늬');
    const name = document.createElement('span');
    name.setAttribute('translate', 'no');
    name.textContent = 'Texture';
    const plain = document.createElement('span');
    plain.textContent = 'Texture';
    document.body.append(kept, name, plain);
    await tick();
    expect(kept.title).toBe('무늬');
    expect(kept.getAttribute('aria-label')).toBe(translate('무늬', 'ja'));
    expect(name.textContent).toBe('Texture');
    // 감싸지 않은 영어 이름은 영어 사전의 글로 보고 열쇠("무늬")로 되찾아 일본어로 바꾼다 — 파일 글을 감싸야 하는 까닭
    expect(plain.textContent).toBe(translate('무늬', 'ja'));
  });
});

describe('패널의 파일 글(52차)', () => {
  const scene = skpToScene(collideFile(), { outline: true });

  it('합성 모형의 이름이 태그·재질·구성·정의·단면·장면·속성 사전·모형 정보에 그대로 든다', () => {
    const m = scene.meta as Record<string, any>;
    expect(m.tagStats.map((t: { name: string }) => t.name)).toEqual(expect.arrayContaining(['이', 'Texture', XSS_IMG, '무늬 · 이']));
    expect(m.materialStats.map((t: { name: string }) => t.name)).toEqual(expect.arrayContaining(['무늬', '이 — 면', XSS_B, 'Glass']));
    expect(m.pages.map((p: { name: string }) => p.name)).toEqual(['무늬', 'Front', XSS_IMG]);
    expect(m.modelName).toBe('무늬');
    expect(m.location.city).toBe('무늬');
    expect(JSON.stringify(m.attributes)).toContain('이 · 면');
  });

  it.each(['en', 'de', 'ja', 'zh-CN'])('%s: 이름은 원문 그대로, 앱 글은 옮기고, HTML 같은 이름은 글로만 — 한국어로 되돌려도', async (code) => {
    history.replaceState(null, '', `/opencad-skp/${code}/`);
    const d = createDoc('무늬.skp', 1, { scene, ms: 1 });
    let panel!: Panel;
    panel = new Panel(host(d, () => panel));
    document.body.append(panel.el);
    panel.el.hidden = false;
    const w = watch(document.body);
    dispose = await installLocalization(document.body);
    // 감시가 잡는지: 감싸지 않은 이름 마디("나무")와 속성은 번역층이 바꾼다
    const bare = document.createElement('span');
    bare.textContent = '나무';
    bare.title = '무늬';
    document.body.append(bare);
    await tick();
    expect(w.hits.length).toBe(2);
    w.hits.length = 0;
    bare.remove();
    const tour = async (): Promise<void> => {
      for (const tab of ['tags', 'outline', 'info', 'entity'] as const) {
        d.panelTab = tab;
        panel.show(d);
        await (tab === 'info' ? until(() => !!panel.el.querySelector('.scene-card')) : tick());
      }
      d.panelTab = 'outline';
      for (let i = 0; i < (d.tree?.count ?? 0); i++) d.expanded.add(i);
      panel.rerender();
      await tick();
      d.outlineQuery = '무늬';
      panel.rerender();
      await tick();
      // 172차: 찾기 칸 이름은 보이는 글과 같은 사전 글(2.5.3) — 250차부터 칸 앞 보이는 이름표(label for, 3.3.2 — 전에는 자리 글·같은 글의 따로 단 이름)라
      // 번역층이 이름표 글을 지금 언어로 옮기고, 찾기 영역 이름도 지금 언어로
      const lang = document.documentElement.lang;
      const find = panel.el.querySelector<HTMLInputElement>('.search-input')!;
      expect([[...find.labels!].map((l) => l.textContent), find.getAttribute('aria-label'), find.parentElement!.getAttribute('aria-label')], lang).toEqual(
        [[translate('이름·정의·태그·재질·속성으로 찾기', lang)], null, translate('그룹·컴포넌트 찾기(이름·정의·태그·재질·속성)', lang)],
      );
      d.outlineQuery = '';
      d.fileSections = [d.sectionPlanes[0]!.index];
      d.panelTab = 'tags';
      panel.rerender();
      await tick();
      d.panelTab = 'entity';
      const sels: Selection[] = [
        ...Array.from({ length: d.tree?.count ?? 0 }, (_, i): Selection => ({ kind: 'node', index: i })),
        ...d.outline.map((r): Selection => ({ kind: 'outline', index: r.index })),
        ...d.materials.map((m): Selection => ({ kind: 'material', name: m.name })),
        { kind: 'definition', name: '나무' },
        null as unknown as Selection,
      ];
      for (const s of sels) {
        d.selection = s;
        panel.rerender();
        await until(() => !panel.el.querySelector('.pbody > div:empty'), 2000);
      }
    };
    await tour();
    // 장면 카드·정보 줄
    d.panelTab = 'info';
    panel.rerender();
    await until(() => !!panel.el.querySelector('.scene-card'));
    const info =[...panel.el.querySelectorAll('.prop-row')].map((r) => [r.querySelector('.k')!.textContent, r.querySelector('.v')!.textContent]);
    expect(info).toContainEqual([translate('이름', code), '무늬.skp']);
    expect(info).toContainEqual([translate('모형 이름', code), '무늬']);
    expect(info).toContainEqual([translate('설명', code), '이 — 면']);
    expect(info).toContainEqual([translate('장소', code), '무늬, Texture']);
    expect([...panel.el.querySelectorAll<HTMLElement>('.scene-card')].map((c) => c.title)).toEqual(['무늬\nTexture', 'Front', `${XSS_IMG}\n이 · 면`]);
    // 고른 것: 속성 사전(이름·열쇠·값)과 아래 띠
    d.panelTab = 'entity';
    d.selection = d.outline.find((r) => r.name === '무늬 · 이') ? { kind: 'outline', index: d.outline.find((r) => r.name === '무늬 · 이')!.index } : null;
    panel.rerender();
    await until(() => !!panel.el.querySelector('.attr-dict'));
    const dicts =[...panel.el.querySelectorAll('.attr-dict')];
    expect(dicts.map((x) => x.querySelector('summary [translate="no"]')!.textContent)).toEqual(expect.arrayContaining(['재질', XSS_B]));
    const kv = dicts.flatMap((x) => [...x.querySelectorAll('.prop-row')].map((r) => [r.querySelector('.k')!.textContent, r.querySelector('.v')!.textContent]));
    expect(kv).toEqual(expect.arrayContaining([['이', '무늬'], ['면', '이 · 면'], [XSS_IMG, XSS_IMG], ['Texture', 'Front']]));
    const rows = [...panel.el.querySelectorAll('.pbody .prop-row')].map((r) => [r.querySelector('.k')!.textContent, r.querySelector('.v')!.textContent]);
    expect(rows).toContainEqual([translate('인스턴스', code), '무늬 · 이']);
    expect(rows).toContainEqual([translate('태그', code), '무늬 · 이']);
    const foot = panel.el.querySelector('.pfoot')!.textContent!;
    expect(foot).toContain('무늬 · 이');
    expect(foot).not.toMatch(/This|Dieses|この|此/);
    // 바뀐 이름이 없고, 주입된 요소가 없다
    expect(w.hits).toEqual([]);
    expect(document.querySelector('[data-xss], img[src="x"]')).toBeNull();
    // 앱 글은 옮겼다(탭 이름·정보 줄 이름표·칩)
    expect([...panel.el.querySelectorAll('.ptab')].map((t) => t.textContent)).not.toContainEqual(expect.stringMatching(/[가-힣]/));
    // 한국어로 되돌려도(다른 언어 사전의 번역 글과 같은 이름 "Texture"·"Glass"·"Front"를 열쇠로 되찾지 않는다)
    (document.querySelector('.language-list [data-language="ko"]') as HTMLButtonElement).click();
    await tick(8);
    await tour();
    expect(w.hits).toEqual([]);
    expect(document.querySelector('[data-xss], img[src="x"]')).toBeNull();
    w.stop();
  });

  it('정보 줄: 이름·정의·위치·태그·재질·설명·GUID·불러온 파일만 파일 글, 앱 글 값("기본값"·"3개"·상태)과 앱 자리 이름은 옮긴다', () => {
    const rows = (e: EntityInput): Record<string, boolean> => Object.fromEntries(entityInfo(e, DEFAULT_UNITS, 1).rows.map((r) => [`${r.label}=${r.value}`, !!r.file]));
    expect(rows({ kind: 'component', name: '이', definition: '나무', instances: 3, path: '무늬 › 이', tag: 'Texture', material: '무늬', description: '면', guid: 'g', hidden: true, locked: true, faces: 2 })).toEqual({
      '인스턴스=이': true,
      '정의=나무': true,
      '놓인 수=3개': false,
      '위치=무늬 › 이': true,
      '태그=Texture': true,
      '재질=무늬': true,
      '면=2': false,
      '설명=면': true,
      'GUID=g': true,
      '상태=숨김 · 잠김': false,
    });
    expect(rows({ kind: 'face', material: null })).toEqual({ '재질=기본값': false });
    expect(rows({ kind: 'face', material: '기본 재질' })).toEqual({ '재질=기본 재질': false });
    expect(rows({ kind: 'loose', name: '모형에 바로 놓인 형상' })).toEqual({ '이름=모형에 바로 놓인 형상': false });
  });

  it('고른 것 설명: 원문은 예전과 같고, 파일 글 자리를 따로 둔다', () => {
    const d = createDoc('무늬.skp', 1, { scene, ms: 1 });
    const r = d.outline.find((x) => x.name === '무늬 · 이')!;
    expect(selectionText(d, { kind: 'outline', index: r.index })).toBe('그룹 무늬 · 이 (Group#1) · 태그 무늬 · 이 · 면 6');
    expect(selectionParts(d, { kind: 'outline', index: r.index }).filter((p) => typeof p !== 'string')).toEqual([{ file: '무늬 · 이' }, { file: 'Group#1' }, { file: '무늬 · 이' }]);
    expect(selectionText(d, { kind: 'material', name: '이 — 면' })).toMatch(/^재질 이 — 면 · 면 \d+$/);
    expect(selectionText(d, { kind: 'definition', name: '나무' })).toBe('컴포넌트 정의 나무 · 놓인 수 3개');
  });

  it('149차: 이름 없는 장면의 「장면 n」은 앱 글 — 정보 탭 장면 카드(이름·도움말)·그리기 축 줄은 화면 언어로, 파일이 그 글로 붙인 이름은 그대로, 장면 탭도 같은 길', async () => {
    const d = createDoc('무늬.skp', 1, { scene, ms: 1 });
    // 파일이 「장면 1」로 붙인 이름(파일 글)·빈 이름·이름 칸 없는 장면(readPage가 「장면 n」을 넣는다)
    d.pages = readPages({ pages: [{ name: '장면 1', description: '무늬' }, { name: '', description: '이 · 면' }, {}] });
    d.activePage = null;
    d.axesPage = 2;
    for (const code of ['en', 'de', 'ja', 'zh-CN', 'ko']) {
      dispose?.();
      document.body.innerHTML = '';
      history.replaceState(null, '', code === 'ko' ? '/opencad-skp/' : `/opencad-skp/${code}/`);
      dispose = await installLocalization(document.body);
      document.body.append(...infoSections(d, () => undefined));
      await tick();
      const named = (n: number): string => translate(`장면 ${n}`, code);
      if (code !== 'ko') expect(named(2), code).not.toMatch(/[가-힣]/);
      expect([...document.querySelectorAll('.scene-cap')].map((c) => c.textContent), code).toEqual(['장면 1', named(2), named(3)]);
      expect([...document.querySelectorAll<HTMLElement>('.scene-card')].map((c) => c.title), code).toEqual(['장면 1\n무늬', `${named(2)}\n이 · 면`, named(3)]);
      const axes = [...document.querySelectorAll('.prop-row')].find((r) => r.querySelector('.k')!.textContent === translate('그리기 축을 정한 장면', code))!;
      expect(axes.querySelector('.v')!.textContent, code).toBe(named(3));
    }
    // 장면 탭(app.ts renderSceneTabs — 번역층이 건너뛰는 칸): 같은 표시로 그 이름만 앱 글로 옮기고, 언어를 바꾸면 이름 없는 장면이 있을 때 다시 그린다
    const app = readFileSync(resolve(__dirname, '../../src/app/app.ts'), 'utf8');
    expect(app).toMatch(/const name = pg\.unnamed \? uiText\(pg\.name\) : pg\.name;/);
    expect(app).toMatch(/title: \[name, pg\.description\]\.filter\(Boolean\)\.join\('\\n'\),\n\s*\},\n\s*name,\n/);
    expect(app).toMatch(/if \(this\.doc\?\.pages\.some\(\(p\) => p\.unnamed\)\) this\.renderSceneTabs\(\);/);
    expect(app).not.toMatch(/pg\.name \|\| `장면/);
  });

  it('180차: 이름 없는 태그 폴더의 보이기 체크 이름·줄 풀이는 보이는 자리 글 「(이름 없는 폴더)」를 품는다(2.5.3 — 빈 이름 사이 두 칸이 아니게), 이름 있는 폴더는 파일 글 그대로', async () => {
    for (const code of ['ko', 'en', 'de', 'ja', 'zh-CN']) {
      dispose?.();
      document.body.innerHTML = '';
      history.replaceState(null, '', code === 'ko' ? '/opencad-skp/' : `/opencad-skp/${code}/`);
      dispose = await installLocalization(document.body);
      const d = createDoc('무늬.skp', 1, { scene, ms: 1 });
      // 빈 이름 폴더(해석기가 파일의 빈 이름을 그대로 둔다)와 이름 있는 폴더(다른 언어 사전의 번역 글과 같은 이름)
      d.tagFolders = [{ name: '', visible: true, parent: -1 }, { name: 'テクスチャ', visible: true, parent: -1 }];
      d.panelTab = 'tags';
      let panel!: Panel;
      panel = new Panel(host(d, () => panel));
      document.body.append(panel.el);
      panel.el.hidden = false;
      panel.show(d);
      await tick();
      const tr = (k: string): string => (code === 'ko' ? k : catalogs[code]![k]!);
      const names = [tr('(이름 없는 폴더)'), 'テクスチャ'];
      const rows = [...panel.el.querySelectorAll<HTMLElement>('.prow.folder')];
      expect(rows.map((r) => r.querySelector('.name')!.textContent), code).toEqual(names);
      expect(rows.map((r) => r.querySelector('input')!.getAttribute('aria-label')), code).toEqual(names.map((n) => tr('태그 폴더 {0} 보이기').replace('{0}', n)));
      expect(rows.map((r) => r.title), code).toEqual(names.map((n) => tr('태그 폴더 {0} — 숨기면 안의 태그가 모두 숨습니다').replace('{0}', n)));
    }
  });
});
