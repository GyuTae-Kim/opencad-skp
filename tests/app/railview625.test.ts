// @vitest-environment jsdom
/**
 * 625차: 「서랍과 레일」의 화면(src/app/railview.ts · railpaper.ts) — 표와 밀도를 넣으면 답이 달라지고, 줄을 펴면 그림과 값이, 인쇄와 CSV에 같은 것이 나온다. 살 레일은 발주 목록(src/app/stockneeds.ts)에 든다. 셈은 tests/rail625.test.ts
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { FurnView } from '../../src/app/furnview';
import { installLocalization } from '../../src/app/i18n';
import { Keep } from '../../src/app/keep';
import { resetHeavy } from '../../src/app/loadstore';
import type { PlateList } from '../../src/app/protocol';
import { RAIL_KEY, resetRails } from '../../src/app/railstore';
import { RailView } from '../../src/app/railview';
import { railNeed } from '../../src/app/stockneeds';
import { sceneToPlates } from '../../src/convert/platesjob';
import { painted, type Scene, scopeOf } from '../finishents';
import type { V } from '../twowriters';

type Part = readonly [name: string, at: V, size: V];
/** 속 폭 464 · 뒤판까지 494인 장에 서랍 둘: 아래는 양쪽 틈 13, 위는 10 */
const PARTS: Part[] = [['옆판', [0, 0, 0], [18, 500, 400]], ['옆판', [482, 0, 0], [18, 500, 400]], ['밑판', [18, 0, 0], [464, 494, 18]], ['윗판', [18, 0, 382], [464, 494, 18]], ['뒤판', [18, 494, 0], [464, 6, 400]],
  ...([[13, 50], [10, 230]] as const).flatMap(([g, z]): Part[] => { const [a, w] = [18 + g, 464 - 2 * g]; return [['통옆', [a, 0, z], [15, 450, 120]], ['통옆', [a + w - 15, 0, z], [15, 450, 120]], ['통앞', [a + 15, 0, z], [w - 30, 15, 120]], ['통뒤', [a + 15, 435, z], [w - 30, 15, 120]], ['통밑', [a, 0, z - 9], [w, 450, 9]], ['앞판', [5, -20, z - 29], [490, 18, 176]]]; })];
let shut: (() => void) | null = null;
let docs = 0;
afterEach(() => { shut?.(); shut = null; vi.restoreAllMocks(); document.body.replaceChildren(); localStorage.clear(); resetRails(); resetHeavy(); });
const open = async () => {
  const scene: Scene = painted(() => 'White', PARTS);
  const list = sceneToPlates(scene, 'a.skp', scopeOf(scene)).plates as PlateList;
  const d: SkpDoc = Object.assign(createDoc('a.skp', 1, { scene } as never), { id: ++docs });
  const furn = new FurnView({ changed() {}, show() {}, light() {} }, d, new Keep(Promise.resolve(new Uint8Array(32).fill(docs).buffer), d, localStorage));
  furn.set(list, null);
  await furn.ready();
  const lit: number[][] = [];
  const bought = vi.fn();
  const view = new RailView({ goods: () => Promise.resolve(null), light: (l) => void lit.push(l), reveal() {}, crossed: () => false, bought, track() {} }, d, furn);
  const root = document.body.appendChild(document.createElement('div'));
  view.set(list);
  view.open();
  view.render(root);
  await view.ready();
  shut = () => view.set(null);
  const $ = <E extends HTMLElement = HTMLInputElement>(id: string): E => { const x = root.querySelector<E>(`[data-rail="${id}"]`); if (!x) throw new Error(`없음 ${id}`); return x; };
  const texts = (q: string, at: ParentNode = root): string[] => [...at.querySelectorAll(q)].map((x) => x.textContent!.replaceAll('\u00a0', ' '));
  const cells = (): string[] => texts('.paint-table tbody tr:not(.paint-open) td');
  /** 넣고, 답이 그렇게 될 때까지 */
  const set = async (id: string, v: string, see: () => unknown, want: unknown): Promise<void> => { const x = await vi.waitFor(() => $(id), { interval: 5 }); x.value = v; x.dispatchEvent(new Event('change')); await vi.waitFor(() => expect(see()).toEqual(want), { interval: 5 }); };
  return { view, root, $, texts, cells, set, lit, bought, furn };
};
const TABLE = 'A\t400\t30\t400\t13\t45\t3\nA;450;25;450;13;45;3\nA\t길다';

