/**
 * 594차: 이미 뽑은 부품 번호를 고친 파일에서 이어 가기(src/app/partnos.ts · partno.ts · src/convert/partprint.ts)와, 넓히거나 선반을 더해도 돌리지 않은 가구의 앞(src/app/keep.ts stood).
 * 답은 지은 표에서 바로 낸다: 판마다 세 치수를 알고 짓고, 치수가 같은 판이 같은 부품이다. 무작위 모형과 견준 것은 README가 말한다. 화면은 tests/app/apart589.test.ts
 */
import { describe, expect, it } from 'vitest';
import { createDoc } from '../../src/app/doc';
import { readRows } from '../../src/app/drawview';
import { plainText } from '../../src/app/filetext';
import { FurnView } from '../../src/app/furnview';
import { Keep } from '../../src/app/keep';
import { KEEP_KEY } from '../../src/app/keepkey';
import { missedLines, partLines, type Missed } from '../../src/app/keepview';
import { joinName } from '../../src/app/joinview';
import { labelTexts } from '../../src/app/labelview';
import { nestCsv, sheetSvg } from '../../src/app/nestview';
import { noOf } from '../../src/app/partno';
import { type KeptParts, numbering, packParts, type PartDiff, pinned, readParts } from '../../src/app/partnos';
import { platesCsv } from '../../src/app/platesview';
import type { PartPrints, PlateJoin, PlateList, PlateRow, PlateVersus } from '../../src/app/protocol';
import { DEFAULT_UNITS } from '../../src/app/units';
import { versusSay } from '../../src/app/versusview';
import { allNumbers } from '../../src/app/worksum';
import { nestDxfSteps } from '../../src/convert/nestdxf';
import { nestSteps } from '../../src/convert/nest';
import { plateNames } from '../../src/convert/platelay';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { barCase, barModel, circle, holed } from '../barents';
import { spin } from '../plateents';
import { run } from '../sizeents';
import { type Board, cabinet, type Group, type Placed, suites } from '../suites';
import { type Model, vffOf } from '../twowriters';
import { compared, versusCase } from '../versusents';

const store = (most = Infinity): Storage & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { if (v.length > most) throw new DOMException('꽉 참', 'QuotaExceededError'); m.set(k, v); } } as unknown as Storage & { m: Map<string, string> };
};
const print = (n: number): ArrayBuffer => new Uint8Array(32).fill(n).buffer;
const sheet = (bytes: Uint8Array, guess = false): { scene: ReturnType<typeof skpToScene>; list: PlateList; prints: PartPrints } => {
  const scene = skpToScene(bytes, { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true, placements: true });
  const r = sceneToPlates(scene, 'a.skp', { ...openingScope(scene), plates: { label: '{0}', bar: '{0}', guess } });
  return { scene, list: r.plates as PlateList, prints: r.prints! };
};
interface Inner { chunks: { own: number[] }[]; no: number[]; missed: Missed | null; diff(): PartDiff | null; number(k: number, n: number): void; forget(): void; back(): Promise<void> }
let docs = 0;
/** 파일을 열고 판 부품 탭처럼 번호를 목록에 적는다 */
const open = async (placed: readonly Placed[], n: number, storage: Storage, { name = '주방.skp', some = false, cut = (l: PlateList, p: PartPrints): [PlateList, PartPrints] => [l, p] } = {}) => {
  const got = sheet(suites(placed));
  const [list, prints] = cut(got.list, got.prints);
  const d = Object.assign(createDoc(name, 1, { scene: got.scene } as never), { id: 1000 + ++docs });
  const view: FurnView = new FurnView({ changed() {}, show() {}, light() {}, number: (nos) => list.rows.forEach((r, i) => { if (nos) r.no = nos[i]!; else delete r.no; }) }, d, new Keep(Promise.resolve(print(n)), d, storage));
  view.set(list, prints, some);
  await view.numbered();
  const at = Object.fromEntries(list.rows.map((r, i) => [r.size.join('×'), noOf(list.rows, i)]));
  await view.ready();
  const inner = view as unknown as Inner;
  return { view, inner, list, prints, at, said: (): string[] => { const x = inner.diff(); return x ? partLines(x).map(plainText) : []; } };
};
const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const group = (name: string, boards = cabinet(name, 600)): Group => ({ name, boards });
const [A, B, C] = [group('A'), group('B', cabinet('B', 800)), group('C', cabinet('C', 500))];
const first: Placed[] = [[A, [0, 0, 0], I, 1], [B, [600, 0, 0], I, 2], [C, [1400, 0, 0], I, 3]];
/** B를 넓히고 C를 지우고 A를 하나 더 놓고, 낱판 하나를 새로: 모두 돌려 놓는다 */
const later: Placed[] = [[['새 판', [0, 0, 0], [900, 300, 25]], [0, 0, 900], I, 8], [A, [0, 0, 0], spin(17), 1], [group('B', cabinet('B', 850)), [3000, 0, 0], I, 2], [A, [6000, 0, 0], spin(180), 9]];
/** 판의 세 치수(큰 것부터) → 수. 답은 이것으로만 낸다 */
const table = (...l: readonly (readonly Board[])[]): Record<string, number> => l.flat().map(([, , s]) => [...s].sort((a, b) => b - a).join('×')).reduce<Record<string, number>>((o, k) => ({ ...o, [k]: (o[k] ?? 0) + 1 }), {});

