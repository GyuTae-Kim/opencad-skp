/**
 * 628차: 고친 가구를 한 번 더 고칠 때의 셈 — 부품의 이음(src/app/origins.ts), 구멍의 자리(holejob.ts planksOf · here · aslant), 가구의 번호와 앞(furnview.ts past), 뒤집히거나 나뉜 면(src/convert/fit.ts), 차례로 한 목록(platesjob.ts past), 기억(keep.ts). 화면은 tests/app/deeds628.test.ts
 * 답은 손으로 셈한 것이다. 무작위로 지은 것과 견주는 것은 저장소에 넣지 않았다
 */
import { describe, expect, it } from 'vitest';
import { modelOf } from '../src/app/checkjob';
import { createDoc, type SkpDoc } from '../src/app/doc';
import { FurnView } from '../src/app/furnview';
import { aslant, boardOf, cutOf, here, planksOf } from '../src/app/holejob';
import type { KeptHole } from '../src/app/holestore';
import { Keep, type Kept } from '../src/app/keep';
import type { FitAsk, PlateList } from '../src/app/protocol';
import { movedBy, outsOf, type Shape, shapeOf } from '../src/app/topjob';
import { nodeName } from '../src/app/tree';
import { fittedPlates, sceneToPlates } from '../src/convert/platesjob';
import type { Frame } from '../src/convert/unmake';
import { run } from './boxes';
import { cabinet, type Group, kitchen, type Part } from './deedents';
import { type Scene, scopeOf } from './finishents';

const PLAIN: Frame = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const hole = (more: Partial<KeptHole>): KeptHole => ({ id: '', shape: 'round', x: 300, y: 200, w: 60, h: null, r: null, far: [false, false], all: false, ...more });
type Made = Awaited<ReturnType<typeof fittedPlates>>;
/** 한 단계의 가구: 목록과 문서, 가구 나누기, 모형 */
interface Stage { list: PlateList; furn: FurnView; model: ReturnType<typeof modelOf> extends Generator<unknown, infer M> ? M : never; past: FitAsk[]; name(k: number): string }
const stage = async (scene: Scene, from?: { up: Stage; made: Made; ask: FitAsk }): Promise<Stage> => {
  const scope = scopeOf(scene);
  const list = (from ? from.made.plates : sceneToPlates(scene, 'a.skp', scope).plates) as PlateList;
  const now = from ? ({ ...scene, ...from.made.made, meta: { ...scene.meta, ...from.made.made!.meta } } as Scene) : scene;
  const d: SkpDoc = createDoc('a.skp', 1, { scene: now } as never);
  const furn = new FurnView({ changed() {}, show() {}, light() {}, ...(from ? { past: { furn: from.up.furn, pieces: [...(from.ask.splits ?? []).flatMap((x) => x.pieces.map(() => x.i)), ...from.ask.adds.map(() => -1)] } } : {}) }, d);
  furn.set(list, null);
  await furn.ready();
  const model = run(modelOf(d, list, furn, []));
  return { list, furn, model, past: from ? [...from.up.past, from.ask] : [], name: (k) => { const { node, path } = furn.aparts[model.aparts[k]![0]!]!; return nodeName(d.tree!, node >= 0 ? node : path.at(-1)!); } };
};
const go = async (scene: Scene, up: Stage, ask: FitAsk): Promise<{ made: Made; next: Stage }> => { const scope = scopeOf(scene); const made = await fittedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, fit: ask, past: up.past } }); return { made, next: await stage(scene, { up, made, ask }) }; };
/** 상판을 벽까지: 왼쪽으로 뒤 l0 · 앞 l1, 뒤로 b, 오른쪽으로 r */
const trim = (s: Stage, name: string, [x, y, w, dp]: readonly number[], [l0, l1, b, r]: readonly number[]): FitAsk => ({ adds: [], cuts: [], trims: s.model.solids.flatMap((_, k) => (s.name(k) === name && planksOf(s.model, s.list, s.furn).planks.some((p) => p.k === k && Math.abs(p.board.lo[0] + s.model.base[0]! * s.model.mm - x!) < 1) ? [{ i: s.model.aparts[k]![0]!, u: [1, 0, 0] as [number, number, number], n: [0, -1, 0] as [number, number, number], box: [x!, x! + w!, -(y! + dp!), -y!] as [number, number, number, number], back: [[x! - 50, b!], [x! + w! + 50, b!]] as [number, number][], left: [l0!, l1!] as [number, number], right: [r!, r!] as [number, number] }] : [])) });
const rows = (l: PlateList): string[] => l.rows.map((r) => `${r.names.join('+')} ×${r.count} ${r.size.map((v) => Math.round(v * 10) / 10).join('×')} 구멍 ${r.holes}`).sort();