describe('625차: 서랍과 레일', () => {
  it('표를 붙여넣으면 맞지 않는 상자부터 말하고, 밀도를 넣으면 무게와 힘이 나온다. 그림과 종이, CSV도 같다', async () => {
    const a = await open();
    expect(a.cells()).toEqual(['444 × 450 × 129', '–', '–', '–', '–', '438 × 450 × 129', '–', '–', '–', '–']);
    a.$<HTMLTextAreaElement>('paste').value = TABLE;
    a.$('read').click();
    await a.view.ready();
    expect([a.texts('.hinge-odd'), a.$('paste').value, a.texts('.paint-live [role="status"]').at(-1), a.cells().slice(0, 5)]).toEqual([['상자가 넓어 레일이 들어가지 않음'], 'A\t길다', '더한 줄 2개 · 읽지 못한 줄 1개는 칸에 남겼습니다', ['444 × 450 × 129', '–', 'A 450 mm', '\u22126', '–']]);
    const dense = a.root.querySelector<HTMLElement>('[data-rail^="d-"]')!.dataset.rail!;
    await a.set('dense', '0.5', () => a.texts('.rail-buy li'), ['A 450 mm · 2조 · 무게를 견주지 않음']);
    // 옆 둘 · 앞뒤 둘 · 밑 · 앞판을 700 kg/m³로, 물건은 414 × 420 × 120을 0.5 kg/L로
    const kg = (w: number): number => (2 * 15 * 450 * 120 + 2 * (w - 30) * 15 * 120 + w * 450 * 9 + 490 * 18 * 176) * 700e-9 + (w - 30) * 420 * 120 * 0.5e-6;
    await a.set(dense, '700', () => a.cells()[1], `${+kg(444).toFixed(1)} kg`);
    expect([a.cells()[4], a.texts('.rail-buy li')]).toEqual([`${((kg(444) * 9.80665) / 2).toFixed(0)} N`, ['A 450 mm · 2조']]);
    // 25 kg보다 무거우면 450은 들어가도 견디지 못한다. 같은 줄의 서랍에만 넣는다
    a.$('row0').click();
    await a.set('kg', '22', () => [a.cells()[2], a.texts('.hinge-odd')], ['들어가는 가장 긴 것 A 450 mm, 견디는 것 A 400 mm', ['표의 하중보다 무거움 · 상자가 넓어 레일이 들어가지 않음']]);
    expect(a.texts('.hinge-body li')).toEqual(expect.arrayContaining(['맞는 상자의 폭 438 mm: 지금보다 6 mm 좁게', '레일이 들어갈 깊이 494 mm, 상자의 뒤에 남는 거리 44 mm', '레일을 그리지 않음', '실은 물건 22 kg']));
    expect([a.lit[0]!.length, a.root.querySelectorAll('.hinge-pic rect[stroke-dasharray]').length, a.furn.kept!.rails!.own.map((x) => x.slice(1))]).toEqual([6, 2, [[22, '']]]);
    let csv = '';
    vi.stubGlobal('Blob', class { constructor(l: string[]) { csv = l.join(''); } });
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:a.test/x');
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    vi.stubGlobal('print', () => {});
    a.$('csv').click();
    const lines = csv.trim().split('\r\n');
    expect([lines.length, lines[1]]).toEqual([5, expect.stringMatching(/22 kg.*10 \/ 10 mm.*표의 하중보다 무거움 · 상자가 넓어/)]);
    a.$('print').click();
    expect(a.texts('.print-hinges dd, .print-hinges li', document)).toEqual(expect.arrayContaining(['22 kg', '438 mm: 지금보다 6 mm 좁게', 'A 400 mm · 1조']));
    vi.unstubAllGlobals();
  });
  it('살 레일을 발주 목록에 넣으면 이 파일에 남고, 답이 달라지면 다시 넣으라고 한다. 표는 브라우저에 남는다', async () => {
    const a = await open();
    a.$<HTMLTextAreaElement>('paste').value = TABLE;
    a.$('read').click();
    await a.view.ready();
    a.$('buy').click();
    await vi.waitFor(() => expect(a.bought).toHaveBeenCalledTimes(1), { interval: 5 });
    expect([a.furn.kept!.rails!.buy, a.$('buy').disabled, JSON.parse(localStorage.getItem(RAIL_KEY)!).r.length]).toEqual([[['A', 450, 2]], true, 2]);
    expect(railNeed('A', 450, 2)).toMatchObject({ kind: 'goods', name: 'A · 450 mm · 한 조', n: 2 });
    a.$('row-1-del').click();
    await vi.waitFor(() => expect(a.texts('.nest-error').at(-1)).toBe('발주 목록에 넣은 것이 지금의 답과 다릅니다. 다시 넣으세요.'), { interval: 5 });
    a.$('unbuy').click();
    await vi.waitFor(() => expect(a.furn.kept?.rails).toBeUndefined(), { interval: 5 });
  });
  it('다른 언어의 화면과 종이에는 부품의 이름 말고 한국어가 남지 않는다', async () => {
    const path = location.href;
    vi.stubGlobal('print', () => {});
    try {
      for (const lang of ['en', 'de', 'ja', 'zh-CN']) {
        history.replaceState(null, '', `/opencad-skp/${lang}/`);
        document.documentElement.lang = lang;
        const drop = await installLocalization(document.body);
        const a = await open();
        a.$<HTMLTextAreaElement>('paste').value = 'A\t450\t1\t450\t13\t45\t3\nB\t450\t1\t450\t13\t45\t3';
        a.$('read').click();
        await a.view.ready();
        a.$('row0').click();
        a.$('kg').value = '30';
        a.$('kg').dispatchEvent(new Event('change'));
        await vi.waitFor(() => expect(a.furn.kept?.rails?.own.length).toBe(1), { interval: 5 });
        await a.view.ready();
        a.$('print').click();
        const seen = (): string[] => [...document.body.querySelectorAll('.rails *, .print-hinges *')].flatMap((x) => [...(x.children.length ? [] : [x.textContent!]), x.getAttribute('aria-label') ?? '']).filter((x) => /[가-힣]/.test(x.replaceAll('앞판', '')));
        await vi.waitFor(() => expect(seen()).toEqual([]), { interval: 5 });
        shut!();
        shut = null;
        drop();
        document.body.replaceChildren();
        localStorage.clear();
        resetRails();
      }
    } finally {
      vi.unstubAllGlobals();
      history.replaceState(null, '', path);
      document.documentElement.lang = 'ko';
    }
  });
});
