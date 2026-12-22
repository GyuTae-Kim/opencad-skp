// @vitest-environment jsdom
/**
 * 558차: 컴포넌트 목록(src/app/parts.ts)과 구성 탭 「CSV 받기」(partscsv.ts).
 * (ㄱ) 정의마다 놓인 수(겹친 그룹·컴포넌트 안에 든 것까지)·크기·태그·재질을 손셈과 견준다 — 거울은 같은 크기, 배율을 달리 놓은 것·숨긴 것은 줄을 나누고, 줄을 모두 더하면 표의 개수
 * (ㄴ) CSV를 작은 읽개(RFC 4180)로 다시 풀어 견준다 — BOM, 따옴표·쉼표·줄 바꿈이 든 이름, 수식으로 읽힐 이름, 단위, 독일어 화면의 `;`와 소수점 쉼표
 * (ㄷ) 화면: 단추를 누르면 내려받기 하나, 정의를 고르면 선택 탭에 크기·태그·재질
 * (ㄹ) 559차: 재질 목록 CSV — 재질마다 앞면·뒷면의 면 수와 넓이를 손셈과
 * 모형은 두 파일 꼴(2021 이후·2020 이하 — tests/twowriters)로 메모리에서 만든다.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { renderEntity } from '../../src/app/infotab';
import { partRows } from '../../src/app/parts';
import { materialsCsv, materialsName, partsCsv, partsName } from '../../src/app/partscsv';
import { Panel, loadPanelTabs, type PanelHost, type TabPanel } from '../../src/app/panel';
import { treeDefinitionCounts } from '../../src/app/tree';
import { DEFAULT_UNITS } from '../../src/app/units';
import { skpToScene } from '../../src/index';
import { mfcOf, vffOf, type Ents, type Model, type V } from '../twowriters';

const at = (x: number, y = 0, z = 0): number[] => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z, 1];
/** 가로 w · 세로 d · 높이 h 상자(인치) */
const box = (w: number, d: number, h: number, mat?: number): Ents => {
  const pts: V[] = [[0, 0, 0], [w, 0, 0], [w, d, 0], [0, d, 0], [0, 0, h], [w, 0, h], [w, d, h], [0, d, h]];
  return { pts, faces: [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]].map((l) => ({ loops: [l], mat })) };
};
const EVIL = '=HYPERLINK("http://a.test","b"),\n끝';
/**
 * 문짝(10×1×20, 나무) 안에 손잡이(2×1×1, 칠 없음) 둘. 묶음 그룹에 문짝 둘(하나는 거울)과 이름이 수식 꼴인 판, 그 그룹을 두 번 놓음.
 * 모형 바로 아래에 가로를 두 배로 늘린 문짝 · 숨긴 문짝 · 태그와 재질을 준 손잡이
 */
const MODEL: Model = {
  materials: [{ name: '나무', rgb: [150, 100, 50] }, { name: '-빨강', rgb: [200, 0, 0] }],
  layers: [{ name: 'Layer0' }, { name: '부속' }],
  defs: [
    { name: '손잡이', kind: 'component', ents: box(2, 1, 1) },
    { name: '문짝', kind: 'component', ents: { ...box(10, 1, 20, 0), insts: [{ kind: 'component', def: 0, m: at(1, -1, 5) }, { kind: 'component', def: 0, m: at(1, -1, 15) }] } },
    { name: EVIL, kind: 'component', ents: box(3, 3, 0.75) },
    { name: '묶음', kind: 'group', ents: { insts: [{ kind: 'component', def: 1, m: at(0) }, { kind: 'component', def: 1, m: [-1, 0, 0, 0, 1, 0, 0, 0, 1, 30, 0, 0, 1] }, { kind: 'component', def: 2, m: at(0, 5) }] } },
  ],
  root: {
    insts: [
      { kind: 'group', def: 3, m: at(0) },
      { kind: 'group', def: 3, m: at(0, 40) },
      { kind: 'component', def: 1, m: [2, 0, 0, 0, 1, 0, 0, 0, 1, 0, 80, 0, 1] },
      { kind: 'component', def: 1, m: at(0, 120), hidden: true },
      { kind: 'component', def: 0, m: at(0, 160), layer: 1, mat: 1 },
    ],
  },
};
const FORMATS = ['vff', 'mfc'] as const;
const docOf = (model: Model, format: (typeof FORMATS)[number]): SkpDoc => {
  const bytes = format === 'vff' ? vffOf(model) : mfcOf(model);
  return createDoc('부엌.장.skp', bytes.length, { scene: skpToScene(bytes, { name: 'a.skp', outline: true, extras: true, smooth: true }), ms: 1 });
};
/** 작은 CSV 읽개(RFC 4180): 따옴표 안의 나눔 글자·줄 바꿈·겹따옴표 */
function readCsv(s: string, sep = ','): string[][] {
  expect(s.charCodeAt(0)).toBe(0xfeff);
  const out: string[][] = [[]];
  let cell = '';
  let quoted = false;
  for (let i = 1; i < s.length; i++) {
    const c = s[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (s[i + 1] === '"') cell += s[++i];
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === sep) out.at(-1)!.push(cell), (cell = '');
    else if (c === '\r' && s[i + 1] === '\n') out.at(-1)!.push(cell), out.push([]), (cell = ''), i++;
    else cell += c;
  }
  expect([quoted, out.pop()]).toEqual([false, []]);
  return out;
}

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
  document.documentElement.lang = '';
});

