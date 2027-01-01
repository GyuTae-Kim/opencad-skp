// @vitest-environment jsdom
/**
 * 609차: 「여러 현장 함께 재단」의 화면(src/app/poolview.ts) — 모으고, 같은 판인지 묻고, 앉히고, 작업장에서 표시한 것을 저마다의 파일의 기억으로 옮기고, 이름표와 원판 값, 종이를 현장마다 나눈다.
 * 610차: 가공 도면과 엣지 · 철물 · 가공의 값, 모은 현장의 살 것도. 도면을 지은 표와 견주는 것은 tests/app/apart589.test.ts
 * 셈은 tests/pool609.test.ts, SKP를 읽어 모으는 것은 tests/app/apart589.test.ts. 현장은 이 앱이 저장하는 「부품 목록 파일」의 꼴로 지었다
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SkpDoc } from '../../src/app/doc';
import { installLocalization } from '../../src/app/i18n';
import { Keep } from '../../src/app/keep';
import { type Job, type JobGood, jobFile, readPool } from '../../src/app/pool';
import { PAINT_KEY } from '../../src/app/paintstore';
import { PoolView, resetPool } from '../../src/app/poolview';
import type { PlateLoop } from '../../src/app/protocol';
import { type KeptDone, mergeRedo } from '../../src/app/shopmarks';
import { resetStock } from '../../src/app/stockstore';
import { DEFAULT_UNITS } from '../../src/app/units';

type Part = readonly [no: number, name: string, size: [number, number, number], mat: string, count: number];
const job = (k: number, site: string, parts: readonly Part[]): Job => ({
  id: 1, key: String(k).repeat(64), file: `${site}.skp`, site, sets: 1, unit: 'mm', units: [[1, '장'], [2, '']], tapes: [],
  rows: parts.map(([no, name, size, mat, count]) => ({ no, names: [name], size, mats: mat ? [mat] : [], holes: 0, depths: [], shape: [{ layer: 'OUTLINE', segs: [{ kind: 'line', a: [0, 0], b: [size[0], size[1]] }] }], pieces: Array.from({ length: count }, (_, i) => ({ at: `${no}${i}`, path: (0x10000000 + 65536 * k + 256 * no + i).toString(16), own: '', unit: 1 + (i % 2) })) })),
});
const HAN = job(1, '한강', [[1, '옆판', [1200, 1200, 18], '참나무', 1], [2, '선반', [800, 400, 18], '참나무', 2]]);
const NAM = job(2, '남산', [[1, '문', [1200, 1200, 18], '참나무', 1], [2, '밑판', [600, 500, 18], '참나무 합판', 1]]);
let root: HTMLElement;
let view: PoolView;
const $ = <E extends HTMLElement = HTMLElement>(q: string): E => { const x = document.querySelector<E>(q); if (!x) throw new Error(`없음 ${q}`); return x; };
const texts = (q: string, from: ParentNode = document): string[] => [...from.querySelectorAll(q)].map((x) => x.textContent!.replaceAll('\u00a0', ' '));
const file = (body: unknown): File => ({ name: 'x.json', type: 'application/json', text: () => Promise.resolve(typeof body === 'string' ? body : JSON.stringify(body)) }) as unknown as File;
const parts = (j: Job): File => file({ app: 'opencad-skp', kind: 'parts', v: 1, job: j });
const take = (f: File): Promise<void> => (view as unknown as { take(f: File): Promise<void> }).take(f);
const open = async (): Promise<void> => {
  root = document.body.appendChild(document.createElement('div'));
  view = new PoolView({ show: () => { root.replaceChildren(); view.render(root); }, track() {}, modal() {}, mine: () => Promise.resolve(null), read: () => Promise.resolve({ why: ['못 읽음'] }), marked() {} }, { name: '연 것.skp', units: { ...DEFAULT_UNITS, lengthUnit: 'mm' } } as unknown as SkpDoc);
  await view.open();
  view.render(root);
};
const change = (q: string, v: string | boolean): void => { const x = $<HTMLInputElement>(q); if (typeof v === 'boolean') x.checked = v; else x.value = v; x.dispatchEvent(new Event('change')); };
const seat = async (): Promise<void> => { const was = $('.nest-form'); was.dispatchEvent(new Event('submit', { cancelable: true })); await vi.waitFor(() => { if ($('.nest-form') === was || document.querySelector('.nest-stop')) throw new Error('앉히는 중'); }, { interval: 5 }); };
const marks = async (j: Job): Promise<[number, number][]> => { const k = new Keep(Promise.resolve(Uint8Array.from(j.key.match(/../g)!, (x) => parseInt(x, 16)).buffer), { id: -1, name: j.file }); await k.open(); return (k.mineNow?.done?.list ?? []).map((x) => [x.no, x.mask]); };
afterEach(() => { view.close(); resetPool(); resetStock(); vi.restoreAllMocks(); localStorage.clear(); document.body.replaceChildren(); });

describe('609차: 여러 현장 함께 재단', () => {
  it('두 현장을 모아 앉히고, 물은 판을 고르면 함께 앉힌다. 고른 것은 다음에도 쓴다. 이름표와 배치 CSV에 현장이 있다', async () => {
    // 반 장짜리 셋과 하나: 저마다 앉히면 두 장과 한 장, 함께면 두 장
    const half = (n: number, mat: string, name: string): Part => [1, name, [1200, 1200, 18], mat, n];
    const [HAN, NAM] = [job(1, '한강', [half(3, '참나무', '옆판')]), job(2, '남산', [half(1, '참나무 합판', '문')])];
    await open();
    await take(parts(HAN));
    await take(parts(NAM));
    expect([texts('.pool-site legend'), texts('.pool-said'), $('.pool-same').hasAttribute('open')]).toEqual([['가 한강.skp', '나 남산.skp'], ['남산 · 부품 1개를 모았습니다'], true]);
    await seat();
    const status = (): string => texts('.nest > .cmp-status').at(-1)!;
    expect([status(), texts('.pool-less'), texts('.pool-key li')]).toEqual([expect.stringMatching(/^원판 3장에 부품 4개/), ['현장마다 따로 앉혀도 원판 3장입니다.'], ['가 한강', '나 남산']]);
    const pick = $<HTMLSelectElement>('.pool-same select');
    expect([...pick.options].map((x) => x.text)).toEqual(['따로 앉히기', '가 · 두께 18 mm · 재질 참나무']);
    change('.pool-same select', pick.options[1]!.value);
    await seat();
    expect([status(), texts('.pool-less')]).toEqual([expect.stringMatching(/^원판 2장에 부품 4개/), ['현장마다 따로 앉히면 원판 3장입니다. 함께 앉혀 1장 줄었습니다.']]);
    expect(texts('.nest-parts').join(' ')).toMatch(/가-1\. 옆판 × 1 \(한강\), 나-1\. 문 × 1 \(남산\)/);
    $<HTMLDetailsElement>('.pool > details:last-of-type').open = true;
    $('.pool > details:last-of-type').dispatchEvent(new Event('toggle'));
    expect([$('.label-no').textContent, $('.label-unit').textContent, texts('.label-sum')]).toEqual(['가-1 1/3', '한강 · 가구 1 · 장', [expect.stringMatching(/^이름표 4장/)]]);
    // 다른 날 같은 짝이면 묻지 않는다
    resetPool();
    root.remove();
    await open();
    await take(parts(NAM));
    await take(parts(HAN));
    expect([texts('.pool-same summary'), $<HTMLSelectElement>('.pool-same select').selectedOptions[0]!.text]).toEqual([['같은 판인지 고르기'], expect.stringContaining('참나무 합판')]);
  });
  it('631차: 다른 현장의 45° 토막끼리도 마주 대어 원판을 줄인다. 현장마다 이어 앉히기로 하면 섞지 않고, 따로 앉힌 수도 맞물린 것으로 센다', async () => {
    // 폭 600의 ㄷ자 상판을 두 귀에서 나눈 셋. 마주 대면 1300 + 1700 − 600 + 4√2 = 2405.7로 한 줄이라, 1220 폭의 원판 하나에 두 줄로 든다(629차). 두른 네모로는 세 줄이라 둘이다
    const slanted = (j: Job, rings: [number, number][][]): Job => ({ ...j, rows: j.rows.map((r, k) => ({ ...r, shape: [{ layer: 'OUTLINE', segs: rings[k]!.map((a, i, l) => ({ kind: 'line' as const, a, b: l[(i + 1) % l.length]! })) }] })) });
    const [first, mid, last]: [number, number][][] = [[[0, 0], [700, 0], [1300, 600], [0, 600]], [[600, 0], [1100, 0], [1700, 600], [0, 600]], [[600, 0], [1300, 0], [1300, 600], [0, 600]]];
    const [HAN, NAM] = [slanted(job(1, '한강', [[1, '왼쪽', [1300, 600, 30], '돌', 1], [2, '오른쪽', [1300, 600, 30], '돌', 1]]), [first!, last!]), slanted(job(2, '남산', [[1, '가운데', [1700, 600, 30], '돌', 1]]), [mid!])];
    await open();
    await take(parts(HAN));
    await take(parts(NAM));
    for (const [k, v] of [['length', '2440'], ['width', '1220'], ['kerf', '4'], ['trim', '0']]) { const x = $<HTMLInputElement>(`[data-nest="${k}"]`); x.value = v!; for (const e of ['input', 'change']) x.dispatchEvent(new Event(e, { bubbles: true })); }
    await seat();
    const told = (): string[][] => [texts('.nest-pairs').map((x) => x.replace(/ .*/s, '')), texts('.pool-less')];
    expect(told()).toEqual([['비스듬히'], ['현장마다 따로 앉히면 원판 2장입니다. 함께 앉혀 1장 줄었습니다.']]);
    change('[data-pool="mode"]', '1');
    await seat();
    expect(told()).toEqual([[], ['현장마다 따로 앉혀도 원판 2장입니다.']]);
    // 한 현장에 셋이 다 있으면 따로 앉혀도 맞물린다
    resetPool();
    root.remove();
    await open();
    await take(parts(slanted(job(1, '한강', [[1, '왼쪽', [1300, 600, 30], '돌', 1], [2, '오른쪽', [1300, 600, 30], '돌', 1], [3, '가운데', [1700, 600, 30], '돌', 1]]), [first!, last!, mid!])));
    await take(parts(job(2, '남산', [[1, '쪽', [2000, 1200, 30], '돌', 1]])));
    await seat();
    expect(told()).toEqual([['비스듬히'], ['현장마다 따로 앉혀도 원판 2장입니다.']]);
  });
  it('632차: 똑같이 주는 짝이 여럿이어도, 현장마다 따로의 장수는 그 현장만 모아 앉힌 수의 합이다', async () => {
    const at = (L: number, W: number, a: number, b: number, turned = false): [number, number][] => { const l: [number, number][] = [[a, 0], [L - b, 0], [L, W], [0, W]]; return turned ? l.map(([x, y]) => [L - x, W - y]) : l; };
    const site = (no: number, name: string, rows: [size: [number, number], cuts: [number, number], count: number, turned?: boolean][]): Job => { const j = job(no, name, rows.map(([[L, W], , count], k) => [k + 1, `${name} ${k + 1}`, [L, W, 30], '돌', count])); return { ...j, rows: j.rows.map((r, k) => { const [[L, W], [a, b], , turned] = rows[k]!; return { ...r, shape: [{ layer: 'OUTLINE', segs: at(L, W, a, b, turned).map((p, i, l) => ({ kind: 'line' as const, a: p, b: l[(i + 1) % 4]! })) }] }; }) }; };
    const sites = [site(1, '한강', [[[1340, 570], [570, 0], 2], [[1070, 570], [0, 570], 1, true], [[1890, 570], [0, 0], 2]]), site(2, '남산', [[[1720, 550], [550, 550], 1], [[1260, 570], [570, 0], 2], [[2060, 570], [570, 0], 1]]), site(3, '북촌', [[[1940, 570], [570, 0], 1], [[1310, 550], [550, 550], 1, true], [[1730, 570], [570, 0], 1, true]])];
    const told = async (list: Job[]): Promise<[number, string[]]> => {
      resetPool();
      root.remove();
      await open();
      for (const j of list) await take(parts(j));
      change('[data-pool="rush-1"]', true);
      for (const [k, v] of [['length', '3050'], ['width', '1300'], ['kerf', '0'], ['trim', '0']]) { const x = $<HTMLInputElement>(`[data-nest="${k}"]`); x.value = v!; for (const e of ['input', 'change']) x.dispatchEvent(new Event(e, { bubbles: true })); }
      await seat();
      return [Number(/원판 (\d+)장에/.exec(document.querySelector('.nest')!.textContent!)![1]), texts('.pool-less')];
    };
    const own: number[] = [];
    for (const j of sites) own.push((await told([j]))[0]);
    expect([own, await told(sites)]).toEqual([[2, 1, 1], [4, ['현장마다 따로 앉혀도 원판 4장입니다.']]]);
  });
  it('작업장에서 자른 것은 그 현장의 파일에 이어지고, 현장을 빼도 자른 원판은 그대로다. 저장한 모음을 다른 기기에서 열어도 같다', async () => {
    await open();
    await take(parts(HAN));
    await take(parts(NAM));
    change('[data-pool="rush-2"]', true);
    await seat();
    $('[data-pool="shop"]').click();
    await vi.waitFor(() => $('.shop-pieces'), { interval: 5 });
    // 급한 현장이 앞 장에 있다
    expect([$('#shop-title').textContent, texts('.shop-tab'), $('.shop-piece b').textContent]).toEqual(['여러 현장의 작업장', ['원판', '부품', '현장'], '나-1']);
    $('.shop-piece').click();
    expect([await marks(NAM), await marks(HAN)]).toEqual([[[1, 1]], []]);
    const find = $<HTMLInputElement>('#shop-no');
    find.value = '나-9';
    find.closest('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    expect($('#shop-error').hidden).toBe(false);
    find.value = '가-2 (1/2)';
    find.closest('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    expect([$('.shop-head h3').textContent, $('.shop-draw .draw-size').textContent, document.querySelector('.shop-3d')]).toEqual(['가-2번 · 선반', '한강 · 가구 1, 2 · 800 × 400 × 18 mm', null]);
    $('.shop-close').click();
    let saved = '';
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: (b: Blob) => { const r = new FileReader(); r.onload = () => (saved = r.result as string); r.readAsText(b); return 'blob:a'; }, revokeObjectURL: () => undefined }));
    $('[data-pool="save"]').click();
    await vi.waitFor(() => expect(saved).toContain('"kind":"pool"'), { interval: 5 });
    vi.unstubAllGlobals();
    localStorage.clear();
    resetPool();
    root.remove();
    await open();
    await take(file(saved));
    expect([texts('.pool-site legend').length, await marks(NAM), texts('.nest-held').length]).toEqual([2, [[1, 1]], 1]);
    $('[data-pool="drop-2"]').click();
    expect(texts('.pool-said')).toEqual(['남산: 뺐습니다 · 이미 자른 원판은 그대로입니다']);
    $('[data-pool="undo"]').click();
    expect([texts('.pool-site legend').length, document.querySelector('[data-pool="undo"]')]).toEqual([2, null]);
    $('[data-pool="drop-2"]').click();
    await seat();
    expect([texts('.pool-site legend'), await marks(NAM), texts('.nest-gone'), texts('.pool-key li')]).toEqual([['가 한강.skp'], [[1, 1]], ['나-1'], ['가 한강', '나 남산']]);
  });
  it('원판 값은 부품의 넓이로 나누고 더하면 모두의 값이다. 고친 파일로 보이면 묻고, 잘못 넣은 벌 수와 남의 파일은 까닭을 말한다', async () => {
    await open();
    await take(parts(HAN));
    await take(parts({ ...NAM, rows: [NAM.rows[0]!] }));
    await seat();
    const cost = $('[data-pool="fold-cost"]').parentElement as HTMLDetailsElement;
    cost.open = true;
    cost.dispatchEvent(new Event('toggle'));
    change('[data-pool="price-0"]', '50,000');
    // 두 장 100,000: 한강 1.44 + 0.64, 남산 1.44 (모두 3.52 m²)
    expect(texts('.cost-units li')).toEqual(['가 · 한강 · 59,090.91', '나 · 남산 · 40,909.09', '모두 100,000']);
    // 첫 줄은 넣지 않은 것: 이 두 현장은 철물을 담지 않은 앞의 모음이다
    expect(view.costCsv().split('\r\n').slice(1, 5).map((l) => l.replaceAll('"', '').split(',').filter(Boolean))).toEqual([['넣지 않은 것', '철물을 담지 않은 현장입니다. 그 파일을 다시 더하면 셉니다: 한강', ' 남산'], ['가', '한강', '원판', '두께 18 mm · 재질 참나무 · 2440 × 1220 mm', '1.1818', '2', '장', '2.08', '59090.91'], ['나', '남산', '원판', '두께 18 mm · 재질 참나무 · 2440 × 1220 mm', '0.8182', '2', '장', '1.44', '40909.09'], ['가', '한강', '합', '59090.91']]);
    change('[data-pool="sets-1"]', '0');
    expect([$('.nest-error[role="alert"]').textContent, (document.activeElement as HTMLElement).dataset.pool]).toEqual(['벌 수는 1 이상의 정수로 넣으세요.', 'sets-1']);
    change('[data-pool="sets-1"]', '2');
    expect(texts('.pool-site > .hint')[0]).toBe('앉힐 부품 6개');
    await take(file('{"app":"opencad-skp","kind":"work"}'));
    expect($('.nest-error[role="alert"]').textContent).toBe('부품 목록이나 모음을 저장한 파일이 아닙니다.');
    const next: Job = { ...HAN, key: '9'.repeat(64), file: '한강 고침.skp', rows: [HAN.rows[0]!, { ...HAN.rows[1]!, no: 3, size: [810, 400, 18] }] };
    await take(parts(next));
    expect(texts('.pool-ask p')).toEqual(['한강 고침.skp: 이미 모은 현장 「한강」의 고친 파일로 보입니다. 바꾸면 이미 자른 원판은 그대로 두고 달라진 부품만 새로 앉힙니다.']);
    $('[data-pool="swap"]').click();
    expect([texts('.pool-site legend'), texts('.pool-site > .hint')[0]]).toEqual([['가 한강 고침.skp', '나 남산.skp'], '앉힐 부품 6개']);
  });
  it('610차: 구멍의 자리를 담아 와 작업장 화면에 그리고, 엣지와 철물과 가공의 값도 현장마다 나눈다. 저장한 파일로도 같고, 어긋난 자리는 윤곽만 그린다', async () => {
    // 옆판 둘(18 mm 판, 앞 변에 엣지 1.2 m, 지름 5 구멍 둘)과 경첩 넷이 든 장을 두 벌, 엣지 없는 문과 경첩 하나
    const hole = (x: number): PlateLoop => ({ layer: 'POCKET_12', segs: [{ kind: 'circle', c: [x, 50], r: 2.5 }] });
    const outline: PlateLoop = { layer: 'OUTLINE', segs: ([[0, 0], [1200, 0], [1200, 590], [0, 590]] as [number, number][]).map((a, i, l) => ({ kind: 'line', a, b: l[(i + 1) % 4]! })) };
    const hinge = (n: number): JobGood => ({ mark: 'aaaaaaaa', name: '경첩', size: [100, 35, 12], mats: [], n });
    const [one, two] = [job(1, '한강', [[1, '옆판', [1200, 590, 18], '참나무', 2]]), job(2, '남산', [[1, '문', [1200, 590, 18], '참나무', 1]])];
    const HAN: Job = { ...one, sets: 2, tapes: [['EDGE_1', '흰색', 0.45]], goods: [hinge(4)], rows: [{ ...one.rows[0]!, shape: [outline, hole(100), hole(300)], draw: { mills: [100, 300].map((_, i) => ({ kind: 'pocket', d: 5, depth: 12, on: i + 1 })) }, sums: [['hole', 2], ['contour', 3600]], rims: [{ mat: '흰색', len: 1200, all: 2400, spans: [] }], work: true }] };
    await open();
    await take(parts(HAN));
    await take(parts({ ...two, bars: 3, goods: [hinge(1)] }));
    change('[data-pool="sets-1"]', '2');
    await seat();
    $('[data-pool="shop"]').click();
    await vi.waitFor(() => $('.shop-pieces'), { interval: 5 });
    const card = (no: string): string[] => { const find = $<HTMLInputElement>('#shop-no'); find.value = no; find.closest('form')!.dispatchEvent(new Event('submit', { cancelable: true })); return texts('.shop-draw .draw-seats li, .shop-draw .draw-name, .shop-draw .draw-fig + p, .shop-draw .draw-how').slice(0, 3); };
    expect([card('가-1'), document.querySelectorAll('.shop-draw svg circle, .shop-draw svg path').length > 3]).toEqual([['가-1 옆판 · 부품 4개', 'A1 X 100 · Y 50', 'A2 X 300 · Y 50'], true]);
    $('.shop-close').click();
    const cost = $('[data-pool="fold-cost"]').parentElement as HTMLDetailsElement;
    cost.open = true;
    cost.dispatchEvent(new Event('toggle'));
    // 엣지 1.2 × 2 × 2 = 4.8 m, 경첩 4 × 2 + 1, 구멍 2 × 4, 윤곽 3.6 × 4 = 14.4 m
    expect(texts('.pool .cost-name').filter((x) => !x.startsWith('두께') && !x.startsWith('원판'))).toEqual(['흰색 · 4.80 m', '경첩 · 100 × 35 × 12 mm · 9개', '구멍 뚫기 · 8개', '윤곽을 도는 길이 · 14.40 m']);
    const price = (name: string, v: string): void => { const li = [...document.querySelectorAll<HTMLElement>('.pool .cost-line')].find((x) => x.textContent!.startsWith(name))!; const x = li.querySelector('input')!; x.value = v; x.dispatchEvent(new Event('change')); };
    ([['두께', '60000'], ['흰색', '1000'], ['경첩', '900'], ['구멍', '100']] as const).forEach(([a, b]) => price(a, b));
    // 원판 둘을 4 : 1로: 96,000 · 24,000
    expect([texts('.cost-units li').map((x) => x.replace(/ +/g, ' ')), texts('.pool details .hint').filter((x) => x.startsWith('각재'))]).toEqual([['가 · 한강 · 108,800 원판 96,000 엣지 4,800 철물 7,200 가공 800', '나 · 남산 · 24,900 원판 24,000 철물 900', '모두 133,700'], ['각재를 담지 않은 현장입니다. 그 파일을 다시 더하면 셉니다: 남산']]);
    const stock = $('[data-pool="fold-stock"]').parentElement as HTMLDetailsElement;
    stock.open = true;
    stock.dispatchEvent(new Event('toggle'));
    expect([texts('.stock-buy strong'), texts('.stock .hint').filter((x) => x.startsWith('현장마다')), $<HTMLInputElement>('[data-stock="site"]').value]).toEqual([['살 것 2장', '살 것 4.8 m', '살 것 9개'], ['현장마다: 가 1.6장 · 나 0.4장', '현장마다: 가 4.8 m', '현장마다: 가 8개 · 나 1개'], '여러 현장: 한강 + 남산']);
    // 든 현장의 이름으로 적으면 그 파일에서 적은 것과 섞인다. 장부에 적은 다음에는 현장을 빼도 이름이 그대로다
    const named = async (v: string): Promise<string> => { const x = $<HTMLInputElement>('[data-stock="site"]'); x.value = v; x.dispatchEvent(new Event('change')); await vi.waitFor(() => { if (x.isConnected) throw new Error('다시 그리는 중'); }, { interval: 1 }); return $('.stock .nest-error').textContent!; };
    expect(await named('남산')).toBe('모은 현장과 다른 이름을 넣으세요.');
    $('[data-stock^="buy-board"]').click();
    $('[data-pool="drop-2"]').click();
    expect([$<HTMLInputElement>('[data-stock="site"]').value, (JSON.parse(localStorage.getItem('opencad-skp.stock')!) as { m: string[][] }).m.at(-1)![3]]).toEqual(['여러 현장: 한강 + 남산', '여러 현장: 한강 + 남산']);
    // 남의 파일: 자리가 수가 아니면 받지 않고, 없는 고리를 가리키면 윤곽만 그린다
    const odd = (on: unknown): Job => ({ ...HAN, key: '7'.repeat(64), rows: [{ ...HAN.rows[0]!, draw: { mills: [{ kind: 'pocket', d: 5, depth: 12, on: on as number }] } }] });
    const read = (x: Job): unknown => { const got = readPool(jobFile(x)); return got && got !== 'new' && 'job' in got && got.job.rows[0]!.draw; };
    expect([read(HAN), read(odd('<img onerror=1>'))]).toEqual([HAN.rows[0]!.draw, undefined]);
  });
  it('623차: 칠할 넓이를 담은 현장은 넓이를 보이고, 도료의 통과 값을 넓이대로 나눈다', async () => {
    const coated = (j: Job, mm2: number): Job => ({ ...j, rows: j.rows.map((r, i) => ({ ...r, pieces: r.pieces.map((p, k) => ({ ...p, ...(i || k ? {} : { coat: mm2 }) })) })) });
    localStorage.setItem(PAINT_KEY, JSON.stringify({ v: 1, l: [['상도', 2, 10, 20, 1]], r: null }));
    await open();
    await take(parts(coated(HAN, 9e6)));
    await take(parts(coated(NAM, 3e6)));
    expect(texts('.pool-site > p').map((s) => s.split(' · ').at(-1))).toEqual(['칠할 넓이 9 m²', '칠할 넓이 3 m²']);
    await seat();
    const cost = $('[data-pool="fold-cost"]').parentElement as HTMLDetailsElement;
    cost.open = true;
    cost.dispatchEvent(new Event('toggle'));
    // 12 m² × 2 ÷ 10 ÷ 0.8 = 3 L: 1 L 통 셋
    expect(texts('.pool .cost-name')).toContain('상도 · 1 L · 3통');
    const li = [...document.querySelectorAll<HTMLElement>('.pool .cost-line')].find((x) => x.textContent!.startsWith('상도'))!;
    const x = li.querySelector('input')!;
    x.value = '4000';
    x.dispatchEvent(new Event('change'));
    expect(texts('.cost-units li').slice(0, 3)).toEqual(['가 · 한강 · 9,000', '나 · 남산 · 3,000', '모두 12,000']);
    expect(view.costCsv().replaceAll('"', '')).toMatch(/나,남산,도료,상도 · 1 L,0\.75,3,통,3,3000/);
  });
  it('627차: 모은 현장의 가구마다 확인한 답을 한 표로 보이고, 담지 않은 현장을 말한다', async () => {
    const cells = Array.from({ length: 8 }, (_, k): [number, number, 0 | 1] => (k ? (k === 1 ? [0, 1, 1] : [0, 0, k === 2 ? 0 : 1]) : [2, 3, 1]));
    await open();
    await take(parts({ ...HAN, survey: [[1, cells], [-1, cells]] }));
    await take(parts(NAM));
    const fold = $('[data-pool="fold-survey"]').parentElement as HTMLDetailsElement;
    fold.open = true;
    fold.dispatchEvent(new Event('toggle'));
    expect(texts('tbody tr', fold).map((s) => s.replace(/[\u2066-\u2069]/g, ''))).toEqual(['한강 · 가구 1 · 장●2 ?3?1–✓✓✓✓✓––––', '한강 · 어느 가구에도 들지 않은 부품●2 ?3?1–✓✓✓✓✓––––']);
    expect([[...fold.querySelectorAll('tbody tr:first-child td span')].slice(0, 3).map((x) => x.getAttribute('aria-label')), texts('p', fold).at(-1)!.replace(/[\u2066-\u2069]/g, '')]).toEqual([['살필 것 2가지 · 보지 않은 것 3가지', '보지 않은 것 1가지', '해당 없음'], expect.stringMatching(/: 남산$/)]);
  });
  it('622차: 모은 작업장에서도 한 장만 다시 만든다. 판은 원판에서, 각재는 원재에서 고르고 엣지는 살 것에 더 든다. 다른 기기의 모음과 합쳐도 뺀 기록은 되살아나지 않는다', async () => {
    const [HAN, NAM] = [job(1, '한강', [[1, '옆판', [800, 400, 18], '참나무', 2], [3, '다리', [1700, 40, 40], '미송', 1]]), job(2, '남산', [[1, '문', [600, 400, 18], '참나무', 1]])];
    HAN.rows[1]!.bar = true;
    HAN.tapes = [['EDGE_1', '흰 테이프', 0]];
    HAN.rows[0]!.rims = [{ mat: '흰 테이프', len: 1200, all: 2400, spans: [] }];
    HAN.goods = NAM.goods = [];
    await open();
    await take(parts(HAN));
    await take(parts(NAM));
    await seat();
    $('.bar-form').dispatchEvent(new Event('submit', { cancelable: true }));
    const pool = () => ((view as unknown as { shop: { furn: { marked(): Pick<KeptDone, 'redo' | 'unredo'> & { laid?: { sheets: { no: number; spots: { gone?: string }[] }[]; bars?: { no: number; hand?: string; spots: { gone?: string; dx: number }[] }[] } } } } }).shop.furn.marked());
    const again = async (no: string): Promise<void> => {
      $<HTMLInputElement>('.shop-input').value = no;
      $('.shop-find').dispatchEvent(new Event('submit', { cancelable: true }));
      $('.shop-redo-go').click();
      await vi.waitFor(() => { if (!document.querySelector('.shop-redo [data-redo="go"]')) throw new Error('여는 중'); }, { interval: 1 });
      $('[data-redo="why-1"]').click();
    };
    $('[data-pool="shop"]').click();
    await vi.waitFor(() => $('.shop-tab'), { interval: 5 });
    await again('가-1 (2/2)');
    expect(texts('.shop-redo .shop-piece > span > span')).toEqual(['새 원판 · 2440 × 1220 mm']);
    $('[data-redo="go"]').click();
    expect([pool().redo!.map((x) => [x.no % 1e6, x.sheet, x.from]), pool().laid!.sheets.map((x) => x.spots.map((s) => s.gone ?? ''))]).toEqual([[[1, 2, 0]], [expect.arrayContaining(['bad']), ['']]]);
    $('.shop-undo').click();
    // 되돌리면 화면의 배치도 앞의 것이다: 새 장과 못 쓰는 자리가 남지 않는다
    expect((view as unknown as { nest: { boardsOf(): { sheets: { pieces: unknown[] }[] } } }).nest.boardsOf().sheets.map((x) => x.pieces.length)).toEqual([3]);
    await again('가-1 (2/2)');
    $('[data-redo="go"]').click();
    // 작업 종이도 모은 판에서 낸다
    const paper = (): (string | number)[] => { const p = vi.fn(); window.print = p; $('[data-redo="print"]').click(); const out = [p.mock.calls.length, ...texts('.print-redo h1')]; window.dispatchEvent(new Event('afterprint')); return out; };
    expect(paper()).toEqual([1, '다시 만들기: 가-1번 2/2 · 옆판']);
    await again('가-3 (1/1)');
    expect([texts('.shop-redo .shop-piece > span > span'), texts('.shop-redo h4'), texts('.redo-pic text')]).toEqual([['새 원재 · 3600 mm'], ['까닭', '어디에서 자를까요'], ['가-3 · 다시']]);
    $('[data-redo="go"]').click();
    expect(paper()).toEqual([1, '다시 만들기: 가-3번 1/1 · 다리']);
    expect(pool().laid!.bars!.map((x) => [x.no, x.hand ?? '', x.spots.map((s) => [s.gone ?? '', s.dx])])).toEqual([[1, '', [['bad', 1700]]], [2, 'on', [['', 1700]]]]);
    const other = JSON.parse(JSON.stringify(pool())) as object;
    $('.shop-close').click();
    const stock = $('[data-pool="fold-stock"]').parentElement as HTMLDetailsElement;
    stock.open = true;
    stock.dispatchEvent(new Event('toggle'));
    // 엣지: 두 장의 2,400에 다시 만든 한 장의 1,200
    expect(texts('.stock-line').filter((x) => x.includes('흰 테이프')).map((x) => /3\.6|3,600/.test(x))).toEqual([true]);
    const [first] = texts('.shop-redo-list li');
    expect(first).toMatch(/가-3번 1\/1 · 잘못 자름 · 2번 원재/);
    $('[data-redo-row^="drop"]').click();
    expect(mergeRedo(pool(), other).redo!.map((x) => x.no % 1e6)).toEqual([1]);
  });
  it('611차: 각재도 한 원재에서 자르고 재료비와 살 것에 넣는다. 칠하지 않은 각재는 섞지 않고, 가공 도면은 현장을 골라 한 번에 인쇄한다', async () => {
    const outline = (l: number, w: number): PlateLoop => ({ layer: 'OUTLINE', segs: ([[0, 0], [l, 0], [l, w], [0, w]] as [number, number][]).map((a, i, p) => ({ kind: 'line', a, b: p[(i + 1) % 4]! })) });
    const bar = (no: number, long: number, count: number, mat = '미송'): Job['rows'][number] => ({ ...job(1, 'x', [[no, '다리', [long, 40, 40], mat, count]]).rows[0]!, bar: true, shape: [outline(long, 40)], work: true, draw: { works: [{ face: 4, kind: 'hole', at: [100, 20], d: 8, depth: 12 }] } });
    const own = (j: Job, rows: Job['rows']): Job => ({ ...j, goods: [], rows: [...j.rows.map((r) => ({ ...r, draw: {} })), ...rows.map((r) => ({ ...r, pieces: r.pieces.map((p) => ({ ...p, at: `${j.key[0]}b${p.at}` })) }))] });
    await open();
    await take(parts(own(HAN, [bar(3, 1700, 1), bar(4, 700, 1, '')])));
    await take(parts(own(NAM, [bar(3, 1800, 1), bar(4, 700, 1, '')])));
    expect([texts('.pool-said'), texts('.pool-site > .hint')[1], JSON.parse(jobFile(own(HAN, [bar(3, 1700, 1)]))) as unknown]).toEqual([['남산 · 부품 2개를 모았습니다 · 각재 2개를 모았습니다'], '앉힐 부품 2개 · 원재에서 자를 각재 2개', expect.objectContaining({ v: 2 })]);
    await seat();
    $('.bar-form').dispatchEvent(new Event('submit', { cancelable: true }));
    // 1700 + 1800이 3600 하나에, 칠하지 않은 둘은 저마다 하나씩
    expect([texts('.bar-sum'), texts('.bars .nest-sheets li p').map((x) => x.replace(/, 남는.*/, ''))]).toEqual([['원재 3개에서 각재 4개'], ['가-4. 다리 × 1 (한강)', '나-4. 다리 × 1 (남산)', '나-3. 다리 × 1 (남산), 가-3. 다리 × 1 (한강)']]);
    const cost = $('[data-pool="fold-cost"]').parentElement as HTMLDetailsElement;
    cost.open = true;
    cost.dispatchEvent(new Event('toggle'));
    const line = [...document.querySelectorAll<HTMLElement>('.pool .cost-line')].find((x) => x.textContent!.includes('미송'))!.querySelector('input')!;
    line.value = '3500';
    line.dispatchEvent(new Event('change'));
    expect(texts('.cost-units li')).toEqual(['가 · 한강 · 1,700', '나 · 남산 · 1,800', '모두 3,500', expect.stringMatching(/^다 된 합이 아닙니다/)]);
    const stock = $('[data-pool="fold-stock"]').parentElement as HTMLDetailsElement;
    stock.open = true;
    stock.dispatchEvent(new Event('toggle'));
    expect(texts('.stock-line').filter((x) => x.includes('40 × 40')).map((x) => /살 것 \d+개/.exec(x)?.[0])).toEqual(['살 것 2개', '살 것 1개']);
    // 작업장에서 원재의 각재를 자르면 그 파일에도 이어진다
    $('[data-pool="shop"]').click();
    await vi.waitFor(() => $('.shop-tab'), { interval: 5 });
    [...document.querySelectorAll<HTMLElement>('.shop-tab')].find((x) => x.textContent === '원재')!.click();
    $('.shop-piece').click();
    expect([await marks(HAN), await marks(NAM)]).toEqual([[[4, 1]], []]);
    $('.shop-close').click();
    const pages: string[][] = [];
    vi.spyOn(window, 'print').mockImplementation(() => void pages.push(texts('.print-draws .draw-name', document).map((x, i) => `${x} | ${texts('.print-draws .draw-doc', document)[i]!.split(' · ').slice(0, 2).join(' · ')}`)));
    const draws = $('[data-pool="fold-draws"]').parentElement as HTMLDetailsElement;
    draws.open = true;
    draws.dispatchEvent(new Event('toggle'));
    const ask = (rows: string): void => { const x = $<HTMLInputElement>('[data-draw="rows"]'); x.value = rows; x.dispatchEvent(new Event('input')); $('.draw-form').dispatchEvent(new Event('submit', { cancelable: true })); window.dispatchEvent(new Event('afterprint')); };
    ask('나');
    ask('가-3, 나-1~2');
    ask('3');
    expect([pages, $('#pool-draw-error').hidden]).toEqual([[['나-1 문 · 부품 1개 | 남산 · 가구 1', '나-2 밑판 · 부품 1개 | 남산 · 가구 1', '나-3 다리 · 부품 1개 | 남산 · 가구 1', '나-4 다리 · 부품 1개 | 남산 · 가구 1'], ['나-1 문 · 부품 1개 | 남산 · 가구 1', '나-2 밑판 · 부품 1개 | 남산 · 가구 1', '가-3 다리 · 부품 1개 | 한강 · 가구 1']], false]);
  });
  it('네 언어의 화면과 종이에 한국어가 남지 않는다. 고치던 칸은 글을 옮긴 뒤에 밀어 보인다(옮긴 글이 길어 칸이 밀려난다)', async () => {
    const was = location.pathname + location.search;
    const bare = (x: string): string => x.replace(/한강|남산|옆판|선반|문|밑판|참나무|합판|장|연 것|한국어/g, '');
    const korean: string[] = [];
    const proto = Element.prototype as { scrollIntoView?: () => void };
    const had = proto.scrollIntoView;
    const seen: string[] = [];
    proto.scrollIntoView = () => void seen.push($('[data-pool="mine"]').textContent!);
    try {
      for (const lang of ['en', 'de', 'ja', 'zh-CN'] as const) {
        history.replaceState(null, '', `/opencad-skp/${lang}/`);
        const dispose = await installLocalization(document.body);
        await open();
        await take(parts(HAN));
        await take(parts(NAM));
        await vi.waitFor(() => expect(seen).toHaveLength(2), { interval: 5 });
        for (const x of seen.splice(0)) if (/[가-힣]/.test(bare(x))) korean.push(`${lang} 밀 때: ${x}`);
        await seat();
        for (const el of document.querySelectorAll<HTMLDetailsElement>('.pool > details')) { el.open = true; el.dispatchEvent(new Event('toggle')); }
        let page = '';
        vi.spyOn(window, 'print').mockImplementation(() => { page = document.querySelector('.print-sheet')!.textContent!; });
        $('[data-pool="print"]').click();
        await vi.waitFor(() => expect(page).not.toBe(''), { interval: 5 });
        window.dispatchEvent(new Event('afterprint'));
        const left = (x: string): string[] => bare(x).match(/[^.·:]*[가-힣][^.·:]*/g) ?? [];
        await vi.waitFor(() => expect(left(root.textContent!)).toEqual([]), { interval: 5, timeout: 1_500 }).catch(() => korean.push(`${lang}: ${left(root.textContent!).slice(0, 6).join(' | ')}`));
        if (left(page).length) korean.push(`${lang} 종이: ${left(page).slice(0, 6).join(' | ')}`);
        view.close();
        dispose();
        resetPool();
        document.body.replaceChildren();
        localStorage.clear();
        seen.length = 0;
      }
    } finally {
      if (had) proto.scrollIntoView = had;
      else delete proto.scrollIntoView;
      history.replaceState(null, '', was);
    }
    expect(korean).toEqual([]);
  });
  it('616차: 무늬 묶음을 모은 채 묶고 고친다. 고친 것은 그 파일의 기억에 이어지고, 거기서 다시 고치면 따라온다. 다른 현장의 부품은 묶지 않고, 앞에 모은 것은 그렇다고 말한다', async () => {
    // 앞의 시험이 바꾼 언어를 되돌린다: 현장의 글자가 언어를 따른다
    document.documentElement.lang = 'ko';
    const doors = (k: number, site: string): Job => { const j = job(k, site, [[1, '문', [700, 400, 18], '참나무', 2]]); return { ...j, fronts: [0, 1].map((nth) => ({ id: `0000000${nth}`, row: 0, nth, unit: 1, plane: 0, at: [403 * nth, 0] as [number, number], way: 1 as const, seen: true, lead: true as const })) }; };
    await open();
    const [HAN, NAM] = [doors(1, '한강'), doors(2, '남산')];
    await take(parts(HAN));
    await take(parts(NAM));
    await take(parts(job(3, '옛것', [[1, '판', [700, 400, 18], '참나무', 1]])));
    const fold = (): void => { const el = $<HTMLDetailsElement>('.nest-match'); if (!el.open) { el.open = true; el.dispatchEvent(new Event('toggle')); } };
    fold();
    const at = (id: string): HTMLInputElement => $<HTMLInputElement>(`[data-match="${id}"]`);
    expect([texts('[data-pool="match-site"] option'), texts('.match-offer .match-name'), texts('.nest-match .hint').some((x) => x.endsWith('다시 더하면 묶을 수 있습니다: 옛것'))]).toEqual([['가 · 한강', '나 · 남산'], ['부품 번호 가-1, 가-1 · 가구 1'], true]);
    at('offer-0').click();
    const kept = async (j: Job): Promise<unknown> => { const k = new Keep(Promise.resolve(Uint8Array.from(j.key.match(/../g)!, (x) => parseInt(x, 16)).buffer), { id: -1, name: j.file }); await k.open(); return k.mineNow?.match?.map((x) => [x.ids, x.join]); };
    expect([await kept(HAN), texts('[data-pool="match-site"] option')[0]]).toEqual([[[['00000000', '00000001'], 'gap']], '가 · 한강 · 묶음 1개']);
    at('add-0').value = '나-1';
    at('plus-0').click();
    expect(texts('.match-group .nest-error')).toEqual(['나-1번: 다른 현장의 부품입니다. 묶음은 한 현장 안에서만 만듭니다.']);
    await seat();
    expect(texts('.nest-run')).toEqual(['무늬 가·A: 1/2 → 가-1번, 2/2 → 가-1번']);
    // 그 파일에서 다시 고친 것은 모음을 다시 열면 따라온다
    const k = new Keep(Promise.resolve(Uint8Array.from(HAN.key.match(/../g)!, (x) => parseInt(x, 16)).buffer), { id: -1, name: HAN.file });
    await k.open();
    k.put({ ...k.mineNow!, match: [{ ids: ['00000000', '00000001'], grain: 'h', join: 'kerf', line: '', gap: 0 }] });
    await view.open();
    root.replaceChildren();
    view.render(root);
    expect([at('join-0').value, at('grain-0').value]).toEqual(['kerf', 'h']);
  });
});
