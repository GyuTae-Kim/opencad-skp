// @vitest-environment jsdom
/**
 * 620차: 「공정 시간과 납기」의 화면(src/app/leadview.ts) — 모은 현장으로 띄운다(파일 하나도 같은 조각이다). 칸 · 답 · 할 일 · 표를 내는 것과, 다른 기기의 모음에서 표시를 합치는 단추. 셈은 tests/lead620.test.ts
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { dayOf } from '../../src/app/leadjob';
import { LEAD_KEY, resetLead } from '../../src/app/leadstore';
import { type Job, jobFile, readPool } from '../../src/app/pool';
import { PoolView, resetPool } from '../../src/app/poolview';
import { DEFAULT_UNITS } from '../../src/app/units';

const job = (k: number, site: string, n: number): Job => ({
  id: 1, key: String(k).repeat(64), file: `${site}.skp`, site, sets: 1, unit: 'mm', units: [[1, '책장'], [2, '']], tapes: [],
  rows: [{ no: 5, names: ['옆판'], size: [900, 300, 18], mats: ['참나무'], holes: 0, depths: [], sums: [['hole', 4]], shape: [{ layer: 'OUTLINE', segs: [{ kind: 'line', a: [0, 0], b: [900, 300] }] }], pieces: Array.from({ length: n }, (_, i) => ({ at: `5/${i}`, path: `${k}000000${i}`, own: '', unit: 1 + (i % 2) })) }],
});
let view: PoolView;
let root: HTMLElement;
let shown = 0;
const blobs: Blob[] = [];
const $ = <E extends HTMLElement = HTMLInputElement>(id: string): E => root.querySelector<E>(`[data-lead="${id}"]`)!;
const texts = (q: string): string[] => [...root.querySelectorAll(q)].map((x) => x.textContent!.replaceAll('\u00a0', ' '));
const set = (id: string, v: string): void => { $(id).value = v; $(id).dispatchEvent(new Event('change')); };
const take = (text: string): Promise<void> => (view as unknown as { take(f: File): Promise<void> }).take({ name: 'x.json', type: 'application/json', text: () => Promise.resolve(text) } as unknown as File);
const until = (f: () => void): Promise<void> => vi.waitFor(f, { interval: 5 });

describe('620차: 공정 시간과 납기의 화면', () => {
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 4, 8, 0) });
    URL.createObjectURL = (b) => { blobs.push(b as Blob); return 'blob:a.test/x'; };
    URL.revokeObjectURL = () => {};
    HTMLAnchorElement.prototype.click = () => {};
    root = document.body.appendChild(document.createElement('div'));
    view = new PoolView({ show: () => { shown++; root.replaceChildren(); view.render(root); }, track() {}, modal() {}, mine: () => Promise.resolve(null), read: () => Promise.resolve({ why: ['못 읽음'] }), marked() {} }, { name: '연 것.skp', units: { ...DEFAULT_UNITS, lengthUnit: 2 } } as never);
    await view.open();
    await take(jobFile(job(1, '한강', 2)));
    await take(jobFile(job(2, '남산', 4)));
    const fold = root.querySelector<HTMLElement>('[data-pool="fold-lead"]')!.closest('details')!;
    fold.open = true;
    fold.dispatchEvent(new Event('toggle'));
    await until(() => expect(texts('.lead-lack').length).toBe(1));
  });
  afterAll(() => { view.close(); resetPool(); resetLead(); vi.useRealTimers(); localStorage.clear(); document.body.replaceChildren(); });

  it('시간을 넣기 전에는 무엇이 없는지, 넣으면 현장마다 다 되는 날과 늦는 날, 늦추는 공정을 보인다', async () => {
    expect(texts('.lead-lack')).toEqual(['드는 시간을 넣으면 다 되는 날이 나옵니다. 아직 넣지 않은 공정: 재단, 구멍과 홈, 조립, 포장, 현장 설치']);
    for (const s of ['pack', 'put']) { $(`on-${s}`).checked = false; $(`on-${s}`).dispatchEvent(new Event('change')); }
    set('cut-part', '60');
    set('drill-hole', '30');
    set('build-unit', '240');
    // 받은 차례대로: 한강 자르기 2 · 구멍 4 · 조립 둘 8시간, 남산은 그 뒤. 급한 것부터면 남산이 먼저다
    set('due-1', '2027-01-06');
    await until(() => expect(texts('.lead-sites tbody tr').length).toBe(2));
    const rows = (): string[][] => [...root.querySelectorAll('.lead-sites tbody tr')].map((r) => [...r.children].map((x) => x.textContent!));
    // 사람을 정하지 않아 공정마다 따로 돈다. 남산 먼저: 자르기 1~4시간, 구멍 3·5·7·9, 조립은 두 부품(1·3째는 7, 2·4째는 9)이 된 7~11, 11~15(둘째 날). 한강은 자르기 5·6, 구멍 11·13, 조립 15~19, 19~23(셋째 날)
    await until(() => expect(rows()).toEqual([['한강', '–', '2027. 1. 6.', '2027. 1. 5.'], ['남산', '2027. 1. 6.', '2027. 1. 5.', '2027. 1. 6.']]));
    expect(texts('.lead-day')).toEqual(['다 되는 날: 2027년 1월 6일 수요일']);
    expect(texts('.lead-live > .hint')[0]).toMatch(/^약속한 날이 아니라 넣은 시간으로 셈한 것입니다/);
    expect(texts('.lead-steps tbody tr').map((s) => s.slice(0, 12))).toEqual(['재단6시간1그대로', '구멍과 홈12시간1같은', '조립16시간11일 당겨'].map((s) => expect.stringContaining(s.slice(0, 6)) as unknown as string));
  });
  it('읽지 못한 값은 그 칸에 표시하고 앞의 답을 둔다. 날마다의 할 일은 번호와 가구로 적고, 표를 받는다', async () => {
    set('cut-setup', '한 시간');
    expect([$('cut-setup').getAttribute('aria-invalid'), texts('#lead-error')[0]]).toEqual(['true', '값을 읽지 못했습니다. 0이거나 0보다 큰 수를 넣으세요.']);
    set('cut-setup', '0');
    await until(() => expect(root.querySelector<HTMLElement>('#lead-error')!.hidden).toBe(true));
    expect(texts('.lead-chores h5')).toEqual(['재단 · 6시간', '구멍과 홈 · 7시간', '조립 · 1시간'].map((s) => expect.stringContaining(s.split(' · ')[0]!) as unknown as string));
    expect(texts('.lead-chores li').filter((s) => s.includes('조립') || s.includes('책장'))[0]).toMatch(/^남산 · 책장 · 1시간 · 다음 날로 이어짐부품 나-5 \(1, 3\)$/);
    $<HTMLButtonElement>('next').click();
    expect([$<HTMLSelectElement>('day').value, $('prev').hasAttribute('disabled')]).toEqual([String(dayOf(2027, 1, 5)), false]);
    $<HTMLButtonElement>('csv').click();
    const csv = await new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.readAsText(blobs.at(-1)!); });
    expect(csv.split('\r\n').slice(0, 3).map((s) => s.replace(/^\ufeff/, ''))).toEqual(['"현장","약속한 날","다 되는 날","늦는 날 수"', '"한강","","2027-01-06",0', '"남산","2027-01-06","2027-01-05",0']);
    expect(csv).toContain('"2027-01-04","조립","남산","책장","나-5 (1, 3)",2,1,"다음 날로 이어짐"');
  });
  it('622차: 사이에 끼울 공정을 더하면 그 뒤의 차례로 셈하고, 같은 데에 여럿이면 차례를 옮긴다. 모음에서는 칠할 부품을 담지 않은 현장을 말하고, 다시 더하면 넓이대로 든다(623차)', async () => {
    const steps = (): string[] => texts('.lead-steps tbody th');
    $('added-new').click();
    set('x1-name', '사포질');
    await until(() => expect(texts('.lead-lack')).toEqual(['드는 시간을 넣으면 다 되는 날이 나옵니다. 아직 넣지 않은 공정: 사포질']));
    set('x1-part', '10');
    $('added-new').click();
    set('x2-name', '검사');
    set('x2-part', '6');
    await until(() => expect(steps()).toEqual(['재단', '구멍과 홈', '사포질', '검사', '조립']));
    expect($<HTMLButtonElement>('x1-up').disabled).toBe(true);
    $('x2-up').click();
    await until(() => expect(steps()).toEqual(['재단', '구멍과 홈', '검사', '사포질', '조립']));
    $<HTMLSelectElement>('x1-after').value = 'build';
    $('x1-after').dispatchEvent(new Event('change'));
    set('x1-times', '2');
    // 조립 뒤면 가구마다: 부품 여섯에 10분씩 두 번
    await until(() => expect(texts('.lead-steps tbody tr').at(-1)).toMatch(/^사포질2시간/));
    $('added-paint').click();
    const dry = '칠하는 시간이 들지 않은 현장입니다. 그 파일의 「칠하기」에서 칠할 부품을 고른 뒤 다시 더하면 듭니다: ';
    await until(() => expect(texts('.lead-live .hint')).toContain(`${dry}한강, 남산`));
    // 남산의 넷에 2 m²씩: 1 m²에 3분이면 24분. 넷째는 뒤집어 두 번이지만 넓이는 그대로다
    const south = job(2, '남산', 4);
    south.rows[0]!.pieces.forEach((p, k) => Object.assign(p, { coat: 2e6, ...(k === 3 ? { flip: true } : {}) }));
    await take(jobFile(south));
    set('x3-m2', '3');
    await until(() => { expect(texts('.lead-live .hint')).toContain(`${dry}한강`); expect(texts('.lead-steps tbody tr').find((x) => x.startsWith('칠하기'))).toMatch(/^칠하기24분/); });
    for (const id of ['x3', 'x2', 'x1']) $(`${id}-drop`).click();
    await until(() => expect(steps()).toEqual(['재단', '구멍과 홈', '조립']));
    expect(JSON.parse(localStorage.getItem(LEAD_KEY)!)).toMatchObject({ a: [] });
  });
  it('실제로 걸린 시간을 적으면 다음 어림에 쓰고, 이름은 적지 않는다', async () => {
    set('took-cut', '9');
    // 칸을 고친 것만으로는 적지 않는다
    expect(texts('[data-lead="fold-past"] ~ div .hint')[1]).toBe('적은 것이 없습니다.');
    $('put-cut').click();
    await until(() => expect(texts('[data-lead="fold-past"] ~ div .hint')[1]).toBe('지난 1번: 어림 6시간, 실제 9시간 (× 1.5)'));
    await until(() => expect(texts('.lead-live .hint').some((s) => s === '실제로 걸린 만큼 늘리거나 줄인 공정: 재단 × 1.5')).toBe(true));
    expect(localStorage.getItem(LEAD_KEY)).not.toMatch(/한강|남산|책장/);
  });
  it('같은 현장이 든 다른 기기의 모음을 열면 표시를 합칠지 묻고, 합친 것은 되돌릴 수 있다', async () => {
    const saved = JSON.parse(JSON.stringify({ app: 'opencad-skp', kind: 'pool', v: 1, jobs: [{ ...job(2, '남산', 4), id: 1 }], next: 2, same: [], gone: [], letters: 'ko', done: { l: [[1000005, 1, '1.0:5/2', '', '', 1]], t: [['1.0:5/2', '', 1_700_000_000]] } }));
    expect(readPool(JSON.stringify(saved))).toHaveProperty('pool');
    await take(JSON.stringify(saved));
    const btn = (id: string): HTMLButtonElement | null => root.querySelector(`button[data-pool="${id}"]`);
    expect(texts('.pool-ask p')[0]).toMatch(/^지금 모음과 같은 현장 1곳이 들었습니다/);
    expect(document.activeElement).toBe(btn('merge'));
    const before = shown;
    btn('merge')!.click();
    await until(() => expect(shown).toBeGreaterThan(before));
    expect(texts('.pool-said')[0]).toMatch(/^표시를 합쳤습니다\. 이 기기에 새로 더해진 부품 1개.*두 기기에서 글자가 다른 현장입니다.*나 남산$/s);
    expect(texts('.pool .hint').some((s) => s === '자를 것 5개 남음')).toBe(true);
    btn('undo')!.click();
    expect(texts('.pool .hint').some((s) => s === '자를 것 6개 남음')).toBe(true);
  });
});
