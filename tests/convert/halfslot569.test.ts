/**
 * 569차: 한쪽 끝만 둥근 옆면 홈(src/convert/slots.ts) — 한쪽은 옆 변으로 트이고 다른 끝은 반원인 홈의 길이·폭·깊이를 손셈과 견주고, DXF는 따로 쓴 읽개(tests/dxfread)로 다시 읽는다.
 * (ㄱ) 토막 수·좌표 반올림·선으로 나눈 면·두 형식에서 같은 값
 * (ㄴ) 네모 홈·두 끝이 둥근 홈과 섞인 판: 저마다의 말과 도면층, 돌리고 뒤집어도 한 줄
 * (ㄷ) 반원이 아닌 것, 트인 끝이 하나가 아닌 것은 있다고만
 * (ㄹ) 네 갈래(네모 홈·한쪽 끝만 둥근 홈·두 끝이 둥근 홈·둥근 구멍)를 섞고 넓은 면의 홈으로 더러 뚫은 무작위 판을 손셈과 견준다
 */
import { describe, expect, it } from 'vitest';
import { createDoc } from '../../src/app/doc';
import { exportScope } from '../../src/app/exportparts';
import type { MeshResult, PlateList, PlateSlot } from '../../src/app/protocol';
import { nestSteps } from '../../src/convert/nest';
import { nestDxfSteps } from '../../src/convert/nestdxf';
import { sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { readDxf, type DxfFile } from '../dxfread';
import { bored, cutText, halfslot, I, MIRROR, mixedAgrees, mixedBoard, spin, T, type P2, type Tube } from '../plateents';
import { mfcOf, vffOf, type Ents, type Model, type V } from '../twowriters';

const model = (defs: [string, Ents, number[][]?][]): Model => ({
  defs: defs.map(([name, ents]) => ({ name, kind: 'component', ents })),
  root: { insts: defs.flatMap(([, , ms], def) => (ms ?? [T(I, 0, 2000 * def)]).map((m) => ({ kind: 'component' as const, def, m }))) },
  options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]],
});
type Made = MeshResult & { list: PlateList; dxf: DxfFile };
function make(m: Model, of: (m: Model) => Uint8Array = vffOf): Made {
  const b = of(m);
  const d = createDoc('m.skp', b.length, { scene: skpToScene(b, { name: 'm.skp', outline: true, extras: true, smooth: true }), ms: 1 });
  const r = sceneToPlates(d.scene, 'm.skp', { ...exportScope(d, { sel: null, pictures: false, edges: false }), plates: { label: '{0}개 · 두께 {1}', guess: true } });
  if (typeof r.plates !== 'object') throw new Error('목록이 없음');
  const dxf = readDxf(new TextDecoder().decode(r.data));
  expect(dxf.gap).toBeLessThan(1e-9);
  return { ...r, list: r.plates, dxf };
}
const f1 = (v: number): number => +v.toFixed(1) || 0;
const KIND = { undefined: '네모', true: '두끝', end: '한끝', floor: '바닥' } as const;
/** 갈래 · 변 · 끝에서 · 앞면에서 · 길이 × 폭 × 깊이 · 트인 끝 */
const brief = (l: readonly PlateSlot[] | undefined): string[] =>
  (l ?? []).map((x) => `${KIND[String(x.round) as keyof typeof KIND]} ${'왼오위아빗'[x.side]} ${f1(x.at)} ${f1(x.z)} ${[x.len, x.wide, x.depth].map(f1).join('×')}${['', ' 끝에서', ' 맞은 끝에서', ' 끝까지'][x.open ?? 0]}${x.through ? ' 관통' : ''}`);
/** 부품 하나짜리: [옆면 홈, 모르는 것] */
function one(ents: Ents, of?: (m: Model) => Uint8Array, m?: number[]): unknown {
  const { rows, other } = make(model([['가', ents, m && [m]]]), of).list;
  if (rows.length !== 1) return other.map((x) => x.why).join();
  return [brief(rows[0]!.slots), rows[0]!.side ? (rows[0]!.hidden ? '속' : '옆') : ''];
}
/** 도면층의 고리를 두른 네모(윤곽의 왼쪽 아래에서, mm) */
const boxes = (d: DxfFile): [string, ...number[]][] => {
  const at = (pts: readonly P2[]): number[] => [Math.min, Math.max].flatMap((f) => [0, 1].map((c) => pts.map((p) => p[c as 0]).reduce((x, y) => f(x, y))));
  const [x0, y0] = at(d.rings.find((r) => r.layer === 'OUTLINE')!.pts!);
  return d.rings.filter((r) => /_/.test(r.layer) && r.pts).map((r): [string, ...number[]] => [r.layer, ...at(r.pts!).map((v, i) => f1(v - (i % 2 ? y0! : x0!)))]);
};
const run = <A>(g: Generator<void, A>): A => {
  for (;;) {
    const x = g.next();
    if (x.done) return x.value;
  }
};
const SIZE: V = [500, 300, 18];
/** 홈의 가운데 토막이 판의 끝을 넘어가는 구멍. len: 판의 끝에서 둥근 끝까지 */
const half = (len: number, cz: number, r: number, depth: number, n = 24, right = false, w = SIZE[0]): Tube => ({ cx: right ? w - (len - r) / 2 + 10 : (len - r) / 2 - 10, s: (len - r) / 2 + 10, cz, r, y0: 0, y1: depth, n });