describe('558차: 컴포넌트 목록', () => {
  it.each(FORMATS)('%s: 겹친 그룹·거울·배율·숨긴 것을 놓인 자리 수대로 세고, 크기·태그·재질이 다르면 줄을 나눈다(손셈)', (format) => {
    const d = docOf(MODEL, format);
    const rows = partRows(d);
    const got = rows.map((r) => [r.name, r.count, r.total, r.mm!.join('×'), r.tag, r.materials?.join() ?? null, r.hidden, r.loose]);
    const T0 = d.tree!.tagNames[0]!;
    // 문짝 깊이 2인치 = 판 1 + 앞으로 나온 손잡이 1. 문짝 6 = 그룹 둘 × 둘(거울 하나씩) + 늘린 것 + 숨긴 것 · 손잡이 13 = 문짝마다 둘 + 바로 놓인 것
    expect(got.filter((x) => x[0] === '손잡이')).toEqual([
      ['손잡이', 8, 13, '50.8×25.4×25.4', T0, '', false, false],
      ['손잡이', 2, 13, '101.6×25.4×25.4', T0, '', false, false],
      ['손잡이', 2, 13, '50.8×25.4×25.4', T0, '', true, false],
      ['손잡이', 1, 13, '50.8×25.4×25.4', '부속', '-빨강', false, false],
    ]);
    expect(got.filter((x) => x[0] === '문짝')).toEqual([
      ['문짝', 4, 6, '254×50.8×508', T0, '나무', false, false],
      ['문짝', 1, 6, '508×50.8×508', T0, '나무', false, false],
      ['문짝', 1, 6, '254×50.8×508', T0, '나무', true, false],
    ]);
    expect(got.filter((x) => x[0] === EVIL)).toEqual([[EVIL, 2, 2, '76.2×76.2×19.05', T0, '', false, false]]);
    expect(got).toHaveLength(8);
    // 줄을 더하면 구성 탭 표의 개수
    const sum = new Map<string, number>();
    for (const r of rows) sum.set(r.name, (sum.get(r.name) ?? 0) + r.count);
    expect([...sum].map(([name, count]) => ({ name, count }))).toEqual(treeDefinitionCounts(d.tree!));
    expect(partRows(d, '문짝')).toEqual(rows.filter((r) => r.name === '문짝'));
  });

  it.each(FORMATS)('%s: 안쪽에 비스듬히 놓인 것이 든 정의는 정점으로 다시 잰 크기이고(상자 어림 아님), 안쪽 재질이 바깥 줄에도 있다', (format) => {
    const s = Math.SQRT1_2;
    // 10×10 안의 마름모를 45° 돌리면 한 변 7.071의 바른 네모(상자 어림은 14.142)
    const d = docOf(
      {
        materials: [{ name: '유리', rgb: [0, 0, 200] }],
        defs: [
          { name: '마름모', kind: 'component', ents: { pts: [[5, 0, 0], [10, 5, 0], [5, 10, 0], [0, 5, 0]], faces: [{ loops: [[0, 1, 2, 3]], mat: 0 }] } },
          { name: '틀', kind: 'component', ents: { insts: [{ kind: 'component', def: 0, m: [s, -s, 0, s, s, 0, 0, 0, 1, 0, 0, 0, 1] }] } },
        ],
        root: { insts: [{ kind: 'component', def: 1, m: at(0) }, { kind: 'component', def: 1, m: at(50) }] },
      },
      format,
    );
    const [frame] = partRows(d, '틀');
    expect([frame!.count, frame!.loose, frame!.materials]).toEqual([2, false, ['유리']]);
    expect(frame!.size![0]).toBeCloseTo(10 * s, 4);
    expect(frame!.size![1]).toBeCloseTo(10 * s, 4);
  });
});