describe('628차: 고친 가구의 부품', () => {
  it('한 장만 벽에 맞춰 깎여도 「같은 판 모두에」는 두 상판 모두이고, 자리는 가구의 같은 데다. 비스듬한 끝에서는 구멍과 같은 줄의 거리도 말한다', async () => {
    const tops: Part[] = [['상판', [0, 0, 720], [600, 560, 30]], ['상판', [600, 0, 720], [600, 560, 30]]];
    const scene = kitchen([['A장', [0, 0, 0], cabinet('A', 600)], ['B장', [600, 0, 0], cabinet('B', 600)]], tops);
    const s0 = await stage(scene);
    const first = planksOf(s0.model, s0.list, s0.furn).planks.filter((p) => p.board.a === 2 && p.loose);
    const one = first.find((p) => p.board.lo[0] + s0.model.base[0]! * s0.model.mm < 1)!;
    // 왼쪽 상판의 왼쪽 끝이 뒤에서 4, 앞에서 24 나간다: 가장 나온 데는 −24
    const { made, next } = await go(scene, s0, trim(s0, '상판', [0, 0, 600, 560], [4, 24, 0, 0]));
    const { planks } = planksOf(next.model, next.list, next.furn);
    const same = planks.find((p) => p.id === one.id)!;
    const all = planks.filter((p) => p.like[0] === same.like[0] && p.board.a === 2);
    const own = all.map((p) => here(hole({ id: one.id, all: true }), p)).map((x) => [x.x, x.y].map((v) => Math.round(v! * 100) / 100)).sort((p, q) => q[0]! - p[0]!);
    expect([rows(made.plates as PlateList).filter((x) => /상판/.test(x)), first.length, all.length, own]).toEqual([['상판 ×1 600×560×30 구멍 0', '상판 ×1 624×560×30 구멍 0'], 2, 2, [[324, 200], [300, 200]]]);
    // 앞에서 200 되는 줄의 끝은 −(24 − 20 × 200/560)이고 구멍은 300에 있다
    const mine = here(hole({ id: one.id }), same);
    expect((aslant(mine, same.board, next.model.units[same.unit]!.sight.of(same.k)) as (number | null)[]).map((v) => v && Math.round(v * 10) / 10)).toEqual([Math.round((300 + 24 - (20 * 200) / 560) * 10) / 10, null]);
    // 상판의 밖은 살이 없다
    expect(aslant({ ...mine, y: 700 }, same.board, next.model.units[same.unit]!.sight.of(same.k))).toBe('bare');
  });
  it('한 그룹에 낱장으로 그린 판은 크기가 바뀌어 차례가 밀려도 같은 판이다', async () => {
    // 폭 720 · 740인 두 판: 앞의 것이 벽까지 40 넓어지면 목록의 차례가 바뀐다
    const boxes: Part[] = [['가', [0, 0, 0], [720, 400, 18]], ['나', [0, 0, 100], [740, 400, 18]], ['옆', [0, 0, 200], [18, 400, 300]]];
    const scene = kitchen([['묶음', [0, 0, 0], boxes]]);
    const s0 = await stage(scene);
    const at = (s: Stage, z: number): string => planksOf(s.model, s.list, s.furn).planks.find((p) => Math.abs(p.board.lo[2] + s.model.base[2]! * s.model.mm - z) < 1 && p.board.a === 2)!.id;
    const { next } = await go(scene, s0, trim(s0, '가', [0, 0, 720, 400], [0, 0, 0, 40]));
    const order = (s: Stage): string[] => s.list.rows.map((r) => r.names[0]!);
    expect([order(s0).slice(0, 2), order(next).slice(0, 2), at(s0, 0) === at(next, 0), at(s0, 100) === at(next, 100), at(s0, 0) !== at(s0, 100)]).toEqual([['나', '가'], ['가', '나'], true, true, true]);
  });
  it('토막은 처음 상판이 든 가구의 것이고 앞과 틀도 처음 그대로다. 눕혀 켤 필러의 각은 구멍을 더한 뒤에도 남는다', async () => {
    const group = (k: string, x: number, parts: readonly Part[]): Group => [`${k}장`, [x, 0, 0], parts];
    const scene = kitchen([group('A', 0, [...cabinet('A', 600), ['상판', [0, -20, 720], [600, 580, 30]]]), group('B', 600, cabinet('B', 800))]);
    const s0 = await stage(scene);
    const top = s0.model.solids.findIndex((_, k) => s0.name(k) === '상판');
    const i = s0.model.aparts[top]![0]!;
    // 사람이 고른 앞도 따른다: 필러를 더한 가구에서 다시 짐작하지 않는다
    const own = await stage(scene);
    own.furn.face(own.furn.units[1]!, 3);
    const { next: faced } = await go(scene, own, { adds: [], cuts: [cutOf(hole({ x: 100, y: 100 }), boardOf({ lo: [0, -20, 720], hi: [600, 560, 750] }, [600, 580, 30])!, i, PLAIN, [0, 0, 0], 1)] });
    expect(faced.furn.units.map((u) => run(faced.furn.facing(u)))).toEqual([run(own.furn.facing(own.furn.units[0]!)), 3]);
    const ring = (a: number, b: number): [number, number, number][] => [[a, -20, 750], [b, -20, 750], [b, 560, 750], [a, 560, 750]];
    const filler = { name: '왼쪽 필러', mat: '', ring: [[-20, 0, 0], [0, 0, 0], [0, 0, 700], [-20, 0, 700]] as [number, number, number][], back: [[-15, 18, 0], [0, 18, 0], [0, 18, 700], [-15, 18, 700]] as [number, number, number][], n: [0, -1, 0] as [number, number, number], thick: 18, bevel: { at: [-20, 0, 350] as [number, number, number], deg: 15.5 } };
    const { made, next } = await go(scene, s0, { adds: [filler], cuts: [] });
    expect(made.fitted!.bevels?.map((x) => x.deg)).toEqual([15.5]);
    const { made: cut, next: last } = await go(scene, next, { adds: [], cuts: [], splits: [{ i: next.furn.aparts.findIndex((a) => a.node === s0.furn.aparts[i]!.node), chords: [[[250, -20, 750], [250, 560, 750]]], pieces: [{ name: '상판 1/2', ring: ring(0, 250) }, { name: '상판 2/2', ring: ring(250, 600) }] }] });
    const unit = (s: Stage, name: RegExp): (number | null)[] => s.model.solids.flatMap((_, k) => { const a = s.furn.aparts[s.model.aparts[k]![0]!]!; return name.test(s.name(k)) ? [s.furn.owner(a.row, a.nth)?.no ?? null] : []; });
    expect([cut.fitted!.bevels?.map((x) => x.deg), unit(s0, /상판/), unit(last, /상판 \d/), unit(last, /필러/), last.furn.units.length, last.model.units.map((u, k) => u.sight.frame.flat().every((v, c) => v === s0.model.units[k]!.sight.frame.flat()[c]))]).toEqual([[15.5], [1], [1, 1], [null], 2, [true, true]]);
  });
  it('안팎이 뒤집혀 그려졌거나 윗면이 나뉜 상판에도 구멍을 내고 벽까지 깎고 나눈다. 뒤집힌 판은 그린 쪽 그대로 남는다', async () => {
    for (const how of ['turned', 'split'] as const) {
      const scene = kitchen([['A장', [0, 0, 0], cabinet('A', 1200)]], [['상판', [0, 0, 720], [1200, 600, 30], how]]);
      const s0 = await stage(scene);
      const i = s0.model.aparts[s0.model.solids.findIndex((_, k) => s0.name(k) === '상판')]![0]!;
      // 나뉜 금(480) 위에 걸친 구멍
      const board = boardOf({ lo: [0, 0, 720], hi: [1200, 600, 750] }, [1200, 600, 30])!;
      const { made, next } = await go(scene, s0, { adds: [], cuts: [cutOf(hole({ x: 480, y: 300 }), board, i, PLAIN, [0, 0, 0], 1)] });
      const { made: wide, next: s2 } = await go(scene, next, { ...trim(next, '상판', [0, 0, 1200, 600], [10, 10, 5, 0]) });
      const j = s2.model.aparts[s2.model.solids.findIndex((_, k) => s2.name(k) === '상판')]![0]!;
      const ring = (a: number, b: number): [number, number, number][] => [[a, 0, 750], [b, 0, 750], [b, 605, 750], [a, 605, 750]];
      const { made: cut } = await go(scene, s2, { adds: [], cuts: [], splits: [{ i: j, chords: [[[700, 0, 750], [700, 605, 750]]], pieces: [{ name: '상판 1/2', ring: ring(-10, 700) }, { name: '상판 2/2', ring: ring(700, 1200) }] }] });
      const tops = (m: Made): string[] => rows(m.plates as PlateList).filter((x) => /상판/.test(x));
      expect([how, made.fitted!.stops, tops(made), wide.fitted!.kept ?? [], tops(wide), cut.fitted!.unsplit ?? [], tops(cut)]).toEqual([how, [], ['상판 ×1 1200×600×30 구멍 1'], [], ['상판 ×1 1210×605×30 구멍 1'], [], ['상판 1/2 ×1 710×605×30 구멍 1', '상판 2/2 ×1 605×500×30 구멍 0']]);
      // 그 부품의 부피의 부호: 뒤집혀 그린 것은 0보다 작다
      const { solids } = next.model;
      const { tris: t } = solids[next.model.aparts.findIndex((l) => next.furn.aparts[l[0]!]!.node === s0.furn.aparts[i]!.node)]!;
      let v = 0;
      for (let k = 0; k < t.length; k += 9) v += (t[k]! * (t[k + 4]! * t[k + 8]! - t[k + 5]! * t[k + 7]!) - t[k + 1]! * (t[k + 3]! * t[k + 8]! - t[k + 5]! * t[k + 6]!) + t[k + 2]! * (t[k + 3]! * t[k + 7]! - t[k + 4]! * t[k + 6]!)) / 6;
      expect(Math.round(v / 1e4)).toBe(Math.round(((how === 'turned' ? -1 : 1) * 30 * (1200 * 600 - 48 * 0.5 * 30 * 30 * Math.sin((2 * Math.PI) / 48))) / 1e4));
    }
  });
  it('이음의 자리는 처음 모형의 앞 변에서 기억한다: 앞 왼쪽 귀가 12 나가면 12 더한 자리다', () => {
    const at = (x0: number): Shape => shapeOf({ ring: [[x0, 0], [2000, 0], [2000, 600], [x0 + 5, 600]] }, [0, -1]) as Shape;
    const out = outsOf(at(0), at(-12));
    expect([out, movedBy([{ leg: 0, s: 800 }, { at: 0, how: 'mitre' }], out, 1), movedBy([{ leg: 0, s: 812 }], out, -1), outsOf(null, at(-12))]).toEqual([[12], [{ leg: 0, s: 812 }, { at: 0, how: 'mitre' }], [{ leg: 0, s: 800 }], [0]]);
  });
});

