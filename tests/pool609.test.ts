/**
 * 609차: 여러 현장의 부품을 모아 한 번에 재단하기의 셈(src/app/pool.ts, src/convert/nest.ts poolSteps, src/app/partno.ts의 현장 글자). 화면은 tests/app/poolview609.test.ts
 * 답은 손으로 셈한 작은 표다. 무작위로 지은 모음 수백 개와 견주는 것은 저장소에 넣지 않았다
 */
import { afterEach, describe, expect, it } from 'vitest';
import { nestSteps, type NestPlan, type NestSetup, ordered, poolSteps, type PoolWay } from '../src/convert/nest';
import { readNo, setLetters, SITE, siteLetter, noText } from '../src/app/partno';
import { asksOf, backOf, boardsOf, coatOf, emptyPool, type Job, jobNo, kinOf, layerIn, lotsOf, type Pool, poolFile, poolList, readPool, jobFile, kitsIn, removeJob, replaceJob, setSets, spreadMatch, startedIn, syncJob, boardsFor } from '../src/app/pool';
import { mixText } from '../src/app/i18n';
import { rowSaid, sayFor } from '../src/app/setjob';
import { DEFAULT_UNITS } from '../src/app/units';
import type { HoleSet } from '../src/convert/holesets';
import { barGroups } from '../src/convert/lengths';
import { type LaidSheet } from '../src/app/laid';
import type { DonePiece } from '../src/app/shopmarks';
import { poolNeeds } from '../src/app/stockneeds';

const run = <T,>(g: Generator<void, T>): T => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
type Part = readonly [no: number, size: [number, number, number], mat: string, count: number];
const job = (id: number, parts: readonly Part[], more: Partial<Job> = {}): Job => ({
  id, key: String(id).repeat(64), file: `${id}.skp`, site: `현장${id}`, sets: 1, unit: 'mm', units: [[1, '장']], tapes: [],
  rows: parts.map(([no, size, mat, count]) => ({ no, names: [`부품${no}`], size, mats: mat ? [mat] : [], holes: 0, depths: [], shape: [{ layer: 'OUTLINE', segs: [{ kind: 'line', a: [0, 0], b: [size[0], size[1]] }] }], pieces: Array.from({ length: count }, (_, k) => ({ at: `${no}${k}`, path: (0x10000000 + 65536 * id + 256 * no + k).toString(16), own: '', unit: 1 })) })),
  ...more,
});
const poolOf = (...jobs: Job[]): Pool => ({ ...emptyPool('ko'), jobs, next: jobs.length + 1 });
const SETUP: NestSetup = { length: 1000, width: 500, kerf: 0, trim: 0, turn: false };
const nest = (pool: Pool): { plan: NestPlan; alone: number; at: (row: number) => number } => {
  const p = poolList(pool, 'mm');
  const way: PoolWay = { job: (i) => p.at[i]!.job.id, rush: (i) => !!p.at[i]!.job.rush, each: !!pool.each };
  return { ...run(poolSteps([p.sawn, SETUP, new Map(), new Map()], way)), at: way.job };
};
afterEach(() => setLetters('ko'));