describe('558차: CSV', () => {
  it.each(FORMATS)('%s: BOM이 앞에 있고, 따옴표·쉼표·줄 바꿈이 든 이름이 한 칸에 남으며, 수식으로 읽힐 글은 작은따옴표 뒤에 온다', (format) => {
    const d = docOf(MODEL, format);
    const csv = partsCsv({ units: DEFAULT_UNITS }, partRows(d), 'ko');
    const [head, ...rows] = readCsv(csv);
    const T0 = d.tree!.tagNames[0]!;
    expect(head).toEqual(['정의', '개수', '정의 전체 개수', '가로(X)', '세로(Y)', '높이(Z)', '단위', '태그', '재질', '비고']);
    expect(rows).toHaveLength(8);
    expect(rows.find((r) => r[0]!.includes('HYPERLINK'))).toEqual([`'${EVIL}`, '2', '2', '76.2', '76.2', '19.05', 'mm', T0, '', '']);
    expect(rows.find((r) => r[7] === '부속')).toEqual(['손잡이', '1', '13', '50.8', '25.4', '25.4', 'mm', '부속', "'-빨강", '']);
    expect(rows.filter((r) => r[9] === '숨김').map((r) => [r[0], r[1]])).toEqual([['손잡이', '2'], ['문짝', '1']]);
    // 글 칸은 모두 따옴표로 싼다: 싸지 않은 칸은 수와 빈칸뿐
    expect(csv.slice(1).replace(/"(?:[^"]|"")*"/g, '')).toMatch(/^[\d.,\r\n]*$/);
    // 인치 문서와, 소수점이 쉼표인 화면 언어(칸 나눔은 ;)
    const inch = { units: { ...DEFAULT_UNITS, lengthUnit: 'inch' as const, lengthFormat: 'fractional' as const } };
    expect(readCsv(partsCsv(inch, partRows(d), 'en')).find((r) => r[0]!.includes('HYPERLINK'))!.slice(3, 7)).toEqual(['3', '3', '0.75', 'in']);
    expect(readCsv(partsCsv(inch, partRows(d), 'de'), ';').find((r) => r[0]!.includes('HYPERLINK'))!.slice(3, 7)).toEqual(['3', '3', '0,75', 'in']);
  });

  it('수식으로 읽힐 글머리는 전각과 앞 빈칸까지 막고, 그 밖의 이름은 그대로 둔다', () => {
    const d = docOf(MODEL, 'vff');
    const row = partRows(d, '문짝')[0]!;
    const cell = (name: string): string => readCsv(partsCsv(d, [{ ...row, name }], 'ko'))[1]![0]!;
    for (const name of ['=1+1', '+1', '-1', '@SUM(1)', '＝1', '＋1', '－1', '＠a', ' =1', '\t=1', '\ta', '\ra', '\na']) expect(cell(name), JSON.stringify(name)).toBe(`'${name}`);
    for (const name of ['문짝', 'a=b', '3-1', '"따옴표"', "'작은", 'x,y;z', '']) expect(cell(name), JSON.stringify(name)).toBe(name);
  });

  it('파일 이름은 문서 이름에서 .skp를 떼고 다듬은 것', () => {
    expect([partsName('부엌.장.skp'), partsName('a/b.skp'), partsName('.skp')]).toEqual(['부엌.장-components.csv', 'a_b-components.csv', 'model-components.csv']);
  });
});

