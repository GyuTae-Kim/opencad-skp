/**
 * 348차 (A): 목록 정렬·이름 비교 감사(NC 334차와 같은 주제) — 사람에게 보이는 이름 목록이 사람이 기대하는 차례로 서고, 실행 환경에 따라 달라지지 않게.
 * 정렬 표: src `.sort(`·`toSorted(` 26줄 가운데 사람에게 보이는 이름 목록 정렬은 다섯 —
 *   최근 문서 sortRecent(새것 먼저 → 같은 시각은 이름) · 재질 materialRows(면 수 → 이름) · 정의별 개수 definitionCounts·treeDefinitionCounts(개수 → 이름) ·
 *   속성 사전 attributeDicts(이미 Intl.Collator('ko', numeric) — 둠). 나머지 21은 수·화면에 안 보이는 내부 차례.
 * 고치기 전: 최근 문서는 지역 인자 없는 localeCompare(실행 환경 기본 지역 — ko_KR 셸은 한글 먼저, C.UTF-8 CI·영어 브라우저는 로마자 먼저),
 *   나머지 셋은 옵션 없는 'ko'(숫자 글자 차례 — 「Part10 < part11 < Part9」).
 * 고친 뒤: format.ts nameOrder — 화면 언어(번역층이 적는 html lang)의 Intl.Collator(numeric)를 언어마다 한 번, DOM이 없으면(Node·워커) 'ko'.
 * 두 환경(로컬 기본 · `LANG=C.UTF-8 LC_ALL=C.UTF-8`)에서 같은 결과.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Scene3d } from 'opencad-viewer3d/types';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { definitionCounts, materialRows, type OutlineRow } from '../../src/app/doc';
import { attributeDicts } from '../../src/app/entity';
import * as format from '../../src/app/format';
import { overflowIds, sortRecent, type RecentEntry } from '../../src/app/recent';
import { treeDefinitionCounts, type TreeData } from '../../src/app/tree';

const ROOT = resolve(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');
const nameOrder = (format as Record<string, unknown>).nameOrder as ((a: string, b: string) => number) | undefined;

/** 넣어 볼 이름 묶음(섞은 차례로 넣는다)과 기대 차례 */
const T = ['T10', 't3', 'T2'];
const PART = ['part11', 'Part10', 'Part9'];
const MIX = ['나', 'あ', 'é', 'B', '가', 'a'];
const WANT_T = ['T2', 't3', 'T10'];
const WANT_PART = ['Part9', 'Part10', 'part11'];
/** 글자 무리: 한국어 화면은 한글 먼저, 일본어는 가나가 한글 앞, 그 밖은 로마자 먼저(악센트는 같은 글자 뒤 · 대소문자는 글자 차례) */
const WANT_MIX: Record<string, string[]> = {
  ko: ['가', '나', 'a', 'B', 'é', 'あ'],
  en: ['a', 'B', 'é', '가', '나', 'あ'],
  de: ['a', 'B', 'é', '가', '나', 'あ'],
  ja: ['a', 'B', 'é', 'あ', '가', '나'],
  'zh-CN': ['a', 'B', 'é', '가', '나', 'あ'],
};