describe('609차: 모으기', () => {
  it('623차: 칠할 부품의 넓이와 뒤집는지를 담아 저장하고 다시 읽는다. 어긋난 값은 버리고, 벌 수만큼 센다', () => {
    const one = job(1, [[1, [500, 500, 18], '참나무', 3]], { sets: 2 });
    [{ coat: 250000, flip: true as const }, { coat: 1000 }, { coat: -5 }].forEach((v, k) => Object.assign(one.rows[0]!.pieces[k]!, v));
    const got = readPool(jobFile(one)) as { job: Job };
    expect([got.job.rows[0]!.pieces.map((p) => [p.coat, p.flip]), coatOf(got.job), coatOf(job(2, [[1, [1, 1, 1], '', 1]]))]).toEqual([[[250000, true], [1000, undefined], [undefined, undefined]], 502000, 0]);
  });
  it('627차: 살 레일과 가구마다 확인한 답을 담아 옮긴다. 어긋난 줄이 있으면 그 묶음을 버린다. 레일은 벌 수만큼 현장마다 센다', () => {
    const cells = Array.from({ length: 8 }, (_, k): [number, number, 0 | 1] => [k === 1 ? 2 : 0, k === 2 ? 1 : 0, 1]);
    const one = job(1, [[1, [500, 500, 18], '참나무', 1]], { sets: 2, goods: [], rails: [['A', 450, 3]], survey: [[1, cells], [-1, cells]] });
    const back = (x: Job): Pick<Job, 'rails' | 'survey'> => { const { job: got } = readPool(jobFile(x)) as { job: Job }; return { ...(got.rails ? { rails: got.rails } : {}), ...(got.survey ? { survey: got.survey } : {}) }; };
    // 630차: 갈래 하나(가전의 자리)가 늘기 전에 저장한 여덟 칸도, 631차: 벽에 거는 고정이 늘기 전의 아홉 칸도, 633차: 조명과 위에서 놓는 기구가 늘기 전의 열 칸도 읽는다. 없는 답은 보지 않은 것이 아니라 해당 없음이다
    const nil = [0, 0, 0];
    const now = [...cells, nil, nil, nil, nil];
    expect(back(one)).toEqual({ rails: [['A', 450, 3]], survey: [[1, now], [-1, now]] });
    expect(back({ ...one, rails: undefined, survey: [[1, [...cells, [1, 0, 1]]]] })).toEqual({ survey: [[1, [...cells, [1, 0, 1], nil, nil, nil]]] });
    expect(back({ ...one, rails: undefined, survey: [[1, [...cells, [1, 0, 1], [0, 1, 1]]]] })).toEqual({ survey: [[1, [...cells, [1, 0, 1], [0, 1, 1], nil, nil]]] });
    expect(back({ ...one, rails: [['A', -1, 3]], survey: [[1, cells.slice(1)]] })).toEqual({});
    const none = { stock: () => null, kinds: () => [] } as unknown as Parameters<typeof poolNeeds>[1];
    const two = job(2, [[1, [500, 500, 18], '참나무', 1]], { goods: [], rails: [['A', 450, 1], ['A', 500, 1]] });
    const { needs } = poolNeeds(poolOf(one, two), none, none as never, '', 'm');
    expect(needs.map((x) => [x.name, x.n, x.by])).toEqual([['A · 450 mm · 한 조', 7, [[1, 6], [2, 1]]], ['A · 500 mm · 한 조', 1, [[2, 1]]]]);
  });
  it('두 현장의 반 장짜리를 한 장에 앉히고, 따로 앉히면 몇 장인지 말한다. 저마다 앉힌 것보다 많아지지 않는다', () => {
    const pool = poolOf(job(1, [[1, [500, 500, 18], '참나무', 1]]), job(2, [[1, [500, 500, 18], '참나무', 2]]));
    const got = nest(pool);
    expect([got.plan.sheets, got.alone, got.plan.count, got.plan.groups.length]).toEqual([2, 2, 3, 1]);
    pool.jobs.push(job(3, [[1, [500, 500, 18], '참나무', 1]]));
    // 1 + 1 + 1장이 네 반 장이라 두 장
    expect([nest(pool).plan.sheets, nest(pool).alone]).toEqual([2, 3]);
    const alone = run(nestSteps(poolList({ jobs: [pool.jobs[1]!], same: new Map() }, 'mm').sawn, SETUP)) as NestPlan;
    expect(alone.sheets).toBe(1);
  });
  it('급한 현장을 먼저 앉혀 앞 장에 모으고, 남는 자리를 나머지로 채운다. 이어서면 현장의 차례대로다', () => {
    const slab = (n: number): Part => [1, [400, 500, 18], '참나무', n];
    const pool = poolOf(job(1, [slab(3)]), job(2, [slab(2), [2, [200, 500, 18], '참나무', 1]], { rush: true }), job(3, [[1, [200, 500, 18], '참나무', 2]]));
    const sites = (p: Pool): number[][] => { const g = nest(p); return ordered(g.plan).map(({ sheet }) => [...new Set(sheet.pieces.map((x) => g.at(x.row)))].sort()); };
    expect(sites(pool)).toEqual([[2], [1, 3], [1, 3]]);
    delete pool.jobs[1]!.rush;
    pool.each = true;
    // 첫 현장 두 장의 뒤(600)에 둘째 현장이 이어진다
    expect(sites(pool)[0]).toEqual([1]);
    expect(nest(pool).plan.sheets).toBeLessThanOrEqual(nest(pool).alone);
  });
  it('이름과 두께가 같은 판만 저절로 합친다. 이름이 다르거나 두께가 0.1 mm 넘게 다르거나 칠하지 않은 것은 묻고, 고른 대로 앉힌다', () => {
    const one = (mat: string, thick: number): Part => [1, [500, 500, thick], mat, 1];
    const pool = poolOf(job(1, [one('자작 18T', 18)]), job(2, [one('자작 18T', 18.05)]), job(3, [one('자작 합판 18', 18)]), job(4, [one('자작 18T', 17.7)]), job(5, [one('', 18)]), job(6, [one('', 18)]));
    expect([nest(pool).plan.groups.length, asksOf(pool).filter((x) => x.to.id === x.lot.id).map((x) => x.lot.job.id)]).toEqual([5, [3, 4, 5, 6]]);
    const first = lotsOf(pool.jobs[0]!)[0]!.id;
    for (const k of [2, 3, 4]) pool.same.set(lotsOf(pool.jobs[k]!)[0]!.id, first);
    const got = nest(pool);
    expect([got.plan.groups.map((g) => [g.thick, g.mats, g.sheets.length])]).toEqual([[[18.05, ['자작 18T'], 3], [18, [], 1]]].map((l) => l.map((x) => [x[0] === 18.05 ? got.plan.groups[0]!.thick : x[0], x[1], x[2]])));
    // 같은 이름도 따로 앉히게 고를 수 있다
    pool.same.set(lotsOf(pool.jobs[1]!)[0]!.id, '');
    expect([nest(pool).plan.groups.length, boardsOf(pool).get(lotsOf(pool.jobs[1]!)[0]!.id)!.job.id]).toEqual([3, 2]);
  });
  it('현장의 글자는 다시 쓰지 않고, 이름표의 번호는 글자까지 읽는다', () => {
    const rows = [jobNo(1, 12), jobNo(2, 12), jobNo(2, 7)].map((no) => ({ no }));
    expect([noText(rows[0]!.no), noText(12), siteLetter(14), siteLetter(15), readNo('가-12 (1/3)', rows), readNo('나 12', rows), readNo('7', rows), readNo('12', rows), readNo('다-12', rows), readNo('12 (3/4)', [{ no: 3 }, { no: 12 }])]).toEqual(['가-12', '12', '하', '가가', SITE + 12, 2 * SITE + 12, 2 * SITE + 7, NaN, NaN, 12]);
    setLetters('en');
    expect([noText(rows[1]!.no), readNo('b-12', rows)]).toEqual(['B-12', 2 * SITE + 12]);
  });
  it('인치 파일의 윤곽은 mm로 옮기고, 도면층 이름의 깊이와 폭도 옮긴다. 각도는 그대로다', () => {
    expect([layerIn('POCKET_0.5', 25.4, 'mm'), layerIn('SLOT_0.25_W0.125_R0.5X2', 25.4, 'mm'), layerIn('BACKSINK_0.1_A90', 25.4, 'mm'), layerIn('OUTLINE', 25.4, 'mm'), layerIn('EDGE_2', 25.4, 'mm')]).toEqual(['POCKET_12.7', 'SLOT_6.4_W3.2_R12.7X2', 'BACKSINK_2.5_A90', 'OUTLINE', 'EDGE_2']);
    const inch = job(1, [[1, [508, 254, 19.05], '참나무', 1]], { unit: 'in' });
    inch.rows[0]!.shape = [{ layer: 'POCKET_0.5', segs: [{ kind: 'line', a: [0, 0], b: [20, 10] }, { kind: 'arc', c: [1, 1], r: 0.5, from: 0, to: 1 }] }];
    expect(poolList(poolOf(inch), 'mm').saws[0]).toEqual([{ layer: 'POCKET_12.7', segs: [{ kind: 'line', a: [0, 0], b: [508, 254] }, { kind: 'arc', c: [25.4, 25.4], r: 12.7, from: 0, to: 1 }] }]);
  });
});