describe('558차: 화면', () => {
  const text = (): string[] => [...document.querySelectorAll('.prop-row')].map((r) => `${r.querySelector('.k')!.textContent}: ${r.querySelector('.v')!.textContent}`);
  const entity = (d: SkpDoc, name: string): string[] => {
    d.selection = { kind: 'definition', name };
    const body = document.createElement('div');
    document.body.replaceChildren(body);
    renderEntity({ host: {} as PanelHost, body, rerender() {}, refreshSelection() {}, refreshVisibility() {} } as TabPanel, d);
    return text();
  };

  it.each(FORMATS)('%s: 정의를 고르면 선택 탭에 크기·태그·재질 — 모두 같으면 그 값, 다르면 몇 가지인지', (format) => {
    const d = docOf(MODEL, format);
    d.units = DEFAULT_UNITS;
    const T0 = d.tree!.tagNames[0]!;
    const door = entity(d, '문짝');
    expect(door).toEqual(expect.arrayContaining(['놓인 수: 6개', `태그: ${T0}`, '크기: 2가지(구성 탭 「CSV 받기」에 모두 적습니다)', '재질: 나무']));
    const knob = entity(d, '손잡이');
    expect(knob).toEqual(expect.arrayContaining(['놓인 수: 13개', '크기: 2가지(구성 탭 「CSV 받기」에 모두 적습니다)', '태그: 2가지(구성 탭 「CSV 받기」에 모두 적습니다)', '재질: 2가지(구성 탭 「CSV 받기」에 모두 적습니다)']));
    const plate = entity(d, EVIL);
    expect(plate.find((x) => x.startsWith('크기'))).toMatch(/^크기: ~ 76 mm × ~ 76 mm × ~ 19 mm$/);
    expect(plate.some((x) => x.startsWith('재질'))).toBe(false);
  });

  it('구성 탭 정의 표의 「CSV 받기」는 저장할 때 센 줄을 넘기고, 부를 곳이 없으면 단추도 없다', async () => {
    await loadPanelTabs();
    const d = docOf(MODEL, 'vff');
    const saved: number[] = [];
    const button = (host: Partial<PanelHost>): HTMLButtonElement | undefined => {
      const p = new Panel({ select() {}, setPickMode() {}, measureLogList: [], measureHint: null, measuring: false, isolated: false, ...host } as unknown as PanelHost);
      document.body.replaceChildren(p.el);
      p.show(d);
      document.getElementById('ptab-outline')!.click();
      return [...document.querySelectorAll('button')].find((b) => b.textContent === 'CSV 받기');
    };
    expect(button({})).toBeUndefined();
    const b = button({ saveParts: (rows) => void saved.push(rows!().length) })!;
    expect(saved).toEqual([]);
    b.click();
    expect(saved).toEqual([8]);
  });
});

