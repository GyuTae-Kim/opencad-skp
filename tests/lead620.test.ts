/**
 * 620차: 공정 시간과 납기의 셈(src/app/leadjob.ts)과 기억(leadstore.ts), 다른 기기의 모음 합치기(poolmerge.ts). 답은 모두 손으로 셈한 것이다. 무작위로 지은 공방을 1분씩 흉내 낸 답과 견주는 것은 README의 620차
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { dayName, packDates, readDates } from '../src/app/leaddates';
import { Clock, type LeadAsk, latestOf, type LeadPart, leadOf, type LeadSite, readDay, type Shop, slowest, type Step, type StepRule, STEPS, dayText } from '../src/app/leadjob';
import { daysOf } from '../src/app/leadlist';
import { editLead, factorsOf, freshBook, LEAD_KEY, loadLead, resetLead } from '../src/app/leadstore';
import { type Job, type Pool, poolFile, readPool } from '../src/app/pool';
import { mergePools } from '../src/app/poolmerge';
import { did, mergeMarks, type Stage, stamped } from '../src/app/shopmarks';

const run = <T,>(g: Generator<void, T>): T => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
const day = (s: string): number => readDay(s)!;
const rule = (rates: StepRule['rates'], x: Partial<StepRule> = {}): StepRule => ({ on: true, rates, setup: 0, seats: 1, wait: 0, ...x });
/** 적지 않은 공정은 하지 않는다. 월~금 8시간 */
const shop = (steps: Partial<Record<Step, StepRule>>, x: Partial<Shop> = {}): Shop => ({ steps: Object.fromEntries(STEPS.map((s) => [s, steps[s] ?? rule({}, { on: false })])) as Record<Step, StepRule>, people: null, open: 9 * 3600, week: [0, 8, 8, 8, 8, 8, 0], days: [], ...x });
const part = (unit: number, x: Partial<LeadPart> = {}): LeadPart => ({ unit, edge: 0, run: 0, holes: 0, done: 0, ...x });
const ask = (sites: LeadSite[], s: Shop, from: string, x: Partial<LeadAsk> = {}): LeadAsk => ({ sites, shop: s, from: day(from), how: 'due', ...x });
const ends = (x: LeadAsk): (string | null)[] | string => { const got = run(leadOf(x)); return 'lack' in got ? got.lack.map((l) => `${l.why}${'step' in l ? ` ${l.step}` : ''}`).join() : got.lead.days.map((d) => (d === null ? null : dayText(d))); };