describe('609차: 표시와 굳은 원판', () => {
  /** 첫 현장의 부품 둘과 둘째 현장의 하나가 든 장. 첫 현장의 첫째를 잘랐다 */
  const started = (): Pool => {
    const pool = poolOf(job(1, [[1, [300, 500, 18], '참나무', 2]]), job(2, [[1, [400, 500, 18], '참나무', 1]]));
    const p = poolList(pool, 'mm');
    const spots = ([[0, 0, 0, 300], [0, 1, 300, 300], [1, 0, 600, 400]] as const).map(([row, nth, x, dx]) => ({ ...p.pieces.id(row, nth), no: p.pieces.rows[row]!.no, unit: row + 1, x, y: 0, dx, dy: 500 }));
    const sheet: LaidSheet = { no: 4, lot: '00000000', thick: 18, board: { length: 1000, width: 500, kerf: 0, trim: 0 }, spots, cuts: [], rest: [] };
    const { x: _, y, dx, dy, ...id } = spots[0]!;
    void [_, y, dx, dy];
    pool.done = { list: [{ ...id, mask: 1 }], laid: { sheets: [sheet] } };
    return pool;
  };
  const gone = (pool: Pool): (string | undefined)[] => pool.done.laid!.sheets[0]!.spots.map((s) => s.gone);
  it('현장을 빼도 자르기 시작한 원판은 그대로이고, 자른 자리와 빈 자리로 남는다. 그 현장의 글자는 다시 쓰지 않는다', () => {
    const pool = started();
    removeJob(pool, 1);
    expect([gone(pool), pool.done.laid!.sheets[0]!.no, pool.done.list, pool.gone, pool.next]).toEqual([['cut', 'free', undefined], 4, [], [[1, '현장1']], 3]);
    const other = started();
    removeJob(other, 2);
    expect([gone(other), other.done.list.length]).toEqual([[undefined, undefined, 'free'], 1]);
  });
  it('고친 파일로 바꾸면 그대로인 부품의 자리와 표시를 잇고, 달라진 부품의 자리만 비운다. 고친 파일인지는 GUID로 안다', () => {
    const pool = started();
    const next = job(1, [[1, [300, 500, 18], '참나무', 1], [2, [310, 500, 18], '참나무', 1]], { key: '9'.repeat(64), file: '9.skp' });
    // 첫째(자른 것)는 그대로, 둘째는 크기가 달라져 새 번호다. 그 파일의 기억에는 모음에서 자른 것이 잘랐다고 적혀 있다
    next.rows[0]!.pieces[0] = { ...next.rows[0]!.pieces[0]!, at: '77', skip: 1 };
    next.rows[1]!.pieces[0] = { ...next.rows[1]!.pieces[0]!, path: pool.jobs[0]!.rows[0]!.pieces[1]!.path };
    expect([kinOf(pool, next)?.id, kinOf(pool, job(1, [[1, [300, 500, 18], '참나무', 1]]))]).toEqual([1, null]);
    expect(replaceJob(pool, 1, next)).toBe(0);
    expect([gone(pool), pool.done.list.map((x) => [x.no, x.at]), pool.jobs[0]!.rows[0]!.pieces[0]!.skip, pool.jobs[0]!.site]).toEqual([[undefined, 'free', undefined], [[jobNo(1, 1), '1.0:77']], undefined, '현장1']);
  });
  it('표시는 그 파일의 것으로 옮기고 그 파일의 다른 표시는 둔다. 여러 벌이면 모든 벌을 잘라야 자른 것이다', () => {
    const pool = started();
    const had = { list: [{ no: 8, mask: 3, at: '80', path: '', own: '', unit: 0 } as DonePiece], from: true as const };
    expect(backOf(pool, pool.jobs[0]!, had)).toEqual({ from: true, list: [{ no: 1, mask: 1, at: '10', path: '10010100', own: '', unit: 1 }, had.list[0]], when: [{ at: '10', path: '10010100', t: [expect.any(Number)] }] });
    // 619차: 모음에서 더한 단계는 이름으로 잇는다. 그 파일에서 먼저 더한 것의 자리는 그대로다
    const cut = pool.done;
    pool.done = { ...cut, extra: [{ id: 4, name: '포장' }], list: cut.list.map((x) => ({ ...x, mask: 9 })) };
    expect(backOf(pool, pool.jobs[0]!, { ...had, extra: [{ id: 4, name: '엣지' }] })).toMatchObject({ extra: [{ id: 4, name: '엣지' }, { id: 5, name: '포장' }], list: [{ mask: 17 }, had.list[0]] });
    pool.done = cut;
    expect(backOf(pool, pool.jobs[1]!, null)).toBeNull();
    setSets(pool, pool.jobs[0]!, 2);
    expect(backOf(pool, pool.jobs[0]!, null)).toBeNull();
    const id = poolList(pool, 'mm').pieces.id(0, 2);
    pool.done.list = [...pool.done.list, { ...pool.done.list[0]!, ...id, mask: 3 }];
    expect(backOf(pool, pool.jobs[0]!, null)!.list.map((x) => [x.at, x.mask])).toEqual([['10', 1]]);
  });
  it('그 파일에서 따로 자른 부품은 앉힐 것에서 빼고 그 자리를 비운다. 그 파일에서 표시를 풀면 모음에서도 풀린다', () => {
    const pool = started();
    const [mine] = pool.done.list;
    const file = { no: 1, mask: 1, at: '10', path: '', own: '', unit: 1 };
    expect(syncJob(pool, pool.jobs[0]!, { list: [file] })).toBe(false);
    expect(syncJob(pool, pool.jobs[0]!, { list: [file, { ...file, at: '11' }] })).toBe(true);
    expect([gone(pool), poolList(pool, 'mm').list.rows[0]!.count, mine!.mask]).toEqual([[undefined, 'free', undefined], 1, 1]);
    // 그 파일에서 자르기 시작한 원판에 든 부품도
    const spot = { at: '10', path: '', own: '', no: 1, unit: 1, x: 0, y: 0, dx: 1, dy: 1 };
    expect(syncJob(pool, pool.jobs[1]!, { list: [{ ...file, no: 3, at: '30' }], laid: { sheets: [{ no: 1, lot: '', thick: 18, board: { length: 1, width: 1, kerf: 0, trim: 0 }, spots: [{ ...spot }, { ...spot, no: 3, at: '30' }], cuts: [], rest: [] }] } })).toBe(true);
    expect(pool.jobs[1]!.rows[0]!.pieces[0]!.skip).toBe(2);
    expect(syncJob(pool, pool.jobs[0]!, { list: [] })).toBe(true);
    expect([pool.done.list, pool.done.laid]).toEqual([[], undefined]);
  });
  it('저장한 모음을 다시 읽으면 같고, 깨졌거나 새 판이 적은 것은 읽지 않는다', () => {
    const pool = { ...started(), each: true as const, same: new Map([['2|18.0|["참나무"]', '']]), gone: [[7, '뺀 데']] as Pool['gone'] };
    pool.jobs[0]!.rush = true;
    pool.next = 8;
    const text = poolFile(pool);
    expect(readPool(text)).toEqual({ pool });
    const broken = [text.replace('"v":1', '"v":3'), text.replace('"kind":"pool"', '"kind":"work"'), text.replace('"sets":1', '"sets":0'), text.replace('"id":2', '"id":1'), text.slice(0, 90)].map((s) => readPool(s));
    expect(broken).toEqual(['new', null, null, null, null]);
  });
  it('611차: 각재는 판의 뒤에 오고, 이름이 같은 것만 섞는다. 자르기 시작한 원재는 고친 파일로 바꿔도 남고, 두 끝과 가공까지 저장했다 되살린다', () => {
    const bar = (id: number, no: number, long: number, mat: string, more: Partial<Job['rows'][number]> = {}): Job['rows'][number] => ({ ...job(id, [[no, [long, 40, 30], mat, 1]]).rows[0]!, bar: true, ...more });
    const miters = { ends: [[{ short: 2, by: 40 }], []], fixed: 'run' } as Job['rows'][number]['miters'];
    const one = job(1, [[1, [500, 500, 18], '참나무', 1]]);
    const pool = poolOf({ ...one, rows: [bar(1, 2, 900, '미송', { miters, draw: { works: [{ face: 0, kind: 'miter', at: [0, 0], angle: 45, short: 2 }] } }), ...one.rows, bar(1, 3, 500, '')] }, job(2, [[1, [300, 300, 18], '참나무', 1]], {}));
    pool.jobs[1]!.rows.push(bar(2, 2, 800, '미송'), bar(2, 3, 500, ''));
    const { list, pieces } = poolList(pool, 'mm');
    expect([list.rows.map((r) => [noText(r.no!), !!r.bar]), barGroups(list.rows).map((g) => g.rows)]).toEqual([[['가-1', false], ['나-1', false], ['가-2', true], ['가-3', true], ['나-2', true], ['나-3', true]], [[3], [5], [2, 4]]]);
    const text = poolFile(pool);
    expect([JSON.parse(text).v, readPool(text), readPool(text.replace('"by":40', '"by":"40"'))]).toEqual([2, { pool }, null]);
    // 가-2와 나-2가 든 원재에서 나-2를 잘랐다. 첫 현장의 고친 파일에서 각재가 길어졌다
    const spot = (row: number, x: number): LaidSheet['spots'][number] => ({ ...pieces.id(row, 0), no: list.rows[row]!.no!, unit: 1, x, y: 0, dx: list.rows[row]!.size[0], dy: 0 });
    pool.done = { list: [{ no: list.rows[4]!.no!, mask: 1, ...pieces.id(4, 0), unit: 1 }], laid: { sheets: [], bars: [{ no: 1, lot: '', thick: 40, board: { length: 3600, width: 30, kerf: 4, trim: 0 }, spots: [spot(2, 0), spot(4, 904)], cuts: [], rest: [] }] } };
    replaceJob(pool, 1, { ...pool.jobs[0]!, key: '9'.repeat(64), rows: [bar(1, 2, 950, '미송')] });
    expect(pool.done.laid!.bars!.map((x) => x.spots.map((s) => [noText(s.no), s.gone ?? '']))).toEqual([[['가-2', 'free'], ['나-2', '']]]);
    expect([startedIn({ list: [{ no: 5, mask: 1, at: 'a', path: '', own: '', unit: 1 }], laid: { sheets: [], bars: [{ ...pool.done.laid!.bars![0]!, spots: [{ ...spot(2, 0), no: 5, at: 'a' }, { ...spot(2, 0), no: 6, at: 'b' }] }] } })]).toEqual([new Set(['a', 'b'])]);
  });
  it('614차: 줄에 든 철물 구멍의 묶음을 틀과 함께 담아 파일로 옮겨도 같은 글이다. 틀이 없거나 구멍의 수가 틀과 다른 묶음은 버린다', () => {
    const side = { edge: true, holes: [{ d: 35, depth: 13, u: 22.5, v: 0 }, { d: 3, depth: 10, u: 32, v: 22.5 }] };
    const kits: HoleSet[] = [{ id: 'a', name: '경첩 A', side, hand: false }, { id: 'b', name: '경첩 B', side, hand: false }];
    const spots = [{ at: 0, p: [100, 22.5, 0] as [number, number, number] }, { at: -1, p: [122.5, 32, 0] as [number, number, number] }];
    const made = job(1, [[1, [700, 400, 18], '참나무', 2]]);
    const one: Job = { ...made, kits, rows: [{ ...made.rows[0]!, draw: { kits: [{ of: [0], face: 1, edge: 0, spots }, { of: [0, 1], face: 1, edge: 0, spots: spots.map((s) => ({ ...s, at: 0 })) }] } }] };
    const back = (x: Job): Job => (readPool(jobFile(x)) as { job: Job }).job;
    const said = (x: Job): string[] => rowSaid(kitsIn(x, 0), 0, sayFor({ ...DEFAULT_UNITS, lengthUnit: 'mm' } as never)).map(mixText);
    expect([back(one), said(back(one))]).toEqual([one, ['경첩 A / 경첩 B 2/2', '경첩 A 1/2: 빠진 구멍 · 지름 3, 깊이 10 mm 막힌 구멍 · 왼쪽 끝에서 122.5, 아래쪽 끝에서 32 mm']]);
    const broken = [{ ...one, kits: [] }, { ...one, rows: [{ ...one.rows[0]!, draw: { kits: [{ of: [0], face: 1, edge: 0, spots: spots.slice(1) }] } }] }] as Job[];
    expect(broken.map((x) => said(back(x)))).toEqual([[], []]);
  });
  it('617차: 현장 벽에 맞춘 필러의 눕혀 켤 변과 각을 담아 파일로 옮긴다. 변이나 각이 아닌 것이 든 도면은 받지 않는다', () => {
    const made = job(1, [[1, [724, 88, 18], '참나무', 1]]);
    const with_ = (rips: unknown): Job => ({ ...made, rows: [{ ...made.rows[0]!, draw: { slope: true, rips: rips as [3, number][] } }] });
    const read = (rips: unknown): unknown => (readPool(jobFile(with_(rips))) as { job: Job }).job.rows[0]!.draw;
    expect([[[3, 1.1], [0, 4]], [[4, 1]], [[3, '<b>']], [[3, 90]], [[3]]].map(read)).toEqual([{ slope: true, rips: [[3, 1.1], [0, 4]] }, undefined, undefined, undefined, undefined]);
  });
  it('616차: 앞을 보는 판과 고른 무늬 묶음을 담아 옮긴다. 이미 자른 판은 묶음에서 빠지고 벌마다 따로이며, 고친 파일에 묶음이 없으면 남아 있는 판끼리 잇는다', () => {
    const made = job(1, [[1, [700, 400, 18], '참나무', 3]], { sets: 2 });
    made.rows[0]!.pieces[1]!.skip = 1;
    const fronts: NonNullable<Job['fronts']> = [0, 1, 2].map((nth) => ({ id: `0000000${nth}`, row: 0, nth, unit: 1, plane: 0, at: [403 * nth, 0], way: 1, seen: true, lead: true }));
    const group = { ids: fronts.map((x) => x.id), grain: '' as const, join: 'gap' as const, line: '' as const, gap: 0 };
    const pool = poolOf({ ...made, fronts, odd: [[0, 1, 'side']], groups: [group] });
    expect(readPool(poolFile(pool))).toEqual({ pool });
    const p = poolList(pool, 'mm');
    const ask = { name: 'A', grain: 'v' as const, join: 'gap' as const, pieces: fronts.map(({ nth, at, way, seen }) => ({ row: 0, nth, at, way, seen })) };
    const got = spreadMatch(p.at, pool.jobs[0]!, [ask]);
    // 첫 벌은 가운데 것을 그 파일에서 잘랐다: 나머지 둘을 부르던 차례(1, 3)대로
    expect(got.map((x) => [x.name, x.all, x.pieces.map((q) => [p.at[0]!.own[q.nth], q.no])])).toEqual([['가·A·1', 3, [[[0, 0], 1], [[2, 0], 3]]], ['가·A·2', undefined, [[[0, 1], undefined], [[1, 1], undefined], [[2, 1], undefined]]]]);
    const boards = boardsFor(p, pool.jobs[0]!)!;
    expect([boards.all.map((b) => [b.id, b.front, b.rect[0], b.unit!.no]), [...boards.odd], boardsFor(p, made)]).toEqual([[['00000000', true, -400, 1], ['00000001', true, 3, 1], ['00000002', true, 406, 1]], [['0 1', 'side']], null]);
    replaceJob(pool, 1, { ...made, key: '8'.repeat(64), sets: 1, fronts: fronts.slice(1) });
    expect(pool.jobs[0]!.groups).toEqual([{ ...group, ids: ['00000001', '00000002'] }]);
    replaceJob(pool, 1, { ...made, fronts, groups: [] });
    expect(pool.jobs[0]!.groups).toEqual([]);
    const bad = readPool(poolFile(poolOf({ ...made, fronts: [{ ...fronts[0]!, nth: 9 }, { ...fronts[1]!, id: '<b>' }] }))) as { pool: Pool };
    expect(bad.pool.jobs[0]!.fronts).toBeUndefined();
  });
});
