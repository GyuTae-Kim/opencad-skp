/**
 * 593차: 고친 것을 파일마다 기억하기(src/app/keep.ts · src/app/furnview.ts)와, 어디서나 쓰는 원재와 종이(barstore.ts). 답은 지은 표에서 바로 낸다: 장마다 이름과 GUID를 알고 짓고, 되살린 번호가 그 장의 것인지 본다.
 * 무작위 모형과 견준 것은 README가 말한다. 화면은 tests/app/apart589.test.ts
 */
import { describe, expect, it } from 'vitest';
import { loadBars, type ReadBar, saveBars } from '../../src/app/barstore';
import { createDoc } from '../../src/app/doc';
import { plainText } from '../../src/app/filetext';
import { FurnView } from '../../src/app/furnview';
import { Keep, type Kept, type KeptTurn, type Mark, pairs } from '../../src/app/keep';
import { KEEP_KEY } from '../../src/app/keepkey';
import { type Missed, missedLines } from '../../src/app/keepview';
import type { KeptParts } from '../../src/app/partnos';
import type { PlateList } from '../../src/app/protocol';
import { DEFAULT_UNITS } from '../../src/app/units';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { spin } from '../plateents';
import { cabinet, type Group, type Placed, suites } from '../suites';

/** 꽉 차거나 막힌 저장 공간까지 흉내 낸다 */
const store = (most = Infinity): Storage & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { if (v.length > most) throw new DOMException('꽉 참', 'QuotaExceededError'); m.set(k, v); } } as unknown as Storage & { m: Map<string, string> };
};
const print = (n: number): ArrayBuffer => new Uint8Array(32).fill(n).buffer;
interface Inner { chunks: { own: number[] }[]; no: number[]; missed: Missed | null; number(k: number, n: number): void; open(k: number): Promise<void> }
let docs = 0;
/** 파일을 연다. n: 내용의 지문(0이면 구하지 못함) */
const open = async (placed: readonly Placed[], n: number, storage: Storage | null, name = '주방.skp') => {
  const scene = skpToScene(suites(placed), { name, outline: true, extras: true, smooth: true, fine: true });
  const list = sceneToPlates(scene, name, { ...openingScope(scene), plates: { label: '{0}', bar: '{0}', guess: false } }).plates as PlateList;
  const d = Object.assign(createDoc(name, 1, { scene } as never), { id: ++docs });
  const seen: (Kept | null)[] = [];
  const keep = new Keep(Promise.resolve(n ? print(n) : null), d, storage);
  const view = new FurnView({ changed() {}, show() {}, light() {}, apply: (kept) => (seen.push(kept), 0) }, d, keep);
  view.set(list);
  expect(await view.ready()).toBe(true);
  const inner = view as unknown as Inner;
  /** 묶음마다의 번호와, 든 판의 이름의 머리 */
  const says = (): string[] => inner.chunks.map((c, k) => { const { row, nth } = view.aparts[c.own[0]!]!; const r = list.rows[row]!; return `${inner.no[k]} ${r.names[r.who?.[nth] ?? 0]!.split('-')[0]}`; }).sort();
  const at = (head: string): number => inner.chunks.findIndex((c) => { const { row, nth } = view.aparts[c.own[0]!]!; const r = list.rows[row]!; return r.names[r.who?.[nth] ?? 0]!.startsWith(head); });
  return { view, inner, keep, seen, says, list, number: (head: string, v: number) => inner.number(at(head), v), at };
};
const group = (name: string, boards = cabinet(name, 600, 720, 300)): Group => ({ name, boards });
const [A, B, C] = [group('A'), group('B', cabinet('B', 800)), group('C', cabinet('C', 500))];
const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const row: Placed[] = [[A, [0, 0, 0], I, 1], [B, [600, 0, 0], I, 2], [C, [1400, 0, 0], I, 3]];
const side = (view: FurnView, no: number): number => view.sideOf(view.units.find((u) => u.no === no)!);