describe('620차: 다 되는 날', () => {
  it('쉬는 날과 달의 끝, 윤년을 건너뛰고, 저녁에 딱 맞춰 끝난 것은 그날이다', () => {
    const one = (minutes: number, s: Partial<Shop>, from: string, x: Partial<LeadAsk> = {}): unknown => ends(ask([{ parts: [part(0)], units: 1 }], shop({ cut: rule({ part: minutes }) }, s), from, x));
    // 2026-12-31은 목요일이다
    expect(['2026-12-31', '2028-02-28', '2027-01-29'].map((d) => one(480, {}, d))).toEqual([['2026-12-31'], ['2028-02-28'], ['2027-01-29']]);
    expect([one(960, {}, '2026-12-31'), one(961, {}, '2026-12-31'), one(960, { days: [[day('2027-01-01'), day('2027-01-01'), 0]] }, '2026-12-31'), one(960, { week: [0, 8, 8, 8, 8, 8, 4], days: [[day('2027-01-01'), day('2027-01-01'), 4]] }, '2026-12-31')]).toEqual([['2027-01-01'], ['2027-01-04'], ['2027-01-04'], ['2027-01-02']]);
    // 2028년 2월 29일은 화요일
    expect([one(960, {}, '2028-02-28'), one(961, {}, '2028-02-28')]).toEqual([['2028-02-29'], ['2028-03-01']]);
    // 오늘 이미 6시간이 지났으면 2시간만 남았다
    expect([one(120, {}, '2027-01-04', { late: 6 * 3600 }), one(121, {}, '2027-01-04', { late: 6 * 3600 }), one(60, {}, '2027-01-04', { late: 20 * 3600 })]).toEqual([['2027-01-04'], ['2027-01-05'], ['2027-01-05']]);
    expect([readDay('2027-02-29'), readDay('2027-2-1'), dayText(day('2028-02-29')), dayName(day('2027-01-08'), 'ko'), dayName(day('2027-01-08'), 'de')]).toEqual([null, null, '2028-02-29', '2027년 1월 8일 금요일', 'Freitag, 8. Januar 2027']);
  });
  it('앞 공정이 끝나야 다음 것을 하고, 자리와 사람의 수를 지키며, 준비는 하는 날마다, 마르는 시간은 밤에도 간다', () => {
    // 부품 넷: 자르기 1시간씩, 엣지 2시간씩. 자르는 4시간의 뒤 7시간이 남는다: 1 + 8 = 9시간
    const parts = Array.from({ length: 4 }, () => part(0, { edge: 1000 }));
    const two = (x: Partial<StepRule>, s: Partial<Shop> = {}): LeadAsk => ask([{ parts, units: 1 }], shop({ cut: rule({ part: 60 }), edge: rule({ m: 120 }, x) }, s), '2027-01-04');
    const last = (x: LeadAsk): number => { const got = run(leadOf(x)); return 'lead' in got ? got.lead.run.ends[0]! / 3600 : NaN; };
    // 자리가 둘이면 1 · 2 · 3 · 4시에 받아 3 · 4 · 5 · 6시에 끝난다. 사람이 하나면 4 + 8시간. 준비 30분은 이틀 모두
    expect([last(two({})), last(two({ seats: 2 })), last(two({ seats: 2 }, { people: 1 })), last(two({ setup: 30 }))]).toEqual([9, 6, 12, 10]);
    // 첫 장이 10시에 끝나 24시간 마르면 이튿날 10시부터 8시간: 사흘째 1시간
    expect(ends(ask([{ parts: [part(0, { edge: 4000 })], units: 1 }], shop({ cut: rule({ part: 60 }, { wait: 24 }), edge: rule({ m: 120 }) }), '2027-01-04'))).toEqual(['2027-01-06']);
    // 금요일 저녁에 끝난 것은 주말에 마른다
    expect(ends(ask([{ parts: [part(0, { edge: 1000 })], units: 1 }], shop({ cut: rule({ part: 480 }, { wait: 48 }), edge: rule({ m: 60 }) }), '2027-01-08'))).toEqual(['2027-01-11']);
    const got = run(leadOf(two({ setup: 30 })));
    if ('lack' in got) throw new Error('셈하지 않음');
    expect([STEPS[slowest(got.lead)], got.lead.more![1], got.lead.load.map((v) => v / 3600)]).toEqual(['edge', { secs: 3.5 * 3600, days: 1 }, [4, 8, 0, 0, 0, 0]]);
    expect(got.lead.run.bits.filter((b) => b.setup).map((b) => b.day)).toEqual([0, 1]);
  });
  it('원판을 다 잘라야 부품이 나오고, 가구의 부품이 모두 되어야 조립하고, 현장의 것을 모두 싸야 설치한다. 한 일은 뺀다', () => {
    const s = shop({ cut: rule({ sheet: 60 }), build: rule({ unit: 60 }), pack: rule({ unit: 30 }), put: rule({ unit: 120 }) }, { week: [24, 24, 24, 24, 24, 24, 24], open: 0 });
    const bitsOf = (parts: LeadPart[], more: Partial<LeadSite> = {}): string[] => { const got = run(leadOf(ask([{ parts, units: 2, ...more }], s, '2027-01-04'))); return 'lack' in got ? [got.lack[0]!.why] : got.lead.run.bits.map((b) => { const t = got.lead.tasks[b.task]!; return `${STEPS[t.step]} ${t.sheet ?? t.unit} ${b.from / 3600}~${b.to / 3600}`; }).sort(); };
    // 가구 0의 부품이 두 장에 나뉘었다: 둘째 장까지 기다린다
    const parts = [part(0, { sheet: 'A' }), part(1, { sheet: 'A' }), part(0, { sheet: 'B' })];
    expect(bitsOf(parts)).toEqual(['build 0 2~3', 'build 1 1~2', 'cut A 0~1', 'cut B 1~2', 'pack 0 3~3.5', 'pack 1 2~2.5', 'put 0 3.5~5.5', 'put 1 5.5~7.5']);
    // 첫 장의 하나를 잘랐으면 남은 반만, 가구 1을 조립했으면 포장부터
    expect(bitsOf([part(0, { sheet: 'A', done: 1 }), part(1, { sheet: 'A', done: 0b1111 }), part(0, { sheet: 'B' })])).toEqual(['build 0 1~2', 'cut B 0~1', 'pack 0 2~2.5', 'pack 1 0~0.5', 'put 0 2.5~4.5', 'put 1 4.5~6.5']);
    expect([bitsOf(parts.map((p) => ({ ...p, done: 0b111111 }))), bitsOf([part(0)])]).toEqual([['none'], ['sheet']]);
    // 재료는 사흘 뒤에 들어온다
    expect(bitsOf([part(0, { sheet: 'A' })], { ready: day('2027-01-06') })[1]).toBe('cut A 48~49');
  });
  it('시간을 넣지 않은 공정은 0분이 아니라 모르는 것이다', () => {
    const sites = [{ parts: [part(0, { edge: 1000, holes: 2 })], units: 1 }];
    expect(ends(ask(sites, shop({ cut: rule({ part: 1 }), edge: rule({}), drill: rule({}) }), '2027-01-04'))).toBe('rate edge,rate drill');
    expect(ends(ask([{ parts: [part(0)], units: 1 }], shop({ cut: rule({ part: 1 }), edge: rule({}) }), '2027-01-04'))).toEqual(['2027-01-04']);
    expect([ends(ask(sites, shop({ cut: rule({ part: 1 }) }, { week: [0, 0, 0, 0, 0, 0, 0] }), '2027-01-04')), ends(ask(sites, shop({ cut: rule({ part: 1 }, { setup: 480 }) }), '2027-01-04'))]).toEqual(['closed', 'setup cut']);
  });
  it('급한 것부터와 받은 차례대로를 견주고, 약속한 날에서 거꾸로 시작할 날을 낸다', () => {
    const work = (hours: number, due?: string): LeadSite => ({ parts: [part(0, {}), ...Array.from({ length: hours / 8 - 1 }, () => part(0))], units: 1, ...(due ? { due: day(due) } : {}) });
    const s = shop({ cut: rule({ part: 480 }) });
    const sites = [work(24, '2027-01-13'), work(16, '2027-01-05'), work(8)];
    // 월요일(4일)부터: 급한 것부터면 둘째가 5일, 첫째가 8일, 약속이 없는 셋째가 11일
    expect([ends(ask(sites, s, '2027-01-04')), ends(ask(sites, s, '2027-01-04', { how: 'queue' }))]).toEqual([['2027-01-08', '2027-01-05', '2027-01-11'], ['2027-01-06', '2027-01-08', '2027-01-11']]);
    const back = (how: 'due' | 'queue'): string => dayText(run(latestOf({ sites, shop: s, how }))!);
    // 받은 차례대로면 첫째의 사흘 뒤에 둘째의 이틀: 12월 30일 수요일부터 닷새(새해 첫날은 금요일이라 일하는 날)
    expect([back('due'), back('queue')]).toEqual(['2027-01-04', '2026-12-30']);
  });
  it('날마다의 표: 부품은 번호와 몇째로, 다음 날로 이어지는 것을 적는다', () => {
    const got = run(leadOf(ask([{ parts: [part(0), part(0), part(0)], units: 1 }], shop({ cut: rule({ part: 200 }), build: rule({ unit: 300 }) }), '2027-01-04')));
    if ('lack' in got) throw new Error('셈하지 않음');
    const rows = [{ no: 7, count: 2 }, { no: 3, count: 1 }] as never;
    const days = daysOf(got.lead, { sites: [{ name: [], parts: [], tags: [{ row: 0, nth: 1 }, { row: 0, nth: 2 }, { row: 1, nth: 1 }], units: [['책장']] }], sheets: new Map() }, rows, shop({}));
    expect(days.map((d) => d.steps.map((x) => x.chores.map((c) => `${c.what}|${c.nos.join(', ')}|${c.secs / 60}${c.since ? '|이어서' : ''}${c.goes ? '|다음 날로' : ''}`)).flat())).toEqual([['|3, 7 (1~2)|480|다음 날로'], ['|3|120|이어서', '책장|3, 7 (1~2)|300']]);
  });
});
describe('620차: 기억', () => {
  beforeEach(() => { localStorage.clear(); resetLead(); });
  const store = new Map<string, string>();
  const localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), clear: () => store.clear() } as unknown as Storage;
  it('공정의 시간은 비어 있고, 고친 것과 실제로 걸린 시간은 남는다. 읽지 못할 것은 버리고 새 판의 것은 건드리지 않는다', () => {
    expect([STEPS.map((s) => Object.keys(loadLead(localStorage).shop.steps[s].rates).length), loadLead(localStorage).shop.week]).toEqual([[0, 0, 0, 0, 0, 0], [0, 8, 8, 8, 8, 8, 0]]);
    expect(editLead(localStorage, (b) => { b.shop.steps.cut = { on: true, rates: { sheet: 12.5 }, setup: 20, seats: 2, wait: 0 }; b.shop.people = 3; b.shop.days = [[20000, 20003, 0]]; b.taken.cut = [[20000, 3600, 5400], [20001, 3600, 3600]]; })).toBe(true);
    const book = loadLead(localStorage);
    expect([book.shop.steps.cut, book.shop.people, book.shop.days, factorsOf(book), factorsOf({ ...book, learn: false })]).toEqual([{ on: true, rates: { sheet: 12.5 }, setup: 20, seats: 2, wait: 0 }, 3, [[20000, 20003, 0]], { cut: 1.25 }, {}]);
    store.set(LEAD_KEY, JSON.stringify({ v: 1, s: { cut: { r: { sheet: -1, part: 'x', hole: 3 }, n: 0.5 } }, w: [1, 2], d: [[5, 3, 0], [1, 9999, 0]], n: 0, t: { cut: [[1, 0, 5]] }, 모름: 1 }));
    expect(loadLead(localStorage)).toEqual(freshBook());
    store.set(LEAD_KEY, '{"v":2}');
    expect([editLead(localStorage, (b) => { b.shop.people = 2; }), store.get(LEAD_KEY)]).toEqual([false, '{"v":2}']);
    expect([readDates(packDates({ due: 20000, from: 19990 })), readDates([0, 0, 0]), readDates(['1', -3]), new Clock(freshBook().shop, day('2027-01-04')).wall(0)]).toEqual([{ due: 20000, from: 19990 }, null, null, day('2027-01-04') * 86400 + 9 * 3600]);
  });
});
describe('620차: 두 기기의 모음', () => {
  const T = 1_700_000_000;
  /** 부품 셋(번호 1에 둘, 2에 하나) */
  const job = (id: number, k: number, cut: string[] = []): Job => ({ id, key: String(k).repeat(64), file: `${k}.skp`, site: `현장${k}`, sets: 1, unit: 'mm', units: [], tapes: [], rows: [[1, 2], [2, 1]].map(([no, n]) => ({ no: no!, names: ['판'], size: [500, 300, 18], mats: ['판'], holes: 0, depths: [], shape: [], pieces: Array.from({ length: n! }, (_, i) => ({ at: `${no}/${i}`, path: `${k}000000${no! * 2 + i}`, own: '', unit: 0, ...(cut.includes(`${no}/${i}`) ? { skip: 1 as const } : {}) })) })) });
  const pool = (jobs: Job[], next: number, marks: [at: string, no: number, stage: Stage, t: number][]): Pool => { const list = marks.map(([at, no, s]) => ({ no, mask: 1 << (s - 1), at, path: '', own: '', unit: Math.floor(no / 1e6) })); return { jobs, next, same: new Map(), gone: [], letters: 'ko', done: { list, when: marks.map(([at, , s, t]) => ({ at, path: '', t: Array.from({ length: s }, (_, i) => (i === s - 1 ? T + t : 0)) })) } }; };
  const said = (p: Pool): string[] => p.done.list.map((x) => `${x.no}=${x.mask}`);
  it('글자가 달라도 같은 파일이면 잇고, 저쪽에만 있는 현장은 더하고, 고친 파일은 합치지 않는다고 말한다', () => {
    const mine = pool([job(1, 1), job(2, 2)], 3, [['1.0:1/0', 1000001, 1, 5]]);
    const theirs = pool([job(1, 2), job(2, 1), job(4, 3)], 5, [['1.0:2/0', 1000002, 3, 9], ['2.0:1/1', 2000001, 2, 7], ['4.0:2/0', 4000002, 1, 8]]);
    const got = mergePools(mine, theirs);
    expect([said(mine), got.more, got.added.map((x) => x.id), got.moved.map((x) => x.site), mine.next]).toEqual([['1000001=1', '1000001=2', '2000002=4', '4000002=1'], 3, [4], ['현장2', '현장1'], 5]);
    // 두 번 합쳐도, 적었다 읽어도 같다
    const again = mergePools(mine, theirs);
    expect([said(mine), again.more, again.added, said((readPool(poolFile(mine)) as { pool: Pool }).pool)]).toEqual([['1000001=1', '1000001=2', '2000002=4', '4000002=1'], 0, [], ['1000001=1', '1000001=2', '2000002=4', '4000002=1']]);
    const fixed = pool([{ ...job(1, 1), key: 'f'.repeat(64) }], 2, [['1.0:1/0', 1000001, 1, 5]]);
    const last = mergePools(mine, fixed);
    expect([last.apart.map((x) => x.site), last.added, said(mine).length]).toEqual([['현장1'], [], 4]);
  });
  it('저쪽의 파일에서 이미 자른 부품은 여기서도 자른 것이고, 자르기 시작한 원판은 번호를 이 모음의 것으로 바꿔 더한다', () => {
    const mine = pool([job(1, 2), job(2, 1)], 3, []);
    const theirs = pool([job(1, 1, ['2/0'])], 2, [['1.0:1/0', 1000001, 1, 5]]);
    theirs.done.laid = { sheets: [{ no: 1, lot: 'aaaaaaaa', thick: 18, board: { length: 2440, width: 1220, kerf: 4, trim: 10 }, cuts: [], rest: [], spots: [0, 1].map((i) => ({ no: 1000001, at: `1.0:1/${i}`, path: '', own: '', unit: 1, x: 500 * i, y: 0, dx: 500, dy: 300 })) }] };
    mergePools(mine, theirs);
    expect([said(mine), mine.done.laid!.sheets[0]!.spots.map((s) => `${s.no} ${s.at}`)]).toEqual([['2000001=1', '2000002=1'], ['2000001 2.0:1/0', '2000001 2.0:1/1']]);
  });
  it('「잘랐음」을 푼 뒤 다시 자르거나 더한 단계만 눌러도, 풀기 앞에 저쪽에서 한 단계는 되살아나지 않는다', () => {
    const press = (l: [on: boolean, s: Stage, t: number][]): { of: Map<string, number>; when: Map<string, readonly number[]> } => { let [m, when] = [0, [] as ReturnType<typeof stamped>]; for (const [on, s, t] of l) { const next = on ? m | (1 << (s - 1)) : s === 1 ? 0 : m & ~(1 << (s - 1)); when = stamped(when, new Map([['a', m]]), new Map([['a', next]]), t, () => '', on ? null : s); m = next; } return { of: new Map(m ? [['a', m]] : []), when: new Map(when.map((x) => [x.at, x.t])) }; };
    const theirs = press([[true, 3, 20], [true, 4, 21]]);
    for (const mine of [press([[true, 1, 10], [false, 1, 30], [true, 5, 40]]), press([[true, 1, 10], [false, 1, 30], [true, 1, 40]])]) for (const [a, b] of [[mine, theirs], [theirs, mine]] as const) {
      const m = mergeMarks(a, b).of.get('a')!;
      expect([did(m, 1), did(m, 3), did(m, 4)]).toEqual([true, false, false]);
    }
  });
});
