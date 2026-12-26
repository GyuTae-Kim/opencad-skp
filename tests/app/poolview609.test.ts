// @vitest-environment jsdom
/**
 * 609차: 「여러 현장 함께 재단」의 화면(src/app/poolview.ts) — 모으고, 같은 판인지 묻고, 앉히고, 작업장에서 표시한 것을 저마다의 파일의 기억으로 옮기고, 이름표와 원판 값, 종이를 현장마다 나눈다.
 * 셈은 tests/pool609.test.ts, SKP를 읽어 모으는 것은 tests/app/apart589.test.ts. 현장은 이 앱이 저장하는 「부품 목록 파일」의 꼴로 지었다
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SkpDoc } from '../../src/app/doc';
import { installLocalization } from '../../src/app/i18n';
import { Keep } from '../../src/app/keep';
import type { Job } from '../../src/app/pool';
import { PoolView, resetPool } from '../../src/app/poolview';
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
afterEach(() => { view.close(); resetPool(); vi.restoreAllMocks(); localStorage.clear(); document.body.replaceChildren(); });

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
    expect(view.costCsv().split('\r\n').slice(1, 4).map((l) => l.replaceAll('"', '').split(',').filter((x) => /^[가-힣\d.]+$/.test(x)))).toEqual([['가', '한강', '2', '2.08', '59090.91'], ['나', '남산', '2', '1.44', '40909.09'], ['가', '한강', '합', '59090.91']]);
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
});