describe('594차: 뽑은 부품 번호를 고친 파일에서 이어 간다', () => {
  it('그대로인 부품은 같은 번호, 달라졌거나 새로 생긴 것은 앞에 쓰지 않은 번호다. 없어진 번호와 달라진 개수를 말하고, 지운 부품이 돌아오면 전의 번호다', async () => {
    const s = store();
    const a = await open(first, 1, s);
    const [was, now] = [table(A.boards!, B.boards!, C.boards!), table(A.boards!, A.boards!, cabinet('B', 850), [['새 판', [0, 0, 0], [900, 300, 25]]])];
    expect([a.at, a.said(), s.m.size]).toEqual([Object.fromEntries(Object.keys(a.at).map((k, i) => [k, i + 1])), [], 0]);
    expect(Object.keys(a.at).sort()).toEqual(Object.keys(was).sort());
    // 뽑지 않은 번호는 기억하지 않는다
    const loose = await open(later, 2, s);
    expect(Object.values(loose.at)).toEqual(Object.keys(now).map((_, i) => i + 1));
    a.view.pinParts();
    expect(s.m.get(KEEP_KEY)).not.toMatch(/옆판|주방/);
    const most = Object.keys(was).length;
    const b = await open(later, 2, s);
    const stay = Object.keys(now).filter((k) => k in was);
    const fresh = Object.keys(now).filter((k) => !(k in was));
    expect(stay.map((k) => b.at[k])).toEqual(stay.map((k) => a.at[k]));
    expect(fresh.map((k) => b.at[k]).sort((x, y) => x! - y!)).toEqual(fresh.map((_, i) => most + 1 + i));
    const gone = Object.keys(was).filter((k) => !(k in now)).map((k) => a.at[k]!).sort((x, y) => x - y);
    const run_ = (l: number[]): string => l.reduce<number[][]>((o, v) => (o.at(-1)?.at(-1) === v - 1 ? (o.at(-1)!.push(v), o) : [...o, [v]]), []).map((g) => (g.length > 1 ? `${g[0]}~${g.at(-1)}` : `${g[0]}`)).join(', ');
    const counts = stay.filter((k) => was[k] !== now[k]).sort((x, y) => a.at[x]! - a.at[y]!).map((k) => `${a.at[k]} (${was[k]} → ${now[k]})`).join(', ');
    expect(b.said()).toEqual([`달라졌거나 새로 생겨 새 번호를 붙인 부품: ${run_(fresh.map((_, i) => most + 1 + i))}`, `지금 목록에 없는 부품 번호: ${run_(gone)}`, `개수가 달라진 부품 번호(앞의 개수 → 지금 개수): ${counts}`]);
    // 뽑기 전에 다시 열어도 같은 말을 하고, 뽑고 나면 말할 것이 없다
    expect((await open(later, 2, s)).said()).toEqual(b.said());
    b.view.pinParts();
    expect([b.said(), (await open(later, 2, s)).at]).toEqual([[], b.at]);
    // 앞의 파일은 잊었어도 고친 파일이 앞의 번호까지 안다
    const all = JSON.parse(s.m.get(KEEP_KEY)!) as { files: Record<string, unknown> };
    delete all.files['01'.repeat(32)];
    s.m.set(KEEP_KEY, JSON.stringify(all));
    expect((await open([...first, [['또', [0, 0, 0], [777, 333, 25]], [0, 0, 900], I, 7]], 3, s)).at).toEqual({ ...a.at, '777×333×25': most + fresh.length + 1 });
  });
  it('숨겨서 목록에 없는 부품은 없어졌다고 말하지 않고 다시 보이면 전의 번호다. 고른 것만 찾아도 번호가 같고 개수를 줄이지 않는다. 지우면 목록의 차례로 돌아가고 되돌릴 수 있다', async () => {
    const s = store();
    const board = (name: string, size: Board[2], guid: number, x: number): Placed => [[name, [0, 0, 0], size], [x, 0, 0], I, guid];
    const placed: Placed[] = [board('가', [500, 300, 18], 1, 0), board('나', [400, 300, 18], 2, 600), board('나', [400, 300, 18], 3, 1200), board('다', [350, 200, 18], 4, 1800)];
    const a = await open(placed, 1, s);
    a.view.pinParts();
    expect(a.at).toEqual({ '500×300×18': 1, '400×300×18': 2, '350×200×18': 3 });
    const only = (keep: (r: PlateRow) => boolean) => (l: PlateList, p: PartPrints): [PlateList, PartPrints] => { const at = l.rows.flatMap((r, i) => (keep(r) ? [i] : [])); return [{ ...l, rows: at.map((i) => l.rows[i]!) }, { ...p, rows: at.map((i) => p.rows[i]!) }]; };
    // 고친 파일에서 가를 숨기고 다를 넓혔다
    const next = [...placed.slice(0, 3), board('다', [360, 200, 18], 4, 1800)];
    const b = await open(next, 2, s, { cut: only((r) => r.size[0] !== 500) });
    expect([b.at, b.said()]).toEqual([{ '400×300×18': 2, '360×200×18': 4 }, ['달라졌거나 새로 생겨 새 번호를 붙인 부품: 4', '지금 목록에 없는 부품 번호: 3']]);
    b.view.pinParts();
    expect((await open(next, 2, s)).at).toEqual({ '500×300×18': 1, '400×300×18': 2, '360×200×18': 4 });
    const one = await open(next, 2, s, { some: true, cut: (l, p) => { const [m, q] = only((r) => r.size[0] === 400)(l, p); return [{ ...m, rows: m.rows.map((r) => ({ ...r, nodes: r.nodes.slice(0, 1), count: 1 })) }, q]; } });
    one.view.pinParts();
    expect([one.at, one.said(), (await open(next, 2, s)).said()]).toEqual([{ '400×300×18': 2 }, [], []]);
    one.inner.forget();
    expect(noOf(one.list.rows, 0)).toBe(1);
    await one.inner.back();
    expect(noOf(one.list.rows, 0)).toBe(2);
  });
  it('두 판 견주기의 「그대로인 부품」과 같은 말을 한다. 각재는 돌리고 뒤집고 이웃한 면을 앞으로 놓아도 같은 번호다', async () => {
    let seed = 18;
    const roll = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const wrong: unknown[] = [];
    let same = 0;
    const kept = (x: ReturnType<typeof sheet>): KeptParts => readParts(JSON.parse(JSON.stringify(packParts(pinned(x.list.rows, x.prints, null, () => '', false).kept))))!;
    const carry = (was: Model, now: Model) => { const [p, q] = [sheet(vffOf(was)), sheet(vffOf(now))]; return { q, got: run(numbering(q.list.rows, q.prints, [kept(p)], false))! }; };
    for (let k = 0; k < 4; k++) {
      const c = versusCase(roll);
      const { items } = await compared(c.was, c.now);
      const want = new Map(items.flatMap((x) => (x.what === 'same' || x.what === 'count' ? [[x.now[0]!.row, x.was[0]!.row + 1] as const] : [])));
      const { q, got } = carry(c.was, c.now);
      q.list.rows.forEach((_, i) => { if (got.from[i]) same++; if ((got.from[i]?.no ?? null) !== (want.get(i) ?? null)) wrong.push([k, i, want.get(i), got.from[i]?.no]); });
    }
    expect([wrong, same > 15]).toEqual([[], true]);
    const bar = barCase(roll);
    const [p, q] = [barModel(bar, () => 0.35).model, barModel(bar, () => 0.6).model];
    expect(carry(p, q).got.from.map((x) => x?.no)).toEqual(sheet(vffOf(q)).list.rows.map((_, i) => i + 1));
  });
  it('같은 파일에서 「원처럼 그려진 다각형을 원 · 호로」를 켜도 번호가 그대로다. 다른 파일이면 읽은 꼴이 달라 새 번호다', () => {
    const ents = holed([400, 300, 18], [{ on: 'z+', ring: circle(80, 60, 20) }]);
    const bytes = vffOf({ defs: [{ name: '민판', kind: 'component', ents: holed([500, 300, 18], []) }, { name: '구멍', kind: 'component', ents }], root: { insts: [0, 1].map((def) => ({ kind: 'component' as const, def, m: [...I, 40 * def, 0, 0, 1] })) }, options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]] } as unknown as Model);
    const [off, on] = [sheet(bytes), sheet(bytes, true)];
    const { kept } = pinned(off.list.rows, off.prints, null, () => '', false);
    expect([on.list.guessed, ...[true, false].map((own) => run(numbering(on.list.rows, on.prints, [kept], own))!.nos)]).toEqual([1, [1, 2], [1, 3]]);
  });
  it('번호를 적는 데가 모두 이어받은 번호를 쓰고, 번호를 치는 칸도 그 번호로 찾는다', async () => {
    const { list } = sheet(suites([[A]]));
    const nos = [7, 3, 12];
    expect(list.rows).toHaveLength(nos.length);
    list.rows.forEach((r, i) => (r.no = nos[i]!));
    const { rows } = list;
    const col = (csv: string, k: number): number[] => csv.trim().split('\r\n').slice(1).map((x) => x.split(',')[k]!).filter(Boolean).map(Number);
    const plan = run(nestSteps(rows, { length: 2440, width: 1220, kerf: 4, trim: 10, turn: false }, new Map(), new Map(), null, new Map()));
    const uniq = (l: readonly number[]): number[] => [...new Set(l)].sort((x, y) => x - y);
    const pieces = plan.groups.flatMap((g) => g.sheets.flatMap((x) => x.pieces.map((q) => nos[q.row]!)));
    const dxf = run(nestDxfSteps(plan, rows.map(() => []), rows.map((r) => r.size), 'mm', { nos, names: rows.map(() => 'P'), sheet: () => '' }));
    const svg = plan.groups.flatMap((g) => g.sheets).map((x) => sheetSvg(x, 2440, 1220, [], null, undefined, (row) => noOf(rows, row))).join('');
    expect([
      col(platesCsv(list, DEFAULT_UNITS, 'ko'), 0),
      uniq(labelTexts(list, DEFAULT_UNITS, () => false).map((t) => Number(t.no))),
      plateNames(rows, 'mm', '{0}', '-').map(([x]) => Number.parseInt(x!, 10)),
      col(nestCsv(plan, rows, DEFAULT_UNITS, 'ko'), 1),
      [...dxf.matchAll(/\n(\d+)(?:\. P)?\r?\n/g)].map((m) => Number(m[1])).filter((v) => nos.includes(v)).length >= pieces.length,
      uniq([...svg.matchAll(/<text[^>]*>(\d+)</g)].map((m) => Number(m[1]))),
      allNumbers([0, 1, 2], nos),
      plainText(joinName(list, { join: { a: [0, 0], b: [1, 1], kind: 'edge' } as unknown as PlateJoin, look: false })).replace(/[^\d[\]/ ]/g, '').replace(/ +/g, ' ').trim(),
      [readRows('3~7', 3, nos), readRows('12', 3, nos), readRows('4', 3, nos), readRows('4~6', 3, nos), readRows('', 3, nos)],
    ]).toEqual([nos, [3, 7, 12], nos, pieces, true, uniq(pieces), '3, 7, 12', '7 [1/2] 3 [2/2]', [[0, 1], [2], null, null, [0, 1, 2]]]);
    // 앞 판에서 뽑은 적이 없는 부품은 번호 대신 「–」
    const old = { rows: rows.map((r, i) => ({ ...r, no: [9, 0, 4][i]! })) };
    const side = (row: number): { row: number; n: number } => ({ row, n: 1 });
    expect([versusSay(old, list, { what: 'same', was: [side(0)], now: [side(2)] }, DEFAULT_UNITS).no, versusSay(old, list, { what: 'gone', was: [side(1)], now: [] }, DEFAULT_UNITS).no]).toEqual(['9 → 12', '– →']);
  });
  it('견주는 앞 판의 번호는 그 파일에서 뽑은 것이다. 뽑은 적이 없는 파일이면 그 목록의 차례 그대로다', async () => {
    const s = store();
    const a = await open(first, 1, s);
    a.view.pinParts();
    const b = await open(later, 2, s);
    b.view.pinParts();
    const old = async (n: number, placed: readonly Placed[]): Promise<(number | undefined)[]> => { const { list, prints } = sheet(suites(placed)); await b.view.older({ rows: list.rows, items: [], print: print(n), prints } as PlateVersus); return list.rows.map((r) => r.no); };
    expect(await old(1, [first[2]!, first[0]!])).toEqual(sheet(suites([first[2]!, first[0]!])).list.rows.map((r) => a.at[r.size.join('×')]));
    expect(await old(2, [[['처음 보는 판', [0, 0, 0], [999, 111, 25]]]])).toEqual([0]);
    expect(await old(5, first)).toEqual(a.list.rows.map(() => undefined));
  });
  it('자리가 모자라면 오래된 파일의 부품 번호부터 버리고, 이 파일의 번호만으로 넘치면 가구의 것만 둔다. 읽지 못하면 이어 가지 않는다', async () => {
    const s = store();
    const a = await open(first, 1, s);
    a.view.pinParts();
    const text = s.m.get(KEEP_KEY)!;
    const files = (): Record<string, { q?: { l: unknown[][] }; g?: unknown }> => (JSON.parse(s.m.get(KEEP_KEY)!) as { files: Record<string, never> }).files;
    const size = files()['01'.repeat(32)]!.q!.l.length;
    expect(size).toBe(a.list.rows.length);
    const tight = store(text.length - 200);
    const c = await open(first, 1, tight);
    c.inner.number(0, 9);
    c.view.pinParts();
    const kept = Object.values((JSON.parse(tight.m.get(KEEP_KEY)!) as { files: Record<string, { q?: unknown; g?: number[] }> }).files)[0]!;
    expect([kept.q, kept.g!.includes(9), (c.view as unknown as { keep: Keep }).keep.failed]).toEqual([undefined, true, true]);
    (c.view as unknown as { keep: Keep }).keep.drop();
    // 앞의 파일의 번호를 넣은 채로는 넘친다
    const two = store(Math.round(1.6 * text.length));
    (await open(first, 1, two)).view.pinParts();
    (await open([[A, [0, 0, 0], I, 11], [B, [600, 0, 0], I, 12], [C, [1400, 0, 0], I, 13]], 4, two, { name: '다른 집.skp' })).view.pinParts();
    const left = (JSON.parse(two.m.get(KEEP_KEY)!) as { files: Record<string, { q?: unknown }> }).files;
    expect([!!left['01'.repeat(32)]?.q, !!left['04'.repeat(32)]!.q]).toEqual([false, true]);
    const [k, e] = Object.entries(files())[0]!;
    for (const spoil of [(l: unknown[][]) => (l[0]![0] = l[1]![0]), (l: unknown[][]) => (l[1]![4] = [1, 2]), (l: unknown[][]) => (l[1]![7] = [['OUTLINE', 0, 0, 5, 1, 2]])]) {
      const q = structuredClone(e.q!);
      spoil(q.l);
      expect(readParts(q)).toBe(null);
    }
    expect(k).toHaveLength(64);
  });
});

