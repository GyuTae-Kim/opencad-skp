// @vitest-environment jsdom
/**
 * 622차: 「칠하기」의 화면(src/app/paintview.ts · paintpaper.ts · paintstand.ts)과 거기서 재료비 · 견적의 재질 · 공정 시간으로 가는 것. 폭 600의 장 하나를 지어 손셈과 견준다: 두 옆판은 번호가 같지만 왼쪽에만 선반이 닿는다
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { CostView } from '../../src/app/costview';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { EdgeView } from '../../src/app/edgeview';
import { FurnView } from '../../src/app/furnview';
import { installLocalization } from '../../src/app/i18n';
import { Keep } from '../../src/app/keep';
import { plainText } from '../../src/app/filetext';
import { PaintView } from '../../src/app/paintview';
import { PAINT_KEY, resetPaints } from '../../src/app/paintstore';
import type { PlateLay, PlateList } from '../../src/app/protocol';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { cabinet, suites } from '../suites';

let scene: ReturnType<typeof skpToScene>;
let out: ReturnType<typeof sceneToPlates>;
beforeAll(() => {
  const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  scene = skpToScene(suites([[{ name: '가', boards: cabinet('가', 600, 720, 300) }, [0, 0, 0], I, 1]], 20, '참나무'), { name: '장.skp', outline: true, extras: true, smooth: true, fine: true });
  out = sceneToPlates(scene, '장.skp', { ...openingScope(scene), plates: { label: '{0}', bar: '{0}', guess: false } });
});
let shut: (() => void) | null = null;
afterEach(() => { shut?.(); shut = null; vi.restoreAllMocks(); document.body.replaceChildren(); localStorage.clear(); resetPaints(); });
let docs = 0;
const open = async () => {
  const list = out.plates as PlateList;
  for (const r of list.rows) delete r.no;
  const d: SkpDoc = Object.assign(createDoc('장.skp', 1, { scene } as never), { id: ++docs });
  const root = document.body.appendChild(document.createElement('div'));
  const furn = new FurnView({ changed() {}, show() {}, light() {} }, d, new Keep(Promise.resolve(new Uint8Array(32).fill(9).buffer), d, localStorage));
  furn.set(list, out.prints ?? null);
  await furn.ready();
  const meshes = new Map<string, object>();
  const viewer = { setMesh: (m: { id: string }) => void meshes.set(m.id, m), removeMesh: (id: string) => void meshes.delete(id), setItemVisible() {}, isVisible: () => true, setHiddenRanges() {} };
  const lit: number[][] = [];
  const told = vi.fn();
  const view = new PaintView({ viewer: () => viewer as never, refresh() {}, reveal() {}, goods: () => Promise.resolve(null), layAt: (row, nth): PlateLay | null => out.lays?.[row]?.[nth] ?? null, picks: () => null, light: (own) => void lit.push(own), track() {}, changed: told }, d, furn);
  view.set(list);
  view.render(root);
  await view.ready();
  shut = () => view.set(null);
  const $ = <E extends HTMLElement = HTMLElement>(q: string): E => { const x = root.querySelector<E>(q); if (!x) throw new Error(`없음 ${q}`); return x; };
  const texts = (q: string, at: ParentNode = root): string[] => [...at.querySelectorAll(q)].map((x) => x.textContent!.replaceAll('\u00a0', ' '));
  const tick = (key: string, on = true): void => { const x = $<HTMLInputElement>(`[data-paint="${key}"]`); x.checked = on; x.dispatchEvent(new Event('change')); };
  const type = (key: string, v: string): void => { const x = $<HTMLInputElement>(`[data-paint="${key}"]`); x.value = v; x.dispatchEvent(new Event('change')); };
  const lines = (): string[] => [...root.querySelectorAll('.paint-table tbody tr:not(.paint-open)')].map((r) => texts('th, td', r).join(' | '));
  return { view, d, list, furn, root, $, texts, tick, type, lines, meshes, lit, told };
};

describe('622차: 칠하기', () => {
  it('재질을 고르면 앞 · 뒤 · 옆에서 붙어 가려진 데를 뺀 넓이가 놓인 부품마다 나온다. 도료의 칸을 채우면 양과 살 통이, 부품마다 면을 고치면 그만큼이 나온다', async () => {
    const a = await open();
    expect(a.texts('.paint-live [role="status"]')).toEqual(['칠할 재질을 고르거나, 부품마다 면을 고르면 넓이가 나옵니다.']);
    a.tick('mat-0');
    // 옆판 720 × 500: 밑판과 윗판의 끝 9,000씩, 뒤판의 옆 6 × 684, 왼쪽에는 선반의 끝 460 × 18까지
    const rows = a.lines();
    expect(rows.filter((x) => x.includes('옆판'))).toEqual([expect.stringMatching(/옆판 [12]\/2 \| 1 \| (0\.33 \(0\.03\) \| 0\.36|0\.36 \| 0\.33 \(0\.03\)) \| 0\.044 \| – \| 0\.734$/), expect.stringMatching(/옆판 [12]\/2 \| 1 \| (0\.338 \(0\.022\) \| 0\.36|0\.36 \| 0\.338 \(0\.022\)) \| 0\.044 \| – \| 0\.742$/)]);
    expect(a.texts('.lead-day')).toEqual(['한 번 칠할 넓이: 3.878 m²']);
    expect(a.texts('.paint-live > .hint')).toEqual(expect.arrayContaining([expect.stringMatching(/^다른 부품에 붙어 가려지는 데를 뺐습니다: 0\.11\d m²$/), '눕혀 늘어놓을 자리: 1.891 m². 부품을 두른 네모의 합이고 사이의 틈은 들지 않았습니다.', expect.stringMatching(/^앞과 뒤를 모두 칠해 뒤집는 부품 6개/)]));
    a.$('[data-paint="add"]').click();
    for (const [k, v] of [['name-0', '상도'], ['coats-0', '2'], ['cover-0', '10'], ['loss-0', '20'], ['can-0', '0.5']] as const) a.type(k, v);
    // 3.8778 × 2 ÷ 10 ÷ 0.8 = 0.969 L
    expect(a.texts('.paint-needs li')).toEqual(['상도 · 0.97 L · 0.5 L 통으로 2통']);
    a.type('room', '1');
    expect(a.texts('.paint-live > .hint').filter((x) => x.includes('나눠'))).toEqual([expect.stringMatching(/^한 번 바를 때 4번에 나눠 놓음 · 도료를 모두 2번 바르면 8번 놓음$/)]);
    a.type('loss-0', '백');
    expect([a.$('#paint-error').hidden, a.$('[data-paint="loss-0"]').getAttribute('aria-invalid')]).toEqual([false, 'true']);
    // 뒤판은 칠하지 않고, 선반은 앞만
    const fix = (name: string): string => `fix-${a.list.rows.findIndex((r) => r.names[0]!.endsWith(name))}`;
    const pick = (key: string, v: string): void => { const x = a.$<HTMLSelectElement>(`[data-paint="${key}"]`); x.value = v; x.dispatchEvent(new Event('change')); };
    pick(fix('뒤판'), '0');
    pick(fix('선반'), 'own');
    a.tick(`${fix('선반')}-1`, false);
    a.tick(`${fix('선반')}-2`, false);
    expect([a.lines().some((x) => x.includes('뒤판')), a.lines().find((x) => x.includes('선반'))]).toEqual([false, expect.stringMatching(/\| 0\.222 \| – \| – \(0\.008\) \| – \| 0\.222$/)]);
    a.tick('glue');
    expect(a.texts('.paint-live > .hint')[0]).toMatch(/까지 넣었습니다: /);
    // 기억: 재질은 지문으로만, 도료의 이름은 작업장의 것으로
    await vi.waitFor(() => expect(a.furn.kept?.paint?.rows).toHaveLength(2), { interval: 1 });
    expect([JSON.stringify(a.furn.kept!.paint).includes('참나무'), localStorage.getItem(PAINT_KEY)]).toEqual([false, expect.stringContaining('상도')]);
  });
  it('이름을 누르면 칠할 데와 가릴 데의 그림이 나오고, 3D에는 쪽마다의 색으로 덮는다. 종이와 CSV에 같은 넓이를 적는다', async () => {
    const a = await open();
    a.tick('mat-0');
    const side = [...a.root.querySelectorAll<HTMLElement>('.paint-row')].find((x) => x.textContent!.includes('옆판'))!;
    side.click();
    expect([a.lit.length, a.root.querySelectorAll('.paint-pic svg [fill$="-hatch)"]').length, a.root.querySelectorAll('.paint-key li').length]).toEqual([1, 1, 6]);
    a.$('[data-paint="tint"]').click();
    expect([a.view.standing, a.meshes.size > 0, a.texts('.paint-key').length]).toEqual([true, true, 2]);
    a.$('[data-paint="tint"]').click();
    expect([a.view.standing, a.meshes.size]).toEqual([false, 0]);
    const pages: string[][] = [];
    vi.spyOn(window, 'print').mockImplementation(() => void pages.push([...a.texts('.print-paint tbody tr', document), String(document.querySelectorAll('.print-paint figure svg').length)]));
    a.$('[data-paint="print"]').click();
    expect(pages[0]!.at(-1)).toBe('6');
    expect(pages[0]!.filter((x) => x.includes('옆판'))).toEqual([expect.stringMatching(/0\.734$/), expect.stringMatching(/0\.742$/)]);
    window.dispatchEvent(new Event('afterprint'));
    let csv = '';
    vi.stubGlobal('Blob', class { constructor(l: string[]) { csv = l.join(''); } });
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    a.$('[data-paint="csv"]').click();
    vi.unstubAllGlobals();
    const [head, ...rows] = csv.split('\r\n');
    expect([head!.split(',').length, rows.filter((x) => x.includes('옆판')).map((x) => x.split(',').at(-2))]).toEqual([17, ['0.734', '0.742']]);
  });
  it('살 통은 재료비의 도료 갈래에 통의 값으로 들고, 칠할 넓이는 부품마다 공정 시간으로, 도료의 이름은 견적의 재질로 간다', async () => {
    const a = await open();
    expect(a.view.bought()).toBeNull();
    a.tick('mat-0');
    expect(a.view.bought()!.missing.map(plainText)).toEqual(['도료: 칠할 부품은 골랐지만 도료를 적지 않았습니다. 「칠하기」에서 적으면 셉니다.']);
    a.$('[data-paint="add"]').click();
    for (const [k, v] of [['name-0', '상도'], ['coats-0', '2'], ['cover-0', '10'], ['loss-0', '20'], ['can-0', '0.5']] as const) a.type(k, v);
    const got = a.view.bought()!;
    expect([got.missing, got.lines.map((x) => [plainText(x.say), x.n, x.per, x.group])]).toEqual([[], [['상도 · 0.5 L', 2, 'can', 'paint']]]);
    expect(a.told).toHaveBeenLastCalledWith(got);
    const cost = new CostView({ nest: { usage: () => null } as never, bars: { usage: () => null } as never, goods: () => Promise.resolve(null), paint: () => Promise.resolve(got), track() {}, changed() {} }, a.d, new EdgeView(a.d), { picks: () => null, notice: () => [] }, a.furn);
    cost.set(a.list);
    const el = document.body.appendChild(document.createElement('div'));
    cost.render(el);
    await cost.ready();
    const line = [...el.querySelectorAll('.cost-line')].find((x) => x.textContent!.includes('상도'))!;
    const price = line.querySelector('input')!;
    price.value = '30000';
    price.dispatchEvent(new Event('input'));
    price.dispatchEvent(new Event('change'));
    expect(line.querySelector('.cost-amount')!.textContent).toBe('60,000');
    const areas = [...a.view.areas().values()];
    expect([areas.length, Math.round(areas.reduce((s, x) => s + x.area, 0)), areas.every((x) => x.flip)]).toEqual([6, 3877816, true]);
    expect([plainText(a.view.finishOf([0])!), a.view.finishOf([99])]).toEqual(['상도', null]);
  });
  it('다른 언어의 화면에는 부품과 재질의 이름 말고 한국어가 남지 않는다', async () => {
    const path = location.href;
    try {
      for (const lang of ['en', 'de', 'ja', 'zh-CN']) {
        history.replaceState(null, '', `/opencad-skp/${lang}/`);
        document.documentElement.lang = lang;
        const drop = await installLocalization(document.body);
        const a = await open();
        a.tick('mat-0');
        a.$('[data-paint="add"]').click();
        a.type('coats-0', '2');
        a.type('room', '1');
        a.$('.paint-row').click();
        a.$('[data-paint="tint"]').click();
        const seen = (): string[] => [...a.root.querySelectorAll('*')].flatMap((x) => [...(x.children.length ? [] : [x.textContent!]), x.getAttribute('aria-label') ?? '']).filter((x) => /[가-힣]/.test(x.replace(/가-[가-힣]+판|가-선반|참나무|가$/g, '')));
        await vi.waitFor(() => expect(seen()).toEqual([]), { interval: 5 });
        shut!();
        shut = null;
        drop();
        document.body.replaceChildren();
        localStorage.clear();
        resetPaints();
      }
    } finally {
      history.replaceState(null, '', path);
      document.documentElement.lang = 'ko';
    }
  });
});