describe('569차: 한쪽 끝만 둥근 옆면 홈', () => {
  it('판의 끝에서 둥근 끝까지의 길이·폭·깊이를 토막 수와 좌표 반올림에 상관없이 적고, 도면층이 다르다', () => {
    const want = [['한끝 아 0 5 60×8×20 끝에서'], ''];
    const seen: number[] = [];
    // 곡선 번호가 있으면 반원의 토막이 몇이든, 없으면 SketchUp이 처음에 그리는 만큼(반원에 12)부터 — 두 끝이 둥근 홈과 같다
    for (const [arcs, list] of [[true, [6, 7, 12, 13, 24, 48]], [false, [12, 13, 17, 24, 47, 48]]] as const)
      for (const n of list) {
        // 인치 소수 셋째 자리로 반올림하면 폭 8 mm에서 반원을 48토막으로 나눈 것은 반올림이 토막의 배보다 커서 곡선 번호 없이는 원으로 보지 않는다
        for (const digits of [undefined, !arcs && n > 24 ? 4 : 3]) {
          expect([arcs, n, digits, one(halfslot(SIZE, 60, 5, 8, 20, { n, arcs, digits }), n % 2 ? mfcOf : vffOf)]).toEqual([arcs, n, digits, want]);
          seen.push(n);
        }
      }
    expect(seen).toHaveLength(24);
    const { dxf } = make(model([['가', halfslot(SIZE, 60, 5, 8, 20)]]));
    expect([boxes(dxf), dxf.layers.filter((l) => /_/.test(l))]).toEqual([[['HALFROUND_5_W8', 0, 0, 60, 20]], ['HALFROUND_5_W8']]);
    // 깊이가 길이보다 깊어도 둥근 모양이 보이는 변의 홈이다. 폭이 넓어 둥근 끝이 거의 전부인 것도
    expect(one(halfslot(SIZE, 20, 5, 8, 90))).toEqual([['한끝 아 0 5 20×8×90 끝에서'], '']);
    expect(one(halfslot([500, 300, 40], 16, 4, 30, 25, { arcs: true, n: 24 }))).toEqual([['한끝 아 0 6 16×30×25 끝에서'], '']);
  });
  it('돌리거나 뒤집어 놓아도, 짧은 변에 난 것도, 선으로 나눈 면도 같다', () => {
    const e = halfslot(SIZE, 60, 4, 8, 20);
    const flip = [1, 0, 0, 0, -1, 0, 0, 0, -1];
    for (const m of [T(spin(37), 300, 40, 70), T(flip, 0, 300, 18), T([0, 1, 0, 0, 0, 1, 1, 0, 0])])
      expect(one(e, vffOf, m)).toEqual([[expect.stringMatching(/^한끝 (아 0 [46]|위 0 [46]|아 440 [46]|위 440 [46]) 60×8×20 (끝에서|맞은 끝에서)$/)], '']);
    expect(one(halfslot([300, 500, 18], 60, 4, 8, 20))).toEqual([[expect.stringMatching(/^한끝 [왼오] (0|240) [46] 60×8×20 (끝에서|맞은 끝에서)$/)], '']);
    // 길이 방향의 선(둥근 끝의 가운데 너머까지)과 깊이 방향의 선
    const lines: [0 | 1, number][] = [[0, 30], [0, 56], [0, 58.5], [1, 7]];
    for (const n of [24, 48, 96]) for (const right of [false, true]) expect([n, right, one(bored(SIZE, [half(60, 9, 4, 20, n, right)], [], { lines }))]).toEqual([n, right, [[`한끝 아 ${right ? '440 5 60×8×20 맞은 끝에서' : '0 5 60×8×20 끝에서'}`], '']]);
  });
  it('네모 홈·두 끝이 둥근 홈과 한 판에 섞여도 저마다 적고, 돌리고 뒤집은 것은 한 줄이다', () => {
    const e = bored(SIZE, [half(60, 9, 4, 20), half(80, 6, 3, 25, 48, true), { cx: 250, s: 10, cz: 9, r: 4, y0: 0, y1: 20, n: 24 }], [[330, 0, 5, 360, 20, 13], [0, 280, 4, 70, 300, 10]]);
    const { list, dxf } = make(model([['가', e, [T(I), T(spin(180), 500, 2300), T([1, 0, 0, 0, -1, 0, 0, 0, -1], 0, 4300, 18), T([0, 1, 0, 0, 0, 1, 1, 0, 0], 0, 6000)]], ['거울', e, [T(MIRROR, 500, 9000)]]]));
    expect(list.rows.map((x) => [x.count, brief(x.slots), x.side, x.twin])).toEqual([
      [4, ['네모 위 0 8 70×6×20 끝에서', '네모 아 330 5 30×8×20', '두끝 아 236 5 28×8×20', '한끝 아 0 5 60×8×20 끝에서', '한끝 아 420 9 80×6×25 맞은 끝에서'].sort(), undefined, 1],
      [1, expect.anything(), undefined, 0],
    ].map((x, k) => (k ? x : [x[0], expect.arrayContaining(x[1] as string[]), x[2], x[3]])));
    expect(list.rows[0]!.slots).toHaveLength(5);
    expect([...new Set(boxes(dxf).map((x) => x[0]))].sort()).toEqual(expect.arrayContaining(['HALFROUND_5_W8', 'HALFROUND_9_W6', 'OBLONG_5_W8', 'SLOT_5_W8', 'SLOT_8_W6']));
  });
  it('네모 홈·끝의 모양이 다른 것과 갈리고, 모퉁이에서는 둥근 쪽이 다르면 다른 부품이다', () => {
    const rows = (a: Ents, b: Ents): number[] => make(model([['가', a], ['나', b, [T(I, 0, 2000)]]])).list.rows.map((x) => x.count);
    const e = halfslot(SIZE, 60, 5, 8, 20);
    expect(rows(e, halfslot(SIZE, 60, 5, 8, 20, { n: 48, arcs: true }))).toEqual([2]);
    expect(rows(e, bored(SIZE, [], [[0, 0, 5, 60, 20, 13]]))).toEqual([1, 1]);
    expect(rows(e, halfslot(SIZE, 62, 5, 8, 20))).toEqual([1, 1]);
    // 정사각형 판의 모퉁이에 난 40 × 40 홈: 두른 네모와 트인 두 쪽은 같고 둥근 끝이 아래쪽 변을 따라갔나 왼쪽 변을 따라갔나만 다르다(대각선으로 뒤집은 것 — 거울 모양이다)
    const SQUARE: V = [300, 300, 18];
    const q = halfslot(SQUARE, 40, 4, 8, 40);
    const swap = { ...q, pts: q.pts!.map(([x, y, z]): V => [y, x, z]), faces: q.faces!.map((f) => ({ ...f, loops: f.loops.map((l) => [...l].reverse()) })) };
    const { rows: two } = make(model([['가', q], ['나', swap, [T(I, 0, 2000)]]])).list;
    expect(two.map((x) => [x.count, x.twin])).toEqual([[1, 1], [1, 0]]);
  });
  it('반원이 아닌 끝이나 기운 것은 있다고만 적는다(막히거나 뚫리거나 단이 지거나 모퉁이로 꺾인 것은 570차부터 적는다)', () => {
    const cases: [string, Ents][] = [
      ['모따기한 끝', halfslot(SIZE, 60, 5, 8, 20, { end: [[4, 0], [0, 4], [4, 8]] })],
      ['눌린 반원', halfslot(SIZE, 60, 5, 8, 20, { end: Array.from({ length: 25 }, (_, k): P2 => [2 - 2 * Math.sin((Math.PI * k) / 24), 4 - 4 * Math.cos((Math.PI * k) / 24)]) })],
      ['모서리만 둥근 끝', halfslot(SIZE, 60, 5, 8, 20, { end: [...Array.from({ length: 7 }, (_, k): P2 => [2 - 2 * Math.sin((Math.PI * k) / 12), 2 - 2 * Math.cos((Math.PI * k) / 12)]), ...Array.from({ length: 7 }, (_, k): P2 => [2 - 2 * Math.cos((Math.PI * k) / 12), 6 + 2 * Math.sin((Math.PI * k) / 12)])] })],
      ['안으로 볼록한 끝', halfslot(SIZE, 60, 5, 8, 20, { end: Array.from({ length: 13 }, (_, k): P2 => [4 * Math.sin((Math.PI * k) / 12), 4 - 4 * Math.cos((Math.PI * k) / 12)]) })],
      ['얕은 활', halfslot(SIZE, 60, 5, 8, 20, { end: Array.from({ length: 13 }, (_, k): P2 => { const t = -Math.PI / 4 + (Math.PI / 2) * (k / 12); return [Math.SQRT2 * 4 * (1 - Math.cos(t)), 4 + Math.SQRT2 * 4 * Math.sin(t)]; }) })],
      ['안쪽이 기운 것', halfslot(SIZE, 60, 5, 8, 20, { lean: 2 })],
      ['토막이 성긴 것(곡선 번호 없음)', halfslot(SIZE, 60, 5, 8, 20, { n: 6 })],
    ];
    expect(cases.map(([what, e]) => [what, one(e)])).toEqual(cases.map(([what]) => [what, [[], '옆']]));
    expect(one(halfslot(SIZE, 60, 5, 8, 20, { blind: 20 }))).toEqual([['한끝 아 20 5 40×8×20'], '']);
    // 왼쪽 끝에서 맞은편까지 뚫렸으면 왼쪽 변을 따라 끝에서 끝까지 판, 바닥이 둥근 홈이다(트이지 않은 쪽의 맞은편이 홈이 난 변 — 566차의 규칙)
    expect(one(bored(SIZE, [half(60, 9, 4, 300)], []))).toEqual([['바닥 왼 0 5 300×8×60 끝까지'], '']);
    expect(one(bored(SIZE, [half(60, 9, 4, 20)], [[0, 0, 7, 40, 30, 11]]))).toEqual([['한끝 아 0 5 60×8×20 끝에서', '네모 아 0 7 40×4×30 끝에서'], '']);
    expect(one(bored(SIZE, [half(60, 9, 4, 20)], [[0, 0, 5, 12, 60, 13]]))).toEqual([['네모 왼 0 5 60×8×12 끝에서', '한끝 아 0 5 60×8×20 끝에서'], '']);
  });
  it('무작위로 섞은 판에서 손셈과 같고, 넓은 면의 홈이 뚫은 것은 틀린 값을 적지 않는다', () => {
    let seed = 20;
    const r = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const tally = { 네모: 0, 한끝: 0, 두끝: 0, 구멍: 0, 뚫림: 0, 거울: 0, 판: 0 };
    const out: unknown[] = [];
    for (let i = 0; i < 26; i++) {
      const b = mixedBoard(r);
      const mirror = i % 3 === 1;
      const m = mirror ? MIRROR : spin(i % 3 ? 0 : 23 * i);
      const [row] = make(model([['가', b.ents, [T(m, 40 * i, 900 - 7 * i, 3 * i)]]]), i % 2 ? mfcOf : vffOf).list.rows;
      const got = [...(row?.slots ?? []).map((x) => cutText(KIND[String(x.round) as keyof typeof KIND], x.side, x.at, x.z, [x.len, x.wide, x.depth], x.open)), ...(row?.bores ?? []).map((x) => cutText('구멍', x.side, x.at, x.z, [x.d, x.depth]))];
      if (!row || !mixedAgrees(got, b.want(mirror)) || !(b.hurt ? row.side || got.length === b.kinds.length + b.hurt : !row.side)) out.push([i, b.size, b.kinds, b.hurt, got, b.want(mirror)]);
      for (const k of b.kinds) tally[k as '네모']++;
      tally.뚫림 += b.hurt;
      tally.거울 += Number(mirror);
      tally.판++;
    }
    expect(out).toEqual([]);
    expect(tally).toEqual({ 네모: 18, 한끝: 51, 두끝: 20, 구멍: 20, 뚫림: 4, 거울: 9, 판: 26 });
  });
  it('옆면에 그은 선이 둥근 구멍에 꼭 닿아도 구멍의 지름과 깊이를 적는다', () => {
    for (const x of [98, 106, 114]) {
      const { rows } = make(model([['가', bored([227, 248, 60], [{ cx: 106, s: 0, cz: 23, r: 8, y0: 0, y1: 54, n: 24 }], [], { lines: [[0, x]] })]])).list;
      expect([x, rows[0]!.bores?.map((b) => [f1(b.d), f1(b.depth)]), rows[0]!.side]).toEqual([x, [[16, 54]], undefined]);
    }
  });
  it('재단 배치의 DXF에서도 도면층 이름이 같고, 뒤집어 놓은 것은 반대쪽에서 센다', () => {
    const r = make(model([['가', halfslot(SIZE, 60, 4, 8, 20)]]));
    const own = boxes(r.dxf)[0]![0];
    const plan = run(nestSteps(r.list.rows, { length: 1000, width: 1000, kerf: 4, trim: 10, turn: false }));
    const dxf = readDxf(run(nestDxfSteps(plan, r.shapes!, r.list.rows.map((x) => x.size), r.list.unit, { names: ['가'], sheet: String })));
    expect([own, dxf.layers.filter((l) => l.startsWith('HALFROUND'))]).toEqual([expect.stringMatching(/^HALFROUND_[46]_W8$/), [own]]);
  });
});