describe('593차: 고친 것을 파일마다 기억한다', () => {
  it('같은 파일은 이름을 바꿔 열어도 번호와 앞, 안을 나눈 것까지 그대로이고 이름은 저장하지 않는다. 처음대로 돌리면 지운다', async () => {
    const s = store();
    const all: Placed[] = [...row, [{ name: '비밀 위장', kids: [[group('D', cabinet('D', 700)), [0, 0, 0], I, 11], [group('E', cabinet('E', 450)), [700, 0, 0], I, 12]] }, [0, 100, 1500], I, 4]];
    const a = await open(all, 1, s);
    // 아무것도 고치지 않으면 적지 않는다
    expect([a.says(), s.m.size]).toEqual([['1 A', '2 D', '3 B', '4 C'], 0]);
    await a.inner.open(a.at('D'));
    a.number('A', 9);
    a.number('C', 0);
    a.view.face(a.view.units.find((u) => u.no === 9)!, 2);
    const want = ['0 C', '2 D', '3 B', '5 E', '9 A'];
    const b = await open(all, 1, s, '다른 이름.skp');
    expect([a.says(), b.says(), side(b.view, 9), b.inner.missed]).toEqual([want, want, 2, null]);
    expect(s.m.get(KEEP_KEY)).not.toMatch(/비밀|위장|주방|옆판/);
    // 다시 찾아도 남는다
    b.view.set(b.list);
    await b.view.ready();
    expect(b.says()).toEqual(want);
    // 내용도 이름도 GUID도 다른 파일에는 되살리지 않는다
    const other = await open([[A, [0, 0, 0], I, 21], [B, [600, 0, 0], I, 22]], 5, s, '거실.skp');
    expect([other.says(), other.inner.missed]).toEqual([['1 A', '2 B'], null]);
    (b.view as unknown as { reset(): void; save(): void }).reset();
    (b.view as unknown as { save(): void }).save();
    expect(JSON.parse(s.m.get(KEEP_KEY)!)).toEqual({ v: 1, files: {} });
  });
  it('파일이 달라졌으면 같은 물건에만 되살린다: 넓히고 옮기고 이름을 바꿔도 그 번호이고, 끼워 넣은 똑같은 장은 새 번호다. 없어진 가구와 새 번호, 돌려 놓아 되살리지 않은 앞을 말한다', async () => {
    const s = store();
    const a = await open([...row, [A, [1900, 0, 0], I, 4]], 1, s);
    const nos = [31, 32, 33, 34];
    nos.forEach((v, k) => a.inner.number(k, v));
    for (const v of nos) a.view.face(a.view.units.find((u) => u.no === v)!, 1);
    // 맨 앞에 똑같은 장(GUID 9)을 끼워 모두 600씩 밀림. B는 넓히고 이름까지 바꿈, C는 지움, 끝의 A는 뒤로 돌려 놓음
    const now = await open([[A, [0, 0, 0], I, 9], [A, [600, 0, 0], I, 1], [group('새 이름', cabinet('B', 1000)), [1200, 0, 0], I, 2], [A, [3100, 500, 0], spin(180), 4]], 2, s, '주방 고침.skp');
    const by = new Map(now.inner.chunks.map((c, k) => [Math.round(c.own.reduce((m, i) => Math.min(m, (now.view as unknown as { shapes: { placed(l: number[]): { box: number[] } } }).shapes.placed([i]).box[0]!), Infinity)), now.inner.no[k]]));
    expect([...by].sort((x, y) => x[0] - y[0])).toEqual([[0, 35], [600, 31], [1200, 32], [2500, 34]]);
    expect(missedLines(now.inner.missed!, DEFAULT_UNITS).map(plainText)).toEqual(['지금 파일에 없는 가구 33 · 부품 5개 · 500 × 500 × 720 mm', '새로 생긴 묶음에 붙인 가구 번호: 35', '모양이나 놓인 방향이 달라져 앞으로 볼 쪽을 되살리지 않은 가구: 32, 34']);
    expect([side(now.view, 31), now.seen.length]).toEqual([1, 1]);
    // 고친 파일의 것도 따로 남는다: 다시 열면 없어진 것을 되풀이해 말하지 않는다
    const again = await open([[A, [0, 0, 0], I, 9], [A, [600, 0, 0], I, 1], [group('새 이름', cabinet('B', 1000)), [1200, 0, 0], I, 2], [A, [3100, 500, 0], spin(180), 4]], 2, s);
    expect([[...again.inner.no].sort(), again.inner.missed, Object.keys((JSON.parse(s.m.get(KEEP_KEY)!) as { files: object }).files).length]).toEqual([[31, 32, 34, 35], null, 2]);
  });
  it('612차: 가구가 하나뿐인 파일에서도 앞을 고르고 기억한다. 다음 판에서 장이 더해져도, 둘 가운데 하나를 지워 하나만 남아도 그 장의 앞이다', async () => {
    const s = store();
    /** 무늬 잇기 · 점검 · 견적서가 묻는 꼴(0번)과 치수 도면이 묻는 꼴 */
    const asked = (view: FurnView): number[] => [{ no: 0, name: [], own: view.aparts.map((_, i) => i) }, view.whole].map((u) => { const g = view.facing(u); let r = g.next(); while (!r.done) r = g.next(); return r.value; });
    const one = await open([row[0]!], 1, s);
    expect([one.view.units.length, asked(one.view)]).toEqual([0, [0, 0]]);
    one.view.face(one.view.whole, 2);
    const again = await open([row[0]!], 1, s);
    expect([asked(one.view), asked(again.view), again.view.sideOf(again.view.whole)]).toEqual([[2, 2], [2, 2], 2]);
    // 장을 하나 더한 판: 앞의 장만 고른 앞이고, 거기에서 새 장의 앞도 고른다
    const two = await open(row.slice(0, 2), 2, s);
    expect(two.view.units.map((u) => { const g = two.view.facing(u); let r = g.next(); while (!r.done) r = g.next(); return r.value; })).toEqual([2, 0]);
    two.view.face(two.view.units[1]!, 1);
    // 앞의 장을 지운 판
    const left = await open([row[1]!], 3, s);
    expect([left.view.units.length, asked(left.view), left.inner.missed?.sides]).toEqual([0, [1, 1], []]);
  });
  it('GUID가 없는 파일은 같은 이름의 파일에서만 찾고, 이름과 자리가 다른 것을 가리키거나 같은 것이 둘이면 짝짓지 않는다', () => {
    const mark = (name: string, x: number, sum = 'aaaaaaaa', w = 600, own = ''): Mark => ({ path: own, own, name, def: '', n: 6, box: [x, 0, 0, x + w, 500, 720], sum });
    const [p, q] = ['11111111', '22222222'];
    // 그대로 · 이름으로(옮김) · 이름과 자리가 어긋남(맞바꿈) · 같은 이름이 둘 · 크기가 다름
    expect(pairs([mark(p, 0), mark(q, 600)], [mark(p, 0), mark(q, 9000)], false)).toEqual([0, 1]);
    expect(pairs([mark(p, 0, 'aaaaaaaa'), mark(q, 600, 'bbbbbbbb')], [mark(q, 0, 'bbbbbbbb'), mark(p, 600, 'aaaaaaaa')], false)).toEqual([1, 0]);
    expect(pairs([mark('', 0, 'aaaaaaaa'), mark('', 600, 'bbbbbbbb')], [mark('', 0, 'bbbbbbbb'), mark('', 600, 'aaaaaaaa')], false)).toEqual([-1, -1]);
    expect(pairs([mark(p, 0), mark(p, 600)], [mark(p, 5000), mark(p, 5600)], false)).toEqual([-1, -1]);
    expect(pairs([mark(p, 0)], [mark(p, 5000, 'aaaaaaaa', 700)], false)).toEqual([-1]);
    // 끼워 넣은 이름 없는 장의 자리에 이름 있는 장의 번호를 주지 않는다
    expect(pairs([mark('', 0), mark(q, 600)], [mark('', 0), mark('', 600), mark(q, 1200)], false)).toEqual([0, 2]);
    // GUID가 이어지는 파일이면 자리와 크기가 같아도 GUID가 다르면 다른 물건이다
    expect([pairs([mark(p, 0, 'aaaaaaaa', 600, 'cccccccc')], [mark(p, 0, 'aaaaaaaa', 600, 'dddddddd')], true), pairs([mark(p, 0, 'aaaaaaaa', 600, 'cccccccc')], [mark(q, 7000, 'bbbbbbbb', 900, 'cccccccc')], true)]).toEqual([[-1], [0]]);
  });
  it('지금 파일과 바로 이어지지 않는 판도 이어지는 판과 이어지면 그사이의 판이다: 더 옛날 표시로 돌아가지 않는다(606차)', async () => {
    const mark = (name: string, x: number, w = 600): Mark => ({ path: '', own: '', name, def: '', n: 6, box: [x, 0, 0, x + w, 500, 720], sum: 'aaaaaaaa' });
    const [p, q, r] = ['11111111', '22222222', '33333333'];
    const s = store();
    const part = (no: number): KeptParts => ({ same: 0.01, list: [{ no, count: 1, at: '', own: '', print: { still: [600, 500, 18, 0, 0, 0, no], mats: ['a', 'a', 'a'], cut: [0, 0], marks: [] } }] });
    // 첫 판에는 가와 나, 둘째 판에는 나와 다, 지금은 가뿐이다. 넷째는 이름만 같은 남의 파일
    for (const [n, marks] of [[1, [mark(p, 0), mark(q, 600)]], [2, [mark(q, 600), mark(r, 3000, 900)]], [4, [mark('44444444', 9000, 1200)]]] as const) {
      const keep = new Keep(Promise.resolve(print(n)), { id: n, name: '장.skp' }, s);
      await keep.open();
      keep.put({ marks: [...marks], parts: part(n), done: { list: [{ no: n, mask: 1, at: `${n}`, path: '', own: '', unit: 1 }] } }, 1000 * n);
    }
    const now = new Keep(Promise.resolve(print(9)), { id: 9, name: '장.skp' }, s);
    await now.open();
    expect(now.work(() => [mark(p, 0)], () => false)?.rec.done?.list.map((x) => x.no)).toEqual([2]);
    // 번호와 앞은 바로 이어지는 판의 것이다
    expect(now.find(() => [mark(p, 0)], () => false)?.at).toBe(1000);
  });
  it('가구를 여럿 지워 절반이 이어지지 않는 판도 이어지는 판과 이어지고 더 새것이면 그사이의 판이다(607차)', async () => {
    const mark = (own: string, x: number): Mark => ({ path: '', own, name: '', def: '', n: 6, box: [x, 0, 0, x + 600, 500, 720], sum: 'aaaaaaaa' });
    const [p, q, r, t, u] = ['11111111', '22222222', '33333333', '44444444', '55555555'];
    const s = store();
    const part = (no: number): KeptParts => ({ same: 0.01, list: [{ no, count: 1, at: '', own: '', print: { still: [600, 500, 18, 0, 0, 0, no], mats: ['a', 'a', 'a'], cut: [0, 0], marks: [] } }] });
    // 첫 판에는 가와 나, 다른 이름으로 저장한 둘째 판에는 가와 나와 다, 지금은 가뿐이다. 넷째는 가를 베껴 넣은 남의 파일, 다섯째는 첫 판보다 옛날의 것
    for (const [n, name, at, own] of [[1, '장.skp', 1000, [p, q]], [2, '장 고침.skp', 2000, [p, q, r]], [4, '남.skp', 3000, [p, t, u]], [5, '옛.skp', 500, [p, q, r, t]]] as const) {
      const keep = new Keep(Promise.resolve(print(n)), { id: n, name }, s);
      await keep.open();
      keep.put({ marks: own.map((g, i) => mark(g, 600 * i)), parts: part(n), done: { list: [{ no: n, mask: 1, at: `${n}`, path: '', own: '', unit: 1 }] } }, at);
    }
    const now = new Keep(Promise.resolve(print(9)), { id: 9, name: '장.skp' }, s);
    await now.open();
    const has = (g: string): boolean => g === p;
    expect([now.work(() => [mark(p, 0)], has)?.rec.done?.list.map((x) => x.no), now.find(() => [mark(p, 0)], has)?.at]).toEqual([[2], 2000]);
  });
  it('한 그룹뿐이라 그 속의 판을 저마다 둔 판은 부품의 GUID로 알아본다: 옮기고 돌려 저장해도 더 옛날 표시로 돌아가지 않는다(634차)', async () => {
    const mark = (own: string, x: number, w = 600, sum = 'aaaaaaaa'): Mark => ({ path: '', own, name: '', def: '', n: own ? 6 : 1, box: [x, 0, 0, x + w, 500, 720], sum });
    const [p, q] = ['11111111', '22222222'];
    const s = store();
    // 개수가 0인 것은 지운 가구의 부품이다: 번호만 맡아 두므로 알아보는 데 쓰지 않는다
    const part = (no: number, own: string): KeptParts => ({ same: 0.01, list: [[no, 1, own], [7, 0, q], [8, 0, '44444444']].map(([n, count, g]) => ({ no: n as number, count: count as number, at: '', own: g as string, print: { still: [600, 500, 18, 0, 0, 0, n as number], mats: ['a', 'a', 'a'], cut: [0, 0], marks: [] } })) });
    // 첫 판에는 가와 나, 둘째 판에는 가뿐이라 그 속의 판 둘(GUID 없음), 셋째는 그렇게 나뉜 남의 파일
    for (const [n, marks, own] of [[1, [mark(p, 0), mark(q, 600)], p], [2, [mark('', 0, 18), mark('', 582, 18)], p], [3, [mark('', 9000, 30, 'cccccccc'), mark('', 9400, 30, 'cccccccc')], '33333333']] as const) {
      const keep = new Keep(Promise.resolve(print(n)), { id: n, name: '장.skp' }, s);
      await keep.open();
      keep.put({ marks: [...marks], parts: part(n, own), done: { list: [{ no: n, mask: 1, at: `${n}`, path: '', own, unit: 1 }] } }, 1000 * n);
    }
    const now = new Keep(Promise.resolve(print(9)), { id: 9, name: '장.skp' }, s);
    await now.open();
    const has = (g: string): boolean => g === p;
    // 지금은 5 m 옮기고 돌려 놓아 자리로는 이어지지 않는다
    const moved = [mark('', 5000, 250, 'bbbbbbbb'), mark('', 5600, 250, 'bbbbbbbb')];
    expect(now.work(() => moved, has)?.rec.done?.list.map((x) => x.no)).toEqual([2]);
    // 가가 다시 가구로 서 있으면 번호와 앞은 가구가 이어지는 첫 판의 것이다
    expect([now.work(() => [mark(p, 0)], has)?.rec.done?.list.map((x) => x.no), now.find(() => [mark(p, 0)], has)?.at]).toEqual([[2], 1000]);
  });
  it('숨겨서 지금 목록에 없는 가구의 번호는 그사이 다른 것을 고쳐도 잃지 않고, 없어졌다고 말하지도 않는다', async () => {
    const s = store();
    const a = await open(row, 1, s);
    a.number('C', 40);
    /** C의 부품을 뺀 목록 */
    const seen = { ...a.list, rows: a.list.rows.flatMap((r) => { const keep = r.nodes.flatMap((n, i) => (r.names[r.who?.[i] ?? 0]!.startsWith('C') ? [] : [[n, r.who?.[i] ?? 0] as const])); return keep.length ? [{ ...r, nodes: keep.map((x) => x[0]), who: keep.map((x) => x[1]), count: keep.length }] : []; }) };
    a.view.set(seen);
    await a.view.ready();
    a.number('A', 7);
    expect([a.view.units.map((u) => u.no), a.inner.missed]).toEqual([[2, 7], null]);
    expect((await open(row, 1, s)).says()).toEqual(['2 B', '40 C', '7 A']);
  });
  it('번호를 적은 이름표를 뽑았으면 고치지 않았어도 기억한다: 왼쪽에 장을 더해도 붙여 둔 번호가 밀리지 않는다', async () => {
    const more: Placed[] = [[group('Z', cabinet('Z', 450)), [-450, 0, 0], I, 30], ...row];
    for (const pin of [false, true]) {
      const s = store();
      const a = await open(row, 1, s);
      if (pin) a.view.pin();
      expect((await open(more, 2, s)).says()).toEqual(pin ? ['1 A', '2 B', '3 C', '4 Z'] : ['1 Z', '2 A', '3 B', '4 C']);
    }
  });
  it('저장하지 못하면 그렇다고 알고 이 창에서만 남는다. 새 판이 적은 것은 건드리지 않고, 모르는 칸과 다른 파일의 것은 남기며, 꽉 차면 오래된 것부터 버린다', async () => {
    for (const [s, n] of [[null, 7], [store(10), 7], [store(), 0]] as const) {
      const a = await open(row, n, s);
      a.number('A', 8);
      expect([a.keep.failed, a.view.kept?.no]).toEqual([true, expect.arrayContaining([8])]);
      a.view.set(a.list);
      await a.view.ready();
      expect(a.says()).toEqual(['2 B', '3 C', '8 A']);
      a.keep.drop();
    }
    const s = store(1100);
    const newer = JSON.stringify({ v: 2, files: { x: 1 } });
    s.m.set(KEEP_KEY, newer);
    const a = await open(row, 7, s);
    a.number('A', 8);
    expect([a.keep.failed, s.m.get(KEEP_KEY)]).toEqual([true, newer]);
    a.keep.drop();
    const key = (n: number): string => n.toString(16).padStart(2, '0').repeat(32);
    s.m.set(KEEP_KEY, JSON.stringify({ v: 1, later: 5, files: { [key(1)]: { t: 1, m: [], pad: 'x'.repeat(400) }, [key(2)]: { t: 2, m: [], pad: 'y'.repeat(400) }, [key(7)]: { t: 0, m: [], also: 6 } } }));
    a.number('A', 6);
    const now = JSON.parse(s.m.get(KEEP_KEY)!) as { later: number; files: Record<string, { also?: number; g?: number[] }> };
    expect([a.keep.failed, now.later, Object.keys(now.files).sort(), now.files[key(7)]!.also, now.files[key(7)]!.g]).toEqual([false, 5, [key(2), key(7)], 6, expect.arrayContaining([6, 2, 3])]);
  });
  it('돌리기와 작업 묶음에 넣을 것도 함께 적고, 갈래마다 따로 고친다. 읽을 수 없는 값은 버린다', async () => {
    const s = store();
    const a = await open(row, 1, s);
    const turns: KeptTurn[] = [['abcdef01', '1', 2], ['abcdef02', '2', 1]];
    a.view.remember(() => ({ turns }));
    a.view.remember(() => ({ pack: { off: ['draw'], finish: true } }));
    await a.view.ready();
    const b = await open(row, 1, s);
    expect([b.seen, b.view.kept?.no]).toEqual([[expect.objectContaining({ turns, pack: { off: ['draw'], finish: true } })], undefined]);
    b.view.remember(() => ({ turns: undefined }));
    await b.view.ready();
    expect((await open(row, 1, s)).seen[0]).not.toHaveProperty('turns');
    const all = JSON.parse(s.m.get(KEEP_KEY)!) as { files: Record<string, { m: unknown[]; g: unknown; r: unknown; p: unknown }> };
    const e = Object.values(all.files)[0]!;
    [e.g, e.r, e.p] = [[1, 'x', 3], [['abcdef01', '3', 1], ['nope', '1', 1]], { x: [5, 'nest'], w: 1 }];
    s.m.set(KEEP_KEY, JSON.stringify(all));
    const c = await open(row, 1, s);
    expect([c.says(), c.view.kept]).toEqual([['1 A', '2 B', '3 C'], { marks: expect.any(Array), pack: { off: ['nest'] } }]);
  });
  it('원재 길이와 톱날 폭은 단위마다, 묶음마다 적은 길이는 지문으로 기억하고, 소수점을 쓰는 법이 다른 언어에서도 같은 길이다', () => {
    const s = store();
    const read: ReadBar = (_, text, comma) => { const l = text.split(';').map((x) => Number(comma ? x.replace(',', '.') : x)); return l.every((v) => v >= 0 && x(v)) ? l : null; };
    const x = Number.isFinite;
    const first = { length: '3600', kerf: '4' };
    saveBars(s, 'mm', false, { length: '2400; 3000.5', kerf: '3', lots: new Map([['abcdef01', '1800'], ['abcdef02', ' ']]) }, read);
    expect(loadBars(s, 'mm', false, first, read)).toEqual({ length: '2400; 3000.5', kerf: '3', lots: new Map([['abcdef01', '1800']]) });
    expect([loadBars(s, 'mm', true, first, read).length, loadBars(s, 'in', false, first, read)]).toEqual(['2400; 3000,5', { ...first, lots: new Map() }]);
    s.m.set('opencad-skp.bars', JSON.stringify({ v: 1, mm: { f: ['x', '-1'], l: [['zz', '5'], 3] } }));
    expect(loadBars(s, 'mm', false, first, read)).toEqual({ ...first, lots: new Map() });
  });
});