/** 목록 다섯을 이름 묶음으로 세운다(같은 시각·같은 수 — 이름만 차례를 가른다) */
const LISTS: [what: string, run: (names: string[]) => string[]][] = [
  ['최근 문서 sortRecent', (ns) => sortRecent(ns.map((name) => ({ id: `${name}:1`, name, size: 1, time: 5 }))).map((e) => e.name)],
  [
    '재질 materialRows',
    (ns) => materialRows({ name: 'x', units: 'mm', meshes: [], lines: [], meta: { materialStats: ns.map((name) => ({ name, color: [1, 1, 1, 1], faces: 2, meshIds: [] })) } } as Scene3d).map((r) => r.name),
  ],
  ['윗단계 정의별 개수 definitionCounts', (ns) => definitionCounts(ns.map((n, i) => ({ index: i, node: i, name: n, kind: 'component', definition: n, tag: '', faces: 0, edges: 0, area: null, ids: [] }) as OutlineRow)).map((d) => d.name)],
  [
    '나무 정의별 개수 treeDefinitionCounts',
    (ns) => treeDefinitionCounts({ count: ns.length, kind: new Uint8Array(ns.length).fill(1), definition: Int32Array.from(ns, (_, i) => i), definitionNames: [...ns] } as unknown as TreeData).map((d) => d.name),
  ],
];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('348차 (A) 목록 정렬·이름 비교', () => {
  it('(가) 이름 견주기 nameOrder가 format.ts에 있다 — 화면 언어마다 자연 순서, 모르는·틀린 꼬리표와 DOM 없음은 ko', () => {
    expect(typeof nameOrder, 'format.ts nameOrder 없음').toBe('function');
    const order = (ns: string[]): string[] => [...ns].sort(nameOrder);
    const bad: string[] = [];
    for (const [lang, want] of Object.entries(WANT_MIX)) {
      vi.stubGlobal('document', { documentElement: { lang } });
      for (const [ns, w] of [
        [T, WANT_T],
        [PART, WANT_PART],
        [MIX, want],
      ] as const) {
        const got = order([...ns]);
        if (got.join('<') !== w.join('<')) bad.push(`${lang}: ${got.join('<')} ≠ ${w.join('<')}`);
      }
    }
    for (const lang of ['xx', '!!', '']) {
      vi.stubGlobal('document', { documentElement: { lang } });
      if (order(MIX).join('<') !== WANT_MIX.ko!.join('<')) bad.push(`꼬리표 「${lang}」: ${order(MIX).join('<')} — ko여야`);
    }
    vi.unstubAllGlobals();
    if (order(MIX).join('<') !== WANT_MIX.ko!.join('<')) bad.push(`DOM 없음: ${order(MIX).join('<')} — ko여야`);
    // 같다고 보는 둘(합친 꼴·나눈 꼴)도 글자 차례로 끝까지 갈라 늘 같은 차례
    const nfc = String.fromCharCode(0xe9);
    const nfd = `e${String.fromCharCode(0x301)}`;
    if (Math.sign(nameOrder!(nfc, nfd)) !== -Math.sign(nameOrder!(nfd, nfc)) || nameOrder!(nfc, nfd) === 0) bad.push('합친 꼴·나눈 꼴 é가 0 — 차례가 하나로 서지 않음');
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('(나) 보이는 이름 목록 넷은 같은 시각·같은 수끼리 「T2 < t3 < T10」·「Part9 < Part10 < part11」, 글자 무리는 화면 언어 차례(DOM 없으면 ko)', () => {
    const bad: string[] = [];
    for (const [what, run] of LISTS) {
      for (const [ns, w] of [
        [T, WANT_T],
        [PART, WANT_PART],
        [MIX, WANT_MIX.ko!],
      ] as const) {
        const got = run([...ns]);
        if (got.join('<') !== w.join('<')) bad.push(`${what}: ${got.join('<')} ≠ ${w.join('<')}`);
      }
      vi.stubGlobal('document', { documentElement: { lang: 'en' } });
      const en = run([...MIX]);
      if (en.join('<') !== WANT_MIX.en!.join('<')) bad.push(`${what}(영어 화면): ${en.join('<')} ≠ ${WANT_MIX.en!.join('<')}`);
      vi.unstubAllGlobals();
    }
    // 개수 한도로 지울 것(같은 시각이면 이름 차례 뒤쪽부터)도 같은 차례
    const many = Array.from({ length: 10 }, (_, i) => ({ id: `Part${i + 1}:1`, name: `Part${i + 1}`, size: 1, time: 7 }) as RecentEntry);
    const extra = overflowIds(many);
    if (extra.join() !== 'Part9:1,Part10:1') bad.push(`최근 문서 넘친 것: ${extra.join()} — Part9·Part10이어야`);
    // 속성 사전(둠 — 이미 Collator('ko', numeric)): 이름·열쇠 자연 순서, 한글 먼저
    const dicts = attributeDicts(Object.fromEntries(T.map((k) => [k, Object.fromEntries(PART.map((p) => [p, 1]))])));
    if (dicts.map((d) => d.name).join('<') !== WANT_T.join('<') || dicts[0]!.entries.map(([k]) => k).join('<') !== WANT_PART.join('<'))
      bad.push(`속성 사전: ${dicts.map((d) => d.name).join('<')} / ${dicts[0]!.entries.map(([k]) => k).join('<')}`);
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('(다) 정적: src에 지역 인자 없는 localeCompare·인자 없는 sort 0, 이름 목록 넷은 nameOrder, Collator·글자 < 정렬은 표와 같다', () => {
    const files = (dir: string): string[] =>
      readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${dir}/${e.name}`) : e.name.endsWith('.ts') ? [`${dir}/${e.name}`] : []));
    const bad: string[] = [];
    const collators: string[] = [];
    const charSorts: string[] = [];
    for (const f of files('src')) {
      read(f)
        .split('\n')
        .forEach((l, i) => {
          if (/^\s*(\/\/|\*|\/\*)/.test(l)) return;
          const at = `${f.replace(/^src\//, '')}:${i + 1}`;
          if (/\.localeCompare\(/.test(l)) bad.push(`${at} localeCompare — 이름 차례는 nameOrder(화면 언어 Collator)로: ${l.trim().slice(0, 90)}`);
          if (/\.(sort|toSorted)\(\)/.test(l)) bad.push(`${at} 인자 없는 정렬(코드 단위 차례): ${l.trim().slice(0, 90)}`);
          if (/new Intl\.Collator\(/.test(l)) collators.push(f.replace(/^src\//, ''));
          if (/\.(sort|toSorted)\(/.test(l) && /\(?\b[a-z]\w*\s*<\s*[a-z]\w*\s*\?\s*-1/.test(l)) charSorts.push(f.replace(/^src\//, ''));
        });
    }
    // Intl.Collator: nameOrder(화면 언어, numeric)·속성 사전(ko, numeric, base) 둘
    expect([...new Set(collators)].sort(), 'new Intl.Collator 자리(파일)').toEqual(['app/entity.ts', 'app/format.ts']);
    // 598차: 재료비의 값의 열쇠에 넣는 재질들(앞뒤 재질의 차례를 없앰 — 지문만 남고 화면에 안 보임)
    // 정렬 안 글자 < 견줌: 안내 저장 열쇠(오래된 것 지우기 — 화면에 안 보임, 코드 점 차례라 환경과 상관없음), 566차 재단 묶음과 579차 각재 묶음의 열쇠(앞뒤 재질의 차례를 없앰 — 화면에 안 보임), 580차 견준 가공의 묶음 열쇠(칸의 차례를 없앰 — 화면에 안 보임), 594차 재질의 지문들(두 파일에서 같은 차례로 — 화면에 안 보임)
    // 595차: 넓은 면과 옆면 재질의 지문들, 견줄 자리의 갈래(차례를 없애 견주는 글 — 화면에 안 보임)
    // 610차: 장의 자리들의 지문(nestview), 장부의 재질의 지문(stockneeds — 둘 다 차례를 없애는 글이라 화면에 안 보임), CSV의 현장 칸(stockview — 가 · 나 · 다의 글자라 언어와 상관없음)
    expect(charSorts, '정렬 안 글자 < 견줌').toEqual(['app/costkey.ts', 'app/guidestore.ts', 'app/nestview.ts', 'app/spares.ts', 'app/stockneeds.ts', 'app/stockview.ts', 'convert/alike.ts', 'convert/clear.ts', 'convert/lengths.ts', 'convert/nest.ts', 'convert/partprint.ts', 'convert/versus.ts']);
    const uses: [file: string, fn: string][] = [
      ['src/app/recent.ts', 'export function sortRecent('],
      ['src/app/doc.ts', 'export function materialRows('],
      ['src/app/doc.ts', 'export function definitionCounts('],
      ['src/app/tree.ts', 'export function treeDefinitionCounts('],
    ];
    for (const [f, head] of uses) {
      const src = read(f);
      const at = src.indexOf(head);
      const body = at < 0 ? '' : src.slice(at, src.indexOf('\n}\n', at));
      if (!/nameOrder\(/.test(body)) bad.push(`${f} ${head.replace(/^export function |\($/g, '')}: 이름 차례에 nameOrder 없음`);
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });
});