describe('594차: 고친 가구의 앞', () => {
  const side = (view: FurnView, no: number): number => view.sideOf(view.units.find((u) => u.no === no)!);
  /** 판마다 GUID가 있는 장. ids: 첫 판의 GUID, turned: 묶음은 두고 안의 것을 모두 180° 돌림 */
  const own = (name: string, W: number, ids: number, more: readonly Board[] = [], turned = false): Group => ({ name, kids: [...cabinet(name, W), ...more].map((b, k): Placed => [b, turned ? [W - b[1][0], 500 - b[1][1], b[1][2]] : b[1], turned ? spin(180) : I, ids + k]) });
  it('넓히거나 선반을 더해도 돌리지 않았으면 남고, 돌렸거나 묶음 안에서 돌렸으면 비우고 말한다. 45°로 놓인 것도 같은 쪽을 본다', async () => {
    const s = store();
    const [r45, at] = [spin(45), (x: number): [number, number, number] => [x, 0, 0]];
    const a = await open([[own('A', 600, 20), at(0), I, 1], [own('B', 600, 30), at(1000), I, 2], [own('C', 600, 40), at(2000), I, 3], [own('D', 600, 50), at(4000), r45, 4], [own('E', 600, 60), at(6000), I, 5]], 1, s);
    const nos = a.view.units.map((u) => u.no);
    expect(nos).toEqual([1, 2, 3, 4, 5]);
    for (const u of a.view.units) a.view.face(u, 1);
    const shelf: Board = ['선반', [18, 0, 300], [564, 400, 18]];
    const b = await open([[own('A', 700, 20), at(0), I, 1], [own('B', 600, 30, [shelf]), at(1000), I, 2], [own('C', 650, 40), at(2700), spin(180), 3], [own('D', 720, 50), at(4000), r45, 4], [own('E', 650, 60, [], true), at(6000), I, 5]], 2, s);
    expect([[1, 2, 4].map((n) => side(b.view, n)), missedLines(b.inner.missed!, DEFAULT_UNITS).map(plainText)]).toEqual([[1, 1, 1], ['모양이나 놓인 방향이 달라져 앞으로 볼 쪽을 되살리지 않은 가구: 3, 5']]);
  });
});
