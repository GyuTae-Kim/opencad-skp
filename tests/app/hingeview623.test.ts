// @vitest-environment jsdom
/**
 * 623차: 「문의 경첩과 쇼바」의 화면(src/app/hingeview.ts · hingepaper.ts) — 밀도와 표를 넣으면 답이 달라지고, 줄을 펴면 그림과 값이, 인쇄와 CSV에 같은 것이 나온다. 셈은 tests/hinge623.test.ts
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { FurnView } from '../../src/app/furnview';
import { HingeView } from '../../src/app/hingeview';
import { HINGE_KEY, resetHinges } from '../../src/app/hingestore';
import { installLocalization } from '../../src/app/i18n';
import { Keep } from '../../src/app/keep';
import { resetHeavy } from '../../src/app/loadstore';
import type { PlateList } from '../../src/app/protocol';
import { readTree } from '../../src/app/tree';
import { sceneToPlates } from '../../src/convert/platesjob';
import { painted, type Scene, scopeOf } from '../finishents';
import type { V } from '../twowriters';

type Part = readonly [name: string, at: V, size: V];
const box = (H: number): Part[] => [['옆판', [0, 0, 0], [18, 330, H]], ['옆판', [582, 0, 0], [18, 330, H]], ['밑판', [18, 0, 0], [564, 330, 18]], ['윗판', [18, 0, H - 18], [564, 330, 18]]];
const SIDE: Part[] = [...box(1400), ['문', [2, -20, 2], [596, 18, 1396]], ['경첩', [18, -2, 77], [42, 42, 50]], ['경첩', [18, -2, 1277], [42, 42, 50]], ['손잡이', [530, -50, 640], [20, 30, 120]]];
const LIFT: Part[] = [...box(400), ['문', [2, -20, 2], [596, 18, 396]], ['경첩', [40, -2, 342], [40, 42, 40]], ['경첩', [520, -2, 342], [40, 42, 40]]];
let shut: (() => void) | null = null;
let docs = 0;
afterEach(() => { shut?.(); shut = null; vi.restoreAllMocks(); document.body.replaceChildren(); localStorage.clear(); resetHinges(); resetHeavy(); });
const open = async (parts: Part[]) => {
  const scene: Scene = painted((n) => (n === '문' ? 'Oak' : 'White'), parts);
  const list = sceneToPlates(scene, 'a.skp', scopeOf(scene)).plates as PlateList;
  const d: SkpDoc = Object.assign(createDoc('a.skp', 1, { scene } as never), { id: ++docs });
  const furn = new FurnView({ changed() {}, show() {}, light() {} }, d, new Keep(Promise.resolve(new Uint8Array(32).fill(docs).buffer), d, localStorage));
  furn.set(list, null);
  await furn.ready();
  const tree = readTree(scene)!;
  const own = furn.aparts.flatMap((a, i) => { const name = tree.definitionNames[tree.definition[a.node]!]!; return /경첩|손잡이/.test(name) ? [{ key: name === '손잡이' ? '00000001' : '00000002', name: [{ file: name }], size: [1, 1, 1], items: [{ unit: 0, own: [i] }] }] : []; });
  const [lit, sets]: [number[][], number[]] = [[], []];
  const view = new HingeView({ goods: () => Promise.resolve({ ready: () => Promise.resolve(true), items: () => own.map((x) => ({ name: x.name, own: x.items[0]!.own })), loads: () => own } as never), overlay: () => null, light: (l) => void lit.push(l), reveal() {}, sets: (row) => void sets.push(row), track() {} }, d, furn);
  const root = document.body.appendChild(document.createElement('div'));
  view.set(list);
  view.open();
  view.render(root);
  await view.ready();
  shut = () => view.set(null);
  const $ = <E extends HTMLElement = HTMLInputElement>(id: string): E => { const x = root.querySelector<E>(`[data-hinge="${id}"]`); if (!x) throw new Error(`없음 ${id}`); return x; };
  const texts = (q: string, at: ParentNode = root): string[] => [...at.querySelectorAll(q)].map((x) => x.textContent!.replaceAll('\u00a0', ' '));
  const set = async (id: string, v: string): Promise<void> => { const x = $(id); x.value = v; x.dispatchEvent(new Event('change')); await view.ready(); };
  const row = (): string => texts('.paint-table tbody tr:not(.paint-open)').join(' / ');
  const cells = (): string[] => texts('.paint-table tbody tr:not(.paint-open) td');
  const dense = (): string => [...root.querySelectorAll<HTMLElement>('[data-hinge^="d-"]')][0]!.dataset.hinge!;
  return { view, root, $, texts, set, row, cells, dense, lit, sets, furn, list };
};

describe('623차: 문의 경첩과 쇼바', () => {
  it('문 앞에 덧댄 몰딩의 재질도 밀도의 칸이 있고, 그것까지 넣어야 무게가 나온다', async () => {
    const a = await open([...SIDE.slice(0, -1), ['몰딩', [530, -50, 640], [10, 30, 300]]]);
    const cells = [...a.root.querySelectorAll<HTMLElement>('[data-hinge^="d-"]')].map((x) => [x.closest('label')!.textContent, x.dataset.hinge!] as const);
    expect(cells.map(([name]) => name)).toEqual(['Oak(kg/m³)', 'White(kg/m³)']);
    await a.set(cells[0]![1], '700');
    expect(a.cells()[1]).toBe('–');
    await a.set(cells[1]![1], '1000');
    // 10.48 + 10 × 30 × 300 × 1000
    expect(a.cells()[1]).toBe('10.57 kg');
  });
  it('밀도를 넣으면 무게와 힘이 나오고, 표를 붙여넣으면 모자란 수와 더 달 자리가 나온다. 인쇄와 CSV도 같다', async () => {
    const a = await open(SIDE);
    expect(a.cells()).toEqual(['596 × 1396', '–', '2', '–', '–']);
    await a.set(a.dense(), '700');
    // 596 × 18 × 1396 × 700 = 10.48 kg. 손잡이는 아직 모른다: 10.48 × 9.80665 × 298 ÷ 1200 = 26 N
    expect(a.cells()).toEqual(['596 × 1396', '10.48 kg', '2', '–', '26 N']);
    await a.set('g-00000001', '1.2');
    expect(a.cells().slice(1, 5)).toEqual(['11.68 kg', '2', '–', '31 N']);
    a.$<HTMLTextAreaElement>('rules-paste').value = '1600\t600\t10\t2\n2000;600;20;3\n읽지 못할 줄';
    a.$('rules-read').click();
    await a.view.ready();
    expect([a.cells()[3], a.texts('.hinge-odd').join(), a.$('rules-paste').value, a.texts('.paint-live [role="status"]').at(-1)]).toEqual(['3개', '표보다 경첩이 적음', '읽지 못할 줄', '더한 줄 2개 · 읽지 못한 줄 1개는 칸에 남겼습니다']);
    await a.set('near', '60');
    a.$('row-0').click();
    const card = a.texts('.hinge-body li');
    expect(card).toEqual(expect.arrayContaining(['아래 끝에서 100 mm, 위 끝에서 96 mm', '더 달 자리: 아래 끝에서 700 mm', '손잡이와 따로 붙는 무게 1.2 kg까지 넣었습니다']));
    expect([a.lit[0]!.length, a.root.querySelectorAll('.hinge-pic rect[stroke-dasharray]').length, a.root.querySelectorAll('.hinge-pic text').length]).toEqual([4, 1, 3]);
    // 따로 붙는 무게는 이 파일의 것이다
    a.$('add').value = '3';
    a.$('add').dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(a.cells()[1]).toBe('14.68 kg'), { interval: 5 });
    expect(a.furn.kept!.hung!.map((x) => x.slice(1))).toEqual([[3, '', 0]]);
    a.$('sets').click();
    expect(a.list.rows[a.sets[0]!]!.names).toEqual(['문']);
    let csv = '';
    vi.stubGlobal('Blob', class { constructor(l: string[]) { csv = l.join(''); } });
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:a.test/x');
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    vi.stubGlobal('print', () => {});
    a.$('csv').click();
    const [head, line] = csv.split('\r\n');
    expect([head!.split(',').length, line]).toEqual([15, expect.stringMatching(/"100, 1300 mm","700 mm".*표보다 경첩이 적음/)]);
    a.$('print').click();
    expect(a.texts('.print-hinges dd', document)).toEqual(expect.arrayContaining(['14.68 kg', '100, 1300 mm', '700 mm', '표보다 경첩이 적음']));
    vi.unstubAllGlobals();
  });
  it('위로 여는 문은 드는 힘과 쇼바의 값을 주고, 고른 쇼바가 표의 폭을 벗어나면 말한다. 표는 브라우저에 남고 이름은 지문으로만 파일에 적는다.', async () => {
    const a = await open(LIFT);
    await a.set(a.dense(), '700');
    // 2.97 kg × 400 = 1,189
    a.$('stay-add').click();
    await a.set('stay-0-name', '가스 80N');
    await a.set('stay-0-lo', '200');
    await a.set('stay-0-hi', '500');
    a.$('row-0').click();
    expect(a.texts('.hinge-body li')).toEqual(expect.arrayContaining(['쇼바의 값 1190 kg·mm = 무게 × 높이 400 mm', '표에서 맞는 것: 가스 80N × 3']));
    a.$<HTMLSelectElement>('pick').selectedIndex = 1;
    a.$('pick').dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(a.texts('.hinge-odd')).toEqual(['문에 비해 너무 약한 쇼바']), { interval: 5 });
    expect([JSON.parse(localStorage.getItem(HINGE_KEY)!).s, a.furn.kept!.hung!.map((x) => x.slice(1))]).toEqual([[['가스 80N', 200, 500, 1]], [[0, expect.stringMatching(/^[0-9a-f]{8}$/), 0]]]);
    await a.set('count', '3');
    await vi.waitFor(() => expect(a.texts('.hinge-odd')).toEqual([]), { interval: 5 });
  });
  it('다른 언어의 화면과 종이에는 부품과 재질의 이름 말고 한국어가 남지 않는다', async () => {
    const path = location.href;
    vi.stubGlobal('print', () => {});
    try {
      for (const lang of ['en', 'de', 'ja', 'zh-CN']) {
        history.replaceState(null, '', `/opencad-skp/${lang}/`);
        document.documentElement.lang = lang;
        const drop = await installLocalization(document.body);
        const a = await open(lang === 'en' ? SIDE : LIFT);
        await a.set(a.dense(), '700');
        a.$('rule-add').click();
        a.$('stay-add').click();
        await a.view.ready();
        a.$('row-0').click();
        a.$('print').click();
        const seen = (): string[] => [...document.body.querySelectorAll('.hinges *, .print-hinges *')].flatMap((x) => [...(x.children.length ? [] : [x.textContent!]), x.getAttribute('aria-label') ?? '']).filter((x) => /[가-힣]/.test(x.replace(/문$|^(?:경첩|손잡이)$|옆판|윗판|밑판/g, '')));
        await vi.waitFor(() => expect(seen()).toEqual([]), { interval: 5 });
        shut!();
        shut = null;
        drop();
        document.body.replaceChildren();
        localStorage.clear();
        resetHinges();
        resetHeavy();
      }
    } finally {
      vi.unstubAllGlobals();
      history.replaceState(null, '', path);
      document.documentElement.lang = 'ko';
    }
  });
});