describe('628차: 고친 것의 기억', () => {
  const memory = (): Storage => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } as unknown as Storage; };
  const open = async (storage: Storage, id: number, print: number): Promise<Keep> => { const k = new Keep(Promise.resolve(new Uint8Array(32).fill(print).buffer), { id, name: 'a.skp' }, storage); await k.open(); return k; };
  const part = (more: Partial<Kept>): Kept => ({ marks: [], ...more });
  it('마지막 구멍과 이음을 지우면 다시 열어도 되살아나지 않는다. 모르는 칸은 그대로 둔다', async () => {
    const storage = memory();
    const a = await open(storage, 1, 7);
    a.put(part({ goods: ['0123abcd'], holes: [hole({ id: '0123abcd' })], tops: [{ id: '0123abcd', seams: [{ leg: 0, s: -5 }], off: false }], deeds: ['hole', 'top'] }), 1000);
    const raw = JSON.parse(storage.getItem('opencad-skp.by-file')!) as { files: Record<string, Record<string, unknown>> };
    const [key] = Object.keys(raw.files);
    raw.files[key!]!.later = [1];
    storage.setItem('opencad-skp.by-file', JSON.stringify(raw));
    a.leave();
    const b = await open(storage, 2, 7);
    expect([b.mineNow?.tops?.[0]!.seams, b.mineNow?.deeds]).toEqual([[{ leg: 0, s: -5 }], ['hole', 'top']]);
    b.put(part({ holes: undefined, tops: undefined, deeds: undefined }), 2000);
    b.leave();
    const c = await open(storage, 3, 7);
    const left = (JSON.parse(storage.getItem('opencad-skp.by-file')!) as typeof raw).files[key!]!;
    expect([c.mineNow?.goods, c.mineNow?.holes, c.mineNow?.tops, c.mineNow?.deeds, left.later]).toEqual([['0123abcd'], undefined, undefined, undefined, [1]]);
  });
  it('약속한 날과 레일을 적은 파일도 마지막에 쓴 때와 이름을 잃지 않는다: 이름이 같은 다음 판이 그것을 이어받는다', async () => {
    const storage = memory();
    const mark = { path: '', own: '', name: '0123abcd', def: '', n: 3, box: [0, 0, 0, 600, 560, 720], sum: '89abcdef' };
    const a = await open(storage, 1, 1);
    a.put(part({ marks: [mark], no: [4], lead: { due: 20820 }, rails: { dense: null, pick: '', own: [], buy: [['레일', 450, 2]] } }), 5000);
    a.leave();
    const b = await open(storage, 2, 2);
    const found = b.find(() => [mark], () => false);
    expect([found?.exact, found?.at, found?.rec.no]).toEqual([false, 5000, [4]]);
  });
});