describe('559차: 재질 목록 CSV', () => {
  /** 가로 w · 세로 h 판(인치)과 앞·뒷면 재질, 자리 x */
  const plate = (x: number, w: number, h: number, mat?: number, back?: number, hidden = false): Ents => ({ pts: [[x, 0, 0], [x + w, 0, 0], [x + w, h, 0], [x, h, 0]], faces: [{ loops: [[0, 1, 2, 3]], mat, back, hidden }] });
  const join = (...list: Ents[]): Ents => {
    const pts: V[] = [];
    const faces = list.flatMap((e) => {
      const n = pts.length;
      pts.push(...e.pts!);
      return e.faces!.map((f) => ({ ...f, loops: f.loops.map((l) => l.map((i) => i + n)) }));
    });
    return { pts, faces };
  };
  /** 0 나무 · 1 =빨강 · 2 유리 · 3 안 쓴 재질 */
  const PAINT: Model = {
    materials: [{ name: '나무', rgb: [150, 100, 50] }, { name: '=빨강', rgb: [200, 0, 0] }, { name: '유리', rgb: [0, 0, 200], opacity: 0.5 }, { name: '안 씀', rgb: [9, 9, 9] }],
    layers: [{ name: 'Layer0' }, { name: '끔', hidden: true }],
    defs: [
      { name: '판', kind: 'component', ents: plate(0, 6, 1) },
      { name: '앞만', kind: 'component', ents: plate(0, 5, 2, 0) },
    ],
    root: {
      ...join(plate(0, 10, 10, 0, 1), plate(20, 4, 5, 0, 0), plate(40, 3, 3, undefined, 1), plate(60, 7, 7, 0, 0, true), plate(80, 2, 2)),
      insts: [
        // 물려받은 재질 + 가로 2배·세로 3배: 앞뒤 모두 유리 36
        { kind: 'component', def: 0, m: [2, 0, 0, 0, 3, 0, 0, 0, 1, 0, 50, 0, 1], mat: 2 },
        // 거울로 놓은 것: 앞뒤 모두 빨강 6
        { kind: 'component', def: 0, m: [-1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 60, 0, 1], mat: 1 },
        // 꺼 둔 태그: 칠하지 않은 6
        { kind: 'component', def: 0, m: at(0, 70), layer: 1 },
        // 앞은 제 재질(나무), 뒤만 물려받은 빨강 — 가로 2배 20
        { kind: 'component', def: 1, m: [2, 0, 0, 0, 1, 0, 0, 0, 1, 0, 80, 0, 1], mat: 1 },
      ],
    },
  };
  const units = (lengthUnit: 'inch' | 'm') => ({ ...DEFAULT_UNITS, lengthUnit, lengthFormat: 'decimal' as const });

  it.each(FORMATS)('%s: 앞면·뒷면의 면 수와 넓이가 손셈과 같다 — 물려받은 재질·앞뒤에 같은 재질·늘린 배율·거울·꺼 둔 태그는 세고 숨긴 면은 빼며, 쓰지 않은 재질은 0', (format) => {
    const d = docOf(PAINT, format);
    const [head, ...rows] = readCsv(materialsCsv({ ...d, units: units('inch') }, 'ko'));
    expect(head).toEqual(['재질', '앞면 수', '앞면 넓이', '뒷면 수', '뒷면 넓이', '단위']);
    const unused = d.materials.filter((m) => m.name === '안 씀').map(() => ['안 씀', '0', '0', '0', '0', 'in²']);
    expect([...rows].sort((a, b) => (a[0]! < b[0]! ? -1 : 1))).toEqual(
      [
        ["'=빨강", '1', '6', '4', '135', 'in²'],
        ['기본 재질', '3', '19', '', '', 'in²'],
        ['나무', '3', '140', '1', '20', 'in²'],
        ...unused,
        ['유리', '1', '36', '1', '36', 'in²'],
      ].sort((a, b) => (a[0]! < b[0]! ? -1 : 1)),
    );
    // 줄 차례는 재질 탭과 같다
    expect(rows.map((r) => r[0]!.replace(/^'/, ''))).toEqual(d.materials.map((m) => m.name));
    // 재질 탭·선택 탭의 넓이(뒷면에만 칠한 면까지 한 번씩)는 전과 같다: 나무 140, 빨강 = 앞 6 + 뒷면에만 100 + 9 + 20
    const area = (name: string): number => d.materials.find((m) => m.name === name)!.area!;
    expect(area('나무')).toBeCloseTo(140, 6);
    expect(area('=빨강')).toBeCloseTo(135, 6);
  });

  it('미터 문서는 m²로(작은 면도 0이 되지 않는 자리까지), 소수점이 쉼표인 언어는 ;로 나눈다', () => {
    const d = docOf(PAINT, 'vff');
    const row = (lang: string, sep?: string): string[] => readCsv(materialsCsv({ ...d, units: units('m') }, lang), sep).find((r) => r[0] === '유리')!;
    // 36 in² = 36 × 0.0254² m²
    expect(row('en')).toEqual(['유리', '1', '0.02322576', '1', '0.02322576', 'm²']);
    expect(row('de', ';')).toEqual(['유리', '1', '0,02322576', '1', '0,02322576', 'm²']);
    expect(materialsName('부엌.장.skp')).toBe('부엌.장-materials.csv');
  });

  it('재질 탭의 「CSV 받기」는 재질 목록을 부르고, 부를 곳이 없으면 단추도 없다', async () => {
    await loadPanelTabs();
    const d = docOf(PAINT, 'vff');
    const calls: unknown[] = [];
    const button = (host: Partial<PanelHost>): HTMLButtonElement | undefined => {
      const p = new Panel({ select() {}, setPickMode() {}, measureLogList: [], measureHint: null, measuring: false, isolated: false, ...host } as unknown as PanelHost);
      document.body.replaceChildren(p.el);
      p.show(d);
      document.getElementById('ptab-tags')!.click();
      return [...document.querySelectorAll('button')].find((b) => b.textContent === 'CSV 받기');
    };
    expect(button({})).toBeUndefined();
    button({ saveParts: (rows) => void calls.push(rows) })!.click();
    expect(calls).toEqual([null]);
  });
});
