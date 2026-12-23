/**
 * 567차: 넓은 면의 홈 밑으로 옆면의 홈·구멍이 지나가는 판(src/convert/seen.ts · plates.ts)과 끝이 둥근 옆면 홈(bores.ts) — 손셈과 견주고, DXF는 따로 쓴 읽개(tests/dxfread)로 다시 읽는다.
 * (ㄱ) 위에서 보아 겹치지만 속에서는 떨어져 있는 것: 둘 다 제 크기로
 * (ㄴ) 속에서 이어지는 것: 넓은 면에서 보이는 그대로의 깊이를 적고, 가려진 데는 있다고만. 자리와 크기를 아는 둥근 구멍은 홈의 바닥을 메워 따로 적는다
 * (ㄷ) 판이 아닌 것은 여전히 판이 아니다
 * (ㄹ) 겹치고 맞닿게 만든 무작위 판을 칸 모형으로 셈한 답과 견준다(적은 값, DXF에서 자리마다의 깊이)
 * (ㅁ) 끝이 둥근 홈: 길이·폭·깊이, 도면층, 같은 부품, 배치
 * (ㅂ) 보이는 몫(seen.ts)을 격자로 센 것과 견준다
 */
import { describe, expect, it } from 'vitest';
import { createDoc } from '../../src/app/doc';
import { exportScope } from '../../src/app/exportparts';
import type { MeshResult, PlateList, PlateSlot } from '../../src/app/protocol';
import { nestSteps } from '../../src/convert/nest';
import { nestDxfSteps } from '../../src/convert/nestdxf';
import { sceneToPlates } from '../../src/convert/platesjob';
import { type Flap, uncovered } from '../../src/convert/seen';
import { skpToScene } from '../../src/index';
import { readDxf, type DxfFile } from '../dxfread';
import { cutsOf } from '../joinents';
import { board, bored, carved, closest, domino, I, MIRROR, rect, span, spin, T, type Bite, type Hole, type P2, type Tube } from '../plateents';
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
const f1 = (v: number): number => +v.toFixed(1);
/** 변 · 변의 길이 · 끝에서 · 앞면에서 · 길이 × 폭 × 깊이 · 트인 끝 */
const brief = (l: readonly PlateSlot[] | undefined): string[] =>
  (l ?? []).map((x) => `${x.round ? '둥근 ' : ''}${'왼오위아빗'[x.side]}${f1(x.edge)} ${f1(x.at)} ${f1(x.z)} ${[x.len, x.wide, x.depth].map(f1).join('×')}${['', ' 끝에서', ' 맞은 끝에서', ' 끝까지'][x.open ?? 0]}${x.through ? ' 관통' : ''}`);
/** 부품 하나짜리: 판이면 [옆면 홈, 옆면 구멍(지름×깊이), 넓은 면의 깊이, 모르는 것], 아니면 까닭 */
function one(ents: Ents, of?: (m: Model) => Uint8Array): unknown {
  const { rows, other } = make(model([['가', ents]]), of).list;
  if (!rows.length) return other.map((x) => x.why).join();
  expect(rows).toHaveLength(1);
  const [r] = rows;
  return [brief(r!.slots), (r!.bores ?? []).map((x) => `${f1(x.d)}×${f1(x.depth)}${x.through ? ' 관통' : ''}`), r!.depths.map(f1), r!.hidden ? '속' : r!.side ? '옆' : '', r!.slope ?? false];
}
/** 도면층의 고리를 두른 네모(윤곽의 왼쪽 아래에서, mm)와 넓이 */
const boxes = (d: DxfFile, layer: RegExp): [string, ...number[]][] => {
  const at = (pts: readonly P2[]): number[] => [Math.min, Math.max].flatMap((f) => [0, 1].map((c) => pts.map((p) => p[c as 0]).reduce((x, y) => f(x, y))));
  const [x0, y0] = at(d.rings.find((r) => r.layer === 'OUTLINE')!.pts!);
  return d.rings.filter((r) => layer.test(r.layer) && r.pts).map((r): [string, ...number[]] => [r.layer, ...at(r.pts!).map((v, i) => f1(v - (i % 2 ? y0! : x0!))), Math.round(r.area)]);
};
const SIZE: V = [500, 300, 18];
/** 넓은 면에 둥근 홈(다각형)을 더 판다. up: 앞면(z = h) 쪽 */
function cup(e: Ents, h: number, c: P2, r: number, depth: number, up = true, n = 24): Ents {
  const [z0, z1] = up ? [h, h - depth] : [0, depth];
  const ring = (z: number): number[] => Array.from({ length: n }, (_, k) => e.pts!.push([(c[0] + r * Math.cos((2 * Math.PI * k) / n)) / 25.4, (c[1] + r * Math.sin((2 * Math.PI * k) / n)) / 25.4, z / 25.4]) - 1);
  const [a, b] = [ring(z0), ring(z1)];
  const flat = (z: number): NonNullable<Ents['faces']>[0] => e.faces!.filter((f) => f.loops[0]!.every((v) => Math.abs(e.pts![v]![2] * 25.4 - z) < 1e-6)).sort((x, y) => y.loops[0]!.length - x.loops[0]!.length)[0]!;
  flat(z0).loops.push(up ? [...a].reverse() : a);
  a.forEach((v, k) => e.faces!.push({ loops: [up ? [v, a[(k + 1) % n]!, b[(k + 1) % n]!, b[k]!] : [v, b[k]!, b[(k + 1) % n]!, a[(k + 1) % n]!]] }));
  e.faces!.push({ loops: [up ? b : [...b].reverse()] });
  return e;
}

describe('567차: 넓은 면의 홈 밑으로 지나가는 옆면 홈·구멍(속에서는 떨어져 있다)', () => {
  it('리드가 찾은 꼴: 186×84×29 판의 뒷면 홈과 아래쪽 변 홈', () => {
    for (const of of [vffOf, mfcOf])
      for (const o of [{}, { lines: true }, { digits: 3 }])
        expect(one(carved([186, 84, 29], [[77, 7, 0, 135, 36, 2], [0, 0, 17, 138, 16, 19]], o), of)).toEqual([[expect.stringMatching(/^[위아]186 0 1[07] 138×2×16( 맞은)? 끝에서$/)], [], [2], '', false]);
  });
  it('뒤판 홈이 있는 옆판에 옆에서 뚫은 다보 구멍, 경첩 컵이 있는 문짝의 옆 홈', () => {
    // 다보 구멍 8 × 30이 폭 10 · 깊이 4의 뒤판 홈 밑을 지난다(구멍은 5~13, 홈은 14~18)
    const holes: Hole[] = [{ edge: 3, at: 100, z: 9, r: 4, depth: 30 }, { edge: 3, at: 200, z: 9, r: 4, depth: 30 }];
    const e = board(rect(500, 300), 18, holes, { pocket: { box: [12, 20, 22, 280], depth: 4 } });
    const { list, dxf } = make(model([['가', e]]));
    expect([list.rows.length, list.rows[0]!.bores!.map((x) => [x.side, x.at, x.d, x.depth, x.z]), list.rows[0]!.depths, list.rows[0]!.side, list.rows[0]!.slope]).toEqual([1, [[0, 100, 8, 30, 9], [0, 200, 8, 30, 9]], [4], undefined, undefined]);
    expect(boxes(dxf, /_/)).toEqual(expect.arrayContaining([['POCKET_4', 12, 20, 22, 280, 2600], ['SIDE_9', 0, 96, 30, 104, 240], ['SIDE_9', 0, 196, 30, 204, 240]]));
    // 경첩 컵(지름 35, 깊이 11)이 앞면에, 변의 홈(폭 4)이 뒤쪽 2~6에
    const door = make(model([['문', cup(carved(SIZE, [[0, 0, 2, 500, 30, 6]]), 18, [100, 22.5], 17.5, 11)]]));
    expect([door.list.rows.length, brief(door.list.rows[0]!.slots), door.list.rows[0]!.depths, door.list.rows[0]!.side]).toEqual([1, ['아500 0 12 500×4×30 끝까지'], [11], undefined]);
    expect(door.dxf.circles.map((c) => [c.layer, f1(c.r)])).toEqual([['POCKET_11', 17.5]]);
  });
  it('홈 하나가 여럿의 밑을 지나고, 앞뒤 홈 사이를 지나도 저마다 적는다', () => {
    const bites: Bite[] = [[0, 100, 7, 60, 200, 11], [10, 50, 14, 20, 250, 18], [30, 120, 13, 50, 140, 18], [5, 90, 0, 25, 210, 5]];
    for (const o of [{}, { lines: true }])
      expect(one(carved(SIZE, bites, o))).toEqual([['왼300 100 7 100×4×60'], [], [4, 5], '', false]);
  });
  it('겹치는 넓이가 아주 작아도(큰 판의 짧은 홈) 홈의 바닥을 넓은 면의 홈으로 적지 않는다', () => {
    expect(one(carved([2400, 1200, 18], [[0, 100, 4, 6, 112, 8], [2, 50, 12, 10, 400, 18]]))).toEqual([['왼1200 100 10 12×4×6'], [], [6], '', false]);
  });
});

/** 앞면의 네모 홈(바닥 z = 7)에 옆에서 뚫은 지름 8 구멍(가운데 z = 9)이 바닥을 스치고 지난다. end: 구멍의 끝(홈은 y 20~60), split: 아래쪽 벽을 홈의 벽에서 나눠 그림. slit: 홈이 구멍보다 좁아 구멍의 위쪽 벽(z = 11)에서 끝난다 */
function trough(end: number, split = false, slit = false): Ents {
  const [w, d, h, at, y0, y1, floor, n] = [300, 200, 18, 150, 20, 60, slit ? 11 : 7, 24];
  const pts: V[] = [];
  const ids = new Map<string, number>();
  const p = (x: number, y: number, z: number): number => {
    const k = [x, y, z].map((v) => v.toFixed(6)).join();
    let i = ids.get(k);
    if (i === undefined) ids.set(k, (i = pts.push([x / 25.4, y / 25.4, z / 25.4]) - 1));
    return i;
  };
  const faces: NonNullable<Ents['faces']> = [];
  const add = (...loops: number[][]): void => void faces.push({ loops });
  // 토막의 점: 각 −30°와 −150°가 홈의 바닥 높이에 놓인다
  const ring = (y: number): number[] => Array.from({ length: n }, (_, k) => p(at + 4 * Math.cos((2 * Math.PI * k) / n), y, 9 + 4 * Math.sin((2 * Math.PI * k) / n)));
  const wide = slit ? 8 * Math.cos(Math.PI / 6) : 40;
  const [xa, xb] = [at - wide / 2, at + wide / 2];
  // 홈의 바닥 높이에 놓인 두 점: −30°(22번째)와 −150°(14번째), 좁은 홈은 30°(2번째)와 150°(10번째). 그 위쪽 벽만 홈이 잘라 낸다
  const [kr, kl] = slit ? [2, 10] : [22, 14];
  const high = Array.from({ length: (kl - kr + 24) % 24 }, (_, k) => (kr + k) % 24);
  const low = Array.from({ length: 24 - high.length }, (_, k) => (kl + k) % 24);
  const wall = (ks: number[], ya: number, yb: number): void => {
    const [a, b] = [ring(ya), ring(yb)];
    for (const k of ks) add([a[k]!, a[(k + 1) % n]!, b[(k + 1) % n]!, b[k]!]);
  };
  const inside = end <= y1;
  const stop = Math.min(end, y1);
  add([p(0, 0, 0), p(w, 0, 0), p(w, 0, h), p(0, 0, h)], [...ring(0)].reverse());
  add([p(w, 0, 0), p(w, d, 0), p(w, d, h), p(w, 0, h)]);
  add([p(w, d, 0), p(0, d, 0), p(0, d, h), p(w, d, h)], ...(end === d ? [ring(d)] : []));
  add([p(0, d, 0), p(0, 0, 0), p(0, 0, h), p(0, d, h)]);
  add([p(0, d, 0), p(w, d, 0), p(w, 0, 0), p(0, 0, 0)]);
  add([p(0, 0, h), p(w, 0, h), p(w, d, h), p(0, d, h)], [p(xa, y0, h), p(xa, y1, h), p(xb, y1, h), p(xb, y0, h)]);
  wall(high, 0, y0);
  if (!inside) wall(high, y1, end);
  const cuts = split ? [0, y0, ...(inside ? [end] : [y1, end])] : [0, end];
  for (let k = 1; k < cuts.length; k++) wall(low, cuts[k - 1]!, cuts[k]!);
  // 홈의 벽: 구멍이 지나는 벽은 바닥 쪽이 구멍의 위쪽 원호로 파였다
  const arch = (y: number): number[] => [kr, ...high.map((k) => (k + 1) % 24)].map((k) => ring(y)[k]!);
  add([p(xb, y0, floor), p(xb, y0, h), p(xa, y0, h), p(xa, y0, floor), ...arch(y0).reverse()].reverse());
  add([p(xa, y1, floor), p(xa, y1, h), p(xb, y1, h), p(xb, y1, floor), ...(inside && end < y1 ? [] : arch(y1))].reverse());
  add([p(xa, y0, floor), p(xa, y1, floor), p(xa, y1, h), p(xa, y0, h)]);
  add([p(xb, y1, floor), p(xb, y0, floor), p(xb, y0, h), p(xb, y1, h)]);
  // 바닥: 구멍이 지나간 자리가 빠졌다
  const [l, r] = [(y: number): number => ring(y)[kl]!, (y: number): number => ring(y)[kr]!];
  if (inside && end < y1) {
    add([p(xa, y0, floor), l(y0), l(stop), r(stop), r(y0), p(xb, y0, floor), p(xb, y1, floor), p(xa, y1, floor)]);
    add([l(end), ...low.map((k) => ring(end)[(k + 1) % n]!)]);
  } else {
    add([p(xa, y0, floor), l(y0), l(y1), p(xa, y1, floor)]);
    add([r(y0), p(xb, y0, floor), p(xb, y1, floor), r(y1)]);
    if (end < d) add(ring(end));
  }
  return compact(pts, faces);
}
/** 겹친 점뿐인 면과 어느 면도 쓰지 않는 점을 뺀다 */
function compact(pts: V[], faces: NonNullable<Ents['faces']>): Ents {
  const kept = faces.filter((f) => !flatLine(pts, f.loops[0]!)).map((f) => ({ ...f, loops: f.loops.map((l) => l.filter((v, k) => v !== l[(k + 1) % l.length])) }));
  const ids = new Map<number, number>();
  const no = (v: number): number => ids.get(v) ?? (ids.set(v, ids.size), ids.size - 1);
  const out = kept.map((f) => ({ ...f, loops: f.loops.map((l) => l.map(no)) }));
  return { pts: [...ids.keys()].map((v) => pts[v]!), faces: out, edge: () => ({}) };
}

describe('567차: 넓은 면의 홈과 속에서 이어지는 옆면 홈·구멍', () => {
  it('네모난 홈끼리 이어지면 넓은 면에서 보이는 그대로의 깊이를 적고 가려진 데는 있다고만 적는다', () => {
    // 리드가 찾은 꼴: 뒷면에서 3 판 홈의 바닥이 2~7의 옆 홈으로 열렸다 → 겹친 자리는 7까지 보인다
    const bites: Bite[] = [[63, 62, 0, 117, 87, 3], [78, 66, 2, 118, 98, 7]];
    for (const o of [{}, { lines: true }]) {
      const { list, dxf } = make(model([['가', carved([122, 98, 20], bites, o)]]));
      expect([list.rows.length, list.rows[0]!.slots, list.rows[0]!.depths, list.rows[0]!.side, list.rows[0]!.hidden]).toEqual([1, undefined, [3, 7], true, undefined]);
      // 겹친 자리 39 × 21은 7, 나머지는 3
      expect(boxes(dxf, /_/).map((b) => [b[0], b[5]]).sort()).toEqual([['POCKET_3', 54 * 25 - 39 * 21], ['POCKET_7', 39 * 21]]);
    }
  });
  it('홈의 바닥에서 옆 홈까지 뚫린 둥근 자리는 둥근 채로 적는다', () => {
    // 옆 홈(폭 4, 8~12)의 천장에 앞면에서 지름 10 구멍이 열렸다
    const e = carved(SIZE, [[0, 0, 8, 500, 30, 12]]);
    const n = 24;
    const ring = (z: number): number[] => Array.from({ length: n }, (_, k) => e.pts!.push([(200 + 5 * Math.cos((2 * Math.PI * k) / n)) / 25.4, (15 + 5 * Math.sin((2 * Math.PI * k) / n)) / 25.4, z / 25.4]) - 1);
    const [a, b] = [ring(18), ring(12)];
    for (const [z, l] of [[18, a], [12, b]] as const) e.faces!.find((f) => f.loops[0]!.every((v) => Math.abs(e.pts![v]![2] * 25.4 - z) < 1e-6))!.loops.push(l);
    a.forEach((v, k) => e.faces!.push({ loops: [[v, a[(k + 1) % n]!, b[(k + 1) % n]!, b[k]!]] }));
    const { list, dxf } = make(model([['가', e]]));
    expect([list.rows.length, list.rows[0]!.depths, list.rows[0]!.side, dxf.circles.map((c) => [c.layer, f1(c.r)])]).toEqual([1, [10], true, [['POCKET_10', 5]]]);
  });
  it('홈의 바닥을 스치는 둥근 구멍: 홈은 온전한 네모로, 구멍은 지름과 깊이로 적는다', () => {
    for (const [what, e, deep] of [['홈 안에서 끝남', trough(40), '8×40'], ['벽을 나눠 그림', trough(40, true), '8×40'], ['홈을 지나 끝남', trough(90), '8×90'], ['홈을 지나 끝남, 나눔', trough(90, true), '8×90'], ['맞은편까지', trough(200), '8×200 관통'], ['맞은편까지, 나눔', trough(200, true), '8×200 관통']] as [string, Ents, string][])
      for (const of of [vffOf, mfcOf]) {
        expect([what, one(e, of)]).toEqual([what, [[], [deep], [11], '', false]]);
        expect([what, boxes(make(model([['가', e]]), of).dxf, /POCKET|BACK/).map((b) => [b[0], b[3]! - b[1]!, b[4]! - b[2]!, b[5]])]).toEqual([what, [['POCKET_11', 40, 40, 1600]]]);
      }
  });
  it('넓은 면에서 옆면 구멍까지만 뚫은 구멍은 보이는 가장 깊은 데까지로 적는다', () => {
    // 홈이 구멍보다 좁아 평평한 바닥이 없다: 보이는 것은 구멍의 아래쪽 벽뿐이고 가장 깊은 곳은 z = 5
    const made = make(model([['가', trough(90, false, true)]]));
    expect([made.list.rows.length, made.list.rows[0]?.depths, made.list.rows[0]?.bores?.length, made.list.rows[0]?.slope]).toEqual([1, [13], 1, undefined]);
    expect(boxes(made.dxf, /POCKET|BACK/).map((b) => [b[0], b[4]! - b[2]!, b[5]])).toEqual([['POCKET_13', 40, Math.round(40 * 8 * Math.cos(Math.PI / 6))]]);
  });
  it('넓은 면의 홈 안에서 옆으로 고르지 않게 파고든 것(열쇠 구멍 홈)은 보이는 폭으로 적고 속에 더 있다고 알린다. 양쪽으로 고른 T홈·주먹장 홈은 단면을 읽는다(573차)', () => {
    // 끝에서 끝까지 간 T홈은 옆면에 닿는다
    expect(one(carved(SIZE, [[0, 100, 10, 500, 110, 18], [0, 97, 7, 500, 115, 11]]))).toEqual([[], [], [11], '옆', false]);
    expect(one(carved(SIZE, [[0, 100, 10, 500, 110, 18], [0, 95, 7, 500, 115, 11]]))).toEqual([[], [], [11], '', false]);
    // 막힌 T홈: 바깥 옆면에 닿지 않는다
    const { list, dxf } = make(model([['가', carved(SIZE, [[100, 100, 10, 300, 110, 18], [100, 97, 7, 300, 115, 11]])]]));
    expect([list.rows[0]!.depths, list.rows[0]!.side, list.rows[0]!.hidden, boxes(dxf, /_/)]).toEqual([[11], true, true, [['POCKET_11', 100, 100, 300, 110, 2000]]]);
    // 주먹장 홈: 바닥이 입구보다 넓다
    const tail = (wide: number): Ents => carved(SIZE, [[0, 100, 8, 500, 120, 18]], { turn: ([x, y, z]) => [x, z === 8 ? (y === 100 ? 94 : y === 120 ? wide : y) : y, z] });
    expect([one(tail(130)), one(tail(126))]).toEqual([[[], [], [10], '옆', false], [[], [], [10], '', false]]);
  });
  it('이어진 꼴도 돌리고 뒤집어 놓으면 같은 부품이고 거울은 짝이다', () => {
    const e = carved([122, 98, 20], [[63, 62, 0, 117, 87, 3], [78, 66, 2, 118, 98, 7]]);
    const { rows } = make(model([['가', e, [T(I), T(spin(37), 400), T([1, 0, 0, 0, -1, 0, 0, 0, -1], 800, 98, 20), T(MIRROR, 1400)]]])).list;
    expect(rows.map((r) => [r.count, r.twin]).sort((a, b) => b[0]! - a[0]!)).toEqual([[3, expect.any(Number)], [1, expect.any(Number)]]);
  });
});
/** 고리의 점이 모두 한 줄 위에 있나 */
function flatLine(pts: V[], l: number[]): boolean {
  const [o, ...rest] = l.map((v) => pts[v]!);
  const d = rest.map((p) => p.map((v, k) => v - o![k]!) as V).filter((v) => Math.hypot(...v) > 1e-7);
  return d.every((v) => Math.hypot(v[1] * d[0]![2] - v[2] * d[0]![1], v[2] * d[0]![0] - v[0] * d[0]![2], v[0] * d[0]![1] - v[1] * d[0]![0]) < 1e-9);
}

describe('567차: 판이 아닌 것은 여전히 판이 아니다', () => {
  it.each<[string, V, Bite[], string]>([
    ['얇은 벽의 상자(옆에 창 하나)', [400, 300, 200], [[18, 18, 18, 382, 282, 182], [382, 100, 50, 400, 200, 150]], 'hollow'],
    ['납작한 속 빈 상자(옆에 창 하나)', [400, 300, 60], [[6, 6, 6, 394, 294, 54], [394, 100, 20, 400, 200, 40]], 'hollow'],
    ['위에 구멍이 난 납작한 속 빈 상자', [400, 300, 60], [[6, 6, 6, 394, 294, 54], [100, 100, 54, 200, 200, 60]], 'hollow'],
    ['ㄷ자로 꺾인 얇은 판', [400, 300, 60], [[6, 0, 6, 400, 300, 54]], 'hollow'],
    ['길이가 다른 두 날개로 꺾인 판', [400, 300, 60], [[6, 0, 6, 400, 300, 54], [200, 0, 54, 400, 300, 60]], 'hollow'],
    ['ㄹ자로 접힌 판', [400, 300, 60], [[6, 0, 6, 400, 300, 27], [0, 0, 33, 394, 300, 54]], 'hollow'],
  ])('%s', (_, size, bites, why) => {
    for (const o of [{}, { lines: true }]) expect(one(carved(size, bites, o))).toBe(why);
  });
  it('비스듬히 접힌 판', () => {
    // 〈 모양으로 접힌 판(두께 6): 넓은 면이 비스듬하다
    const fold = carved([400, 300, 6], [[200, 0, 0, 200, 300, 0]], { lines: true, turn: ([x, y, z]) => [x, y, z + 0.5 * Math.abs(x - 200)] });
    expect(one(fold)).toBe('sloped');
  });
});

/** 되풀이가 짧지 않은 난수(mulberry32) */
function dice(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pose = (r: () => number): number[] => {
  let [w, x, y, z] = [r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5];
  const s = 1 / Math.hypot(w, x, y, z);
  [w, x, y, z] = [w * s, x * s, y * s, z * s];
  return [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)];
};
/** 상자 하나를 앞면(z = t)에서 본 글로: 앱의 규칙을 따로 다시 적은 것 */
function told([x0, y0, z0, x1, y1, z1]: Bite, [l, w, t]: V): string {
  const [left, right, low, top] = [x0 === 0, x1 === l, y0 === 0, y1 === w];
  const [dx, dy, tail] = [x1 - x0, y1 - y0, `${t - z1} `];
  const lying = (side: string, more = ''): string => `${side}${l} ${x0} ${tail}${dx}×${z1 - z0}×${dy}${more}`;
  const standing = (side: string, more = ''): string => `${side}${w} ${y0} ${tail}${dy}×${z1 - z0}×${dx}${more}`;
  if (left && right) return low || top ? lying(low ? '아' : '위', ' 끝까지') : standing('왼오', ' 관통');
  if (low && top) return left || right ? standing(left ? '왼' : '오', ' 끝까지') : lying('위아', ' 관통');
  if ((left || right) && (low || top)) return dx >= dy ? lying(low ? '아' : '위', left ? ' 끝에서' : ' 맞은 끝에서') : standing(left ? '왼' : '오', low ? ' 끝에서' : ' 맞은 끝에서');
  return low || top ? lying(low ? '아' : '위') : standing(left ? '왼' : '오');
}

/** 칸으로 셈한 답(앱의 셈을 쓰지 않는다): 넓은 두 면에서 보이는 깊이들, 온전한 상자 모양의 옆 홈, 여러 상자로 나뉘는 이어진 홈(570차 — 저마다 옆면에서 판 것), 모르는 것이 있나, 떨어진 덩이의 수, 칸마다 앞뒤에서 보이는 깊이 */
function answer(size: V, bites: Bite[]): { bad: boolean; parts: number; depths: number[]; slots: Bite[]; ties: Bite[][]; side: boolean; holes: boolean; cells: { p: P2; top: number; low: number }[]; fill: number; skin: number; same: boolean; notch: boolean } {
  const ticks = [0, 1, 2].map((k) => [...new Set([0, size[k]!, ...bites.flatMap((b) => [b[k]!, b[k + 3]!])])].sort((a, b) => a - b));
  const [nx, ny, nz] = ticks.map((t) => t.length - 1) as V;
  const full = (x: number, y: number, z: number): boolean => x >= 0 && y >= 0 && z >= 0 && x < nx && y < ny && z < nz && !bites.some((b) => ticks[0]![x]! >= b[0] && ticks[0]![x + 1]! <= b[3] && ticks[1]![y]! >= b[1] && ticks[1]![y + 1]! <= b[4] && ticks[2]![z]! >= b[2] && ticks[2]![z + 1]! <= b[5]);
  const around = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const;
  // 모서리만 맞닿은 칸이 있으면 닫힌 입체로 그릴 수 없다
  let bad = false;
  for (let x = -1; x < nx; x++) for (let y = -1; y < ny; y++) for (let z = -1; z < nz; z++) {
    const g = (i: number, j: number, k: number): boolean => full(x + i, y + j, z + k);
    const q = (a: boolean, b: boolean, c: boolean, d: boolean): boolean => a === d && b === c && a !== b;
    if (q(g(0, 0, 0), g(1, 0, 0), g(0, 1, 0), g(1, 1, 0)) || q(g(0, 0, 0), g(1, 0, 0), g(0, 0, 1), g(1, 0, 1)) || q(g(0, 0, 0), g(0, 1, 0), g(0, 0, 1), g(0, 1, 1))) bad = true;
  }
  /** 이어진 칸 덩이들 */
  const lumps = (cells: Set<string>): V[][] => {
    const out: V[][] = [];
    for (const k0 of cells) {
      cells.delete(k0);
      const l = [k0.split(',').map(Number) as V];
      for (const [x, y, z] of l) for (const [i, j, k] of around) if (cells.delete(`${x + i},${y + j},${z + k}`)) l.push([x + i, y + j, z + k]);
      out.push(l);
    }
    return out;
  };
  const depths = new Set<number>();
  const kind = new Map<string, 'cover' | 'open'>();
  const solid = new Set<string>();
  const cells: { p: P2; top: number; low: number }[] = [];
  let [holes, notch, fill, plan] = [false, false, 0, 0];
  const skin = [0, 0];
  for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) {
    const zs = Array.from({ length: nz }, (_, z) => z).filter((z) => full(x, y, z));
    const p: P2 = [(ticks[0]![x]! + ticks[0]![x + 1]!) / 2, (ticks[1]![y]! + ticks[1]![y + 1]!) / 2];
    for (const z of zs) solid.add(`${x},${y},${z}`), (fill += (ticks[0]![x + 1]! - ticks[0]![x]!) * (ticks[1]![y + 1]! - ticks[1]![y]!) * (ticks[2]![z + 1]! - ticks[2]![z]!));
    const [top, low] = zs.length ? [size[2] - ticks[2]![zs.at(-1)! + 1]!, ticks[2]![zs[0]!]!] : [Infinity, Infinity];
    cells.push({ p, top, low });
    holes ||= !zs.length;
    const size2 = (ticks[0]![x + 1]! - ticks[0]![x]!) * (ticks[1]![y + 1]! - ticks[1]![y]!);
    if (zs.length) plan += size2;
    else notch ||= !x || !y || x === nx - 1 || y === ny - 1;
    [top, low].forEach((d, k) => (skin[k]! += d ? 0 : size2));
    for (const d of [top, low]) if (d && d < Infinity) depths.add(d);
    for (let z = 0; z < nz; z++) if (!full(x, y, z)) kind.set(`${x},${y},${z}`, zs.length && z > zs[0]! && z < zs.at(-1)! ? 'cover' : 'open');
  }
  const slots: Bite[] = [];
  const ties: Bite[][] = [];
  let side = false;
  for (const c of lumps(new Set([...kind].flatMap(([k, v]) => (v === 'cover' ? [k] : []))))) {
    const [lo, hi] = [Math.min, Math.max].map((f) => [0, 1, 2].map((k) => f(...c.map((p) => p[k]!)))) as [V, V];
    const whole = c.length === [0, 1, 2].reduce((n, k) => n * (hi[k]! - lo[k]! + 1), 1);
    // 넓은 면에서 보이는 빈 데나 관통 구멍과 이어졌거나, 바깥 옆면에 닿지 않으면 모르는 것
    const alone = c.every(([x, y, z]) => around.every(([i, j, k]) => kind.get(`${x + i},${y + j},${z + k}`) !== 'open'));
    if (whole && alone && (!lo[0] || !lo[1] || hi[0] === nx - 1 || hi[1] === ny - 1)) slots.push([...lo.map((v, k) => ticks[k]![v]!), ...hi.map((v, k) => ticks[k]![v + 1]!)] as Bite);
    else {
      const [part] = alone ? cutsOf(size, c.map((p) => [...p.map((v, k) => ticks[k]![v]!), ...p.map((v, k) => ticks[k]![v + 1]!)] as unknown as Bite)) : [];
      if (part?.only && part.boxes.length > 1) ties.push(part.boxes);
      else side = true;
    }
  }
  // 바깥 크기가 그대로인가(끝에서 끝까지 깎여 줄어든 것은 다른 판이다)
  const left = [...solid].map((k) => k.split(',').map(Number) as V);
  const same = [nx, ny, nz].every((n, k) => left.some((c) => !c[k]) && left.some((c) => c[k] === n - 1));
  return { bad, parts: lumps(solid).length, same, notch, skin: Math.min(...skin) / plan, depths: [...depths].sort((a, b) => a - b), slots, ties, side, holes, cells, fill: fill / (plan * size[2]) };
}
/** 겹치고 맞닿기도 하는 옆면 홈과 넓은 면의 홈·턱·관통 구멍. big: 더 많고 크고 깊게 */
function random(r: () => number, big: boolean): { size: V; bites: Bite[] } {
  const int = (a: number, b: number): number => a + Math.floor(r() * (b - a + 1));
  const w = int(80, 300);
  const size: V = [w + int(20, 300), w, int(16, 36)];
  const [l, , t] = size;
  const bites: Bite[] = [];
  for (let k = int(1, big ? 8 : 5); k; k--) {
    const kind = r();
    if (kind < 0.55) {
      // 옆면: 가끔 앞 것과 높이를 같게
      const last = bites.at(-1);
      const z0 = last && r() < 0.4 && last[2] > 0 && last[2] < t - 4 ? last[2] : int(2, t - 6);
      const z1 = Math.min(t - 2, z0 + int(2, 8));
      const lying = r() < 0.5;
      const [long, across] = lying ? [l, w] : [w, l];
      const e = r();
      const [s0, s1] = e < 0.2 ? [0, long] : e < 0.4 ? [0, int(10, long - 5)] : e < 0.6 ? [int(5, long - 10), long] : ((a) => [a, int(a + 5, long - 3)])(int(5, long - 10));
      const deep = r() < 0.08 ? across : int(3, Math.floor(across / (big ? 1.2 : 3)));
      const [d0, d1] = r() < 0.5 ? [across - deep, across] : [0, deep];
      bites.push(lying ? [s0!, d0!, z0, s1!, d1!, z1] : [d0!, s0!, z0, d1!, s1!, z1]);
    } else {
      const [x0, y0] = [r() < 0.25 ? 0 : int(3, l - 30), r() < 0.25 ? 0 : int(3, w - 30)];
      const [x1, y1] = [r() < 0.2 ? l : Math.min(l - 3, x0 + int(8, big ? 260 : 60)), r() < 0.15 ? w : Math.min(w - 3, y0 + int(8, big ? 200 : 40))];
      const deep = int(2, Math.floor(t / (big ? 1.2 : 2)));
      bites.push(kind > 0.88 && x0 && y0 && x1 < l && y1 < w ? [x0, y0, 0, x1, y1, t] : r() < 0.5 ? [x0, y0, t - deep, x1, y1, t] : [x0, y0, 0, x1, y1, deep]);
    }
  }
  return { size, bites };
}
/** DXF의 고리에서 그 자리의 앞·뒤 깊이(관통이면 Infinity) */
function deepAt(rings: { layer: string; pts?: P2[] }[], p: P2, side: 'POCKET' | 'BACK'): number {
  const holds = (l: P2[]): boolean => l.reduce((on, a, k) => { const b = l[(k + 1) % l.length]!; return a[1] > p[1] !== b[1] > p[1] && p[0] < a[0] + ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) ? !on : on; }, false);
  if (rings.some((r) => r.layer === 'HOLES' && holds(r.pts!))) return Infinity;
  const on = new Map<number, boolean>();
  for (const r of rings) if (r.layer.startsWith(side) && holds(r.pts!)) on.set(Number(r.layer.split('_')[1]), !on.get(Number(r.layer.split('_')[1])));
  return Math.max(0, ...[...on].flatMap(([d, v]) => (v ? [d] : [])));
}

describe('567차: 겹치고 맞닿은 무작위 판', () => {
  it('선으로 나눠 그린 면은 어떻게 놓아도 변이 갈라지지 않는다(첫 점이 모퉁이에서 3 mm)', () => {
    const r = dice(209);
    const ents = carved([413, 228, 19], [[410, 199, 13, 413, 228, 16], [3, 0, 3, 106, 12, 7], [348, 0, 3, 350, 12, 7]], { lines: true });
    const { rows } = make(model([['가', ents, Array.from({ length: 24 }, () => T(pose(r), 3000 * r(), 3000 * r(), 3000 * r()))]])).list;
    expect(rows.map((x) => [x.count, x.slots!.map((s) => f1(s.edge)).sort()])).toEqual([[24, [228, 413, 413]]]);
  }, 30_000);
  it.each([
    ['상자 다섯까지', 5670, 60, false, { used: 59, over: 34, joined: 10, tied: 7, untied: 0, slots: 71, cells: 1743, hollow: 0, edges: 0, notch: 0, smaller: 0, split: 1 }],
    ['상자 여덟까지, 더 크고 깊게', 73, 40, true, { used: 32, over: 11, joined: 15, tied: 3, untied: 1, slots: 24, cells: 1300, hollow: 3, edges: 0, notch: 2, smaller: 0, split: 3 }],
  ])('적은 값과 DXF의 자리마다의 깊이가 칸으로 셈한 답과 같다: %s', (_, seed, many, big, counts) => {
    const r = dice(seed);
    const tally = { used: 0, over: 0, joined: 0, tied: 0, untied: 0, slots: 0, cells: 0, hollow: 0, edges: 0, notch: 0, smaller: 0, split: 0 };
    const out: string[] = [];
    for (let n = 0; n < many; n++) {
      const { size, bites } = random(r, big);
      const [l, w, t] = size;
      const want = answer(size, bites);
      const m = pose(r);
      const mirror = n % 3 === 0;
      if (mirror) for (const c of [0, 1, 2]) m[c] = -m[c]!;
      const far: V = [900 * r(), 900 * r(), 900 * r()];
      // 닫힌 입체로 그릴 수 없거나, 둘로 갈라졌거나, 두께·크기·윤곽이 달라진 것은 견주지 않는다
      const skip = want.bad ? 'edges' : want.notch ? 'notch' : !want.same ? 'smaller' : want.parts > 1 ? 'split' : null;
      if (skip) {
        tally[skip]++;
        continue;
      }
      const { list, dxf } = make(model([['가', carved(size, bites, n % 4 === 1 ? { lines: true } : n % 4 === 2 ? { digits: 4 } : {}), [T(m, ...far)]]]), n % 2 ? mfcOf : vffOf);
      const at = `${n} ${JSON.stringify([size, bites])}`;
      // 속이 절반 넘게 비었거나 넓은 면이 1/10도 남지 않은 것은 판이 아니다(563차부터)
      if (want.fill < 0.5 || want.skin < 0.1) {
        if (list.rows.length || list.other[0]!.why !== 'hollow') out.push(`${at} 판이 아니어야 함`);
        tally.hollow++;
        continue;
      }
      if (list.rows.length !== 1) {
        out.push(`${at} 판이 아님 ${list.other.map((x) => x.why).join()}`);
        continue;
      }
      const [row] = list.rows;
      const cut = dxf.rings.filter((x) => x.pts);
      const xs = cut.find((x) => x.layer === 'OUTLINE')!.pts!;
      const [x0, y0] = [Math.min(...xs.map((p) => p[0])), Math.min(...xs.map((p) => p[1]))];
      const got = [brief(row!.slots).map((s) => (s.includes('관통') ? s.replace(/^[위아]/, '위아').replace(/^[왼오]/, '왼오') : s)).sort(), !!row!.side, row!.depths.map(f1), row!.holes > 0];
      // 앞면이 어느 쪽인지와 180° 돌림은 놓인 모양이 정한다: 네 가지(거울로 놓았으면 거울 넷) 가운데 하나와 모두 맞아야 한다
      const views = [false, true].flatMap((turned) => [false, true].map((over) => {
        const flipX = turned !== (over !== mirror);
        const say = (l2: readonly Bite[]): string[] => l2.map(([a, b, c, d, e, f]) => told([...(flipX ? [l - d] : [a]), turned ? w - e : b, over ? t - f : c, flipX ? l - a : d, turned ? w - b : e, over ? t - c : f] as Bite, size));
        const deep = want.cells.every(({ p, top, low }) => {
          const q: P2 = [x0 + (flipX ? l - p[0] : p[0]), y0 + (turned ? w - p[1] : p[1])];
          return Math.abs(deepAt(cut, q, 'POCKET') - (over ? low : top)) < 0.06 && Math.abs(deepAt(cut, q, 'BACK') - (over ? top : low)) < 0.06 || (top === Infinity && deepAt(cut, q, 'BACK') === Infinity);
        });
        // 이어진 홈은 통째로 나눠 적거나(570차) 있다고만 적는다. 많이 적은 것부터 맞춰 본다
        let words = '', kept = -1;
        for (let k = (1 << want.ties.length) - 1; k >= 0 && kept < 0; k--) {
          words = JSON.stringify([say([...want.slots, ...want.ties.filter((_, i) => (k >> i) & 1).flat()]).sort(), want.side || k !== (1 << want.ties.length) - 1, want.depths, want.holes]);
          if (words === JSON.stringify(got)) kept = [...k.toString(2)].filter((c) => c === '1').length;
        }
        return { said: words, kept, deep };
      }));
      const fine = views.filter((v) => v.kept >= 0 && v.deep);
      if (!fine.length) out.push(`${at}\n   손 ${views[0]!.said}\n   앱 ${JSON.stringify(got)} ${views.map((v) => `${v.kept}/${v.deep}`).join(' ')}`);
      tally.tied += fine[0]?.kept ?? 0;
      tally.untied += want.ties.length - (fine[0]?.kept ?? 0);
      tally.used++;
      tally.slots += want.slots.length;
      tally.cells += want.cells.length;
      if (want.slots.length && want.depths.length) tally.over++;
      if (want.side && want.depths.length) tally.joined++;
    }
    expect(out).toEqual([]);
    // 견준 수(over: 넓은 면의 홈과 옆 홈이 함께, joined: 속에서 이어진 것, tied·untied: 이어진 옆 홈 가운데 나눠 적은 것과 있다고만 적은 것)와 까닭마다 뺀 수
    expect(tally).toEqual(counts);
  }, 30_000);
});

describe('567차: 끝이 둥근 옆면 홈(도미노·긴 구멍)', () => {
  it('길이(둥근 끝에서 끝까지)·폭·깊이를 적고 네모난 홈과 도면층이 다르다', () => {
    for (const [o, of] of [[{}, vffOf], [{}, mfcOf], [{ arcs: true, n: 6 }, vffOf], [{ arcs: true, n: 7 }, mfcOf], [{ n: 24 }, vffOf]] as const) {
      const { list, dxf } = make(model([['가', domino(SIZE, 250, 9, 28, 8, 20, o)]]), of);
      expect([list.rows.length, brief(list.rows[0]!.slots), list.rows[0]!.side, list.rows[0]!.bores, list.rows[0]!.depths]).toEqual([1, ['둥근 아500 236 5 28×8×20'], undefined, undefined, []]);
      expect(boxes(dxf, /_/)).toEqual([['OBLONG_5_W8', 236, 0, 264, 20, 560]]);
    }
    expect(one(domino(SIZE, 250, 9, 28, 8, 300, { through: true }))).toEqual([[expect.stringMatching(/^둥근 [위아]500 236 5 28×8×300 관통$/)], [], [], '', false]);
    // 한 변에 네모난 홈·둥근 구멍과 함께
    const both = domino(SIZE, 400, 9, 28, 8, 20, { on: board(rect(500, 300), 18, [{ edge: 0, at: 60, z: 9, r: 4, depth: 30 }, { edge: 0, at: 150, z: 9, r: 4 * Math.SQRT2, depth: 30, n: 4, phase: 45, plain: true }]) });
    const { rows } = make(model([['가', both]])).list;
    expect([rows.length, rows[0]!.bores!.map((x) => [x.at, x.d]), brief(rows[0]!.slots), rows[0]!.side]).toEqual([1, [[60, 8]], ['아500 146 5 8×8×30', '둥근 아500 386 5 28×8×20'], undefined]);
  });
  it('반원 둘이 아닌 것, 기울어진 것은 있다고만 적는다', () => {
    for (const [what, e] of [
      ['한쪽 끝이 눌린 것', domino(SIZE, 250, 9, 28, 8, 20, { end: 2 })],
      ['안쪽 끝이 두께 방향으로 기운 것', domino(SIZE, 250, 9, 28, 8, 20, { lean: 2 })],
      ['입구가 넓은 면에 나란하지 않은 것', domino(SIZE, 250, 8, 28, 8, 20, { dz: 1.5 })],
    ] as [string, Ents][])
      expect([what, one(e)]).toEqual([what, [[], [], [], '옆', false]]);
  });
  it('같은 부품: 네모난 홈과 갈리고, 돌리고 뒤집은 것은 같다', () => {
    const e = domino(SIZE, 100, 7, 28, 8, 20);
    const rows = (b: Ents, m: number[]): number[] => make(model([['가', e], ['나', b, [m]]])).list.rows.map((x) => x.count);
    expect(rows(carved(SIZE, [[86, 0, 3, 114, 20, 11]]), T(I, 0, 2000))).toEqual([1, 1]);
    expect(rows(domino(SIZE, 100, 7, 30, 8, 20), T(I, 0, 2000))).toEqual([1, 1]);
    for (const m of [T(spin(180), 500, 2300), T([1, 0, 0, 0, -1, 0, 0, 0, -1], 0, 2300, 18), T([0, 1, 0, 0, 0, 1, 1, 0, 0], 0, 2000)]) expect(rows(e, m)).toEqual([2]);
    expect(rows(e, T(MIRROR, 500, 2000))).toEqual([1, 1]);
  });
  it('재단 배치의 DXF에서도 도면층 이름이 같다', () => {
    const r = make(model([['가', domino(SIZE, 250, 7, 28, 8, 20)]]));
    const run = <A>(g: Generator<void, A>): A => {
      for (;;) {
        const x = g.next();
        if (x.done) return x.value;
      }
    };
    const plan = run(nestSteps(r.list.rows, { length: 1000, width: 1000, kerf: 4, trim: 10, turn: false }));
    const dxf = readDxf(run(nestDxfSteps(plan, r.shapes!, r.list.rows.map((x) => x.size), r.list.unit, { names: ['가'], sheet: String })));
    expect(dxf.layers.filter((l) => l.startsWith('OBLONG'))).toEqual(['OBLONG_7_W8']);
  });
  it('넓은 면의 홈 밑을 지나도 적는다', () => {
    const e = cup(domino(SIZE, 250, 6, 28, 8, 30), 18, [250, 15], 10, 6);
    expect(one(e)).toEqual([['둥근 아500 236 8 28×8×30'], [], [6], '', false]);
  });
});

describe('567차: 둥근 구멍·끝이 둥근 홈과 그 위아래의 홈', () => {
  it('무작위로 놓아도 옆면의 것과 넓은 면의 것을 저마다 적는다', () => {
    const r = dice(5671);
    const int = (a: number, b: number): number => a + Math.floor(r() * (b - a + 1));
    const over = { bores: 0, slots: 0 };
    for (let n = 0; n < 36; n++) {
      const [w, d, h] = [int(300, 500), int(120, 280), int(18, 30)];
      // 옆면의 것은 두께의 가운데 띠에, 넓은 면의 홈은 그 위와 아래에
      const holes: Hole[] = Array.from({ length: int(1, 3) }, (_, k) => ({ edge: [1, 3][k % 2]!, at: 30 + 40 * k, z: h / 2, r: int(4, 8) / 2, depth: int(15, 60) }));
      const room = h / 2 - 5;
      const box: [number, number, number, number] = [int(5, 40), int(5, 20), int(60, w - 5), int(60, d - 5)];
      const e = board(rect(w, d), h, holes, { pocket: { box, depth: int(1, room) } });
      const long = int(20, 60);
      const at = int(50, w - 50);
      domino([w, d, h], at, h / 2, long, 8, int(10, 40), { on: e });
      const c: P2 = [int(25, w - 25), int(25, d - 25)];
      const deep = int(1, room);
      cup(e, h, c, 15, deep, false);
      const m = pose(r);
      if (n % 3 === 0) for (const k of [0, 1, 2]) m[k] = -m[k]!;
      const { list, dxf } = make(model([['가', e, [T(m, 900 * r(), 900 * r(), 900 * r())]]]), n % 2 ? mfcOf : vffOf);
      const what = `${n} ${JSON.stringify([w, d, h, holes, box, long, at, c, deep])}`;
      expect(list.rows.length, `${what} ${list.other[0]?.why}`).toBe(1);
      const [row] = list.rows;
      expect([row!.bores!.map((x) => `${f1(x.d)}×${f1(x.depth)} ${f1(x.z)}`).sort(), row!.slots!.map((x) => [x.round, f1(x.len), f1(x.wide), f1(x.z)]), row!.side, row!.slope, row!.depths.length], what).toEqual([holes.map((x) => `${2 * x.r}×${x.depth} ${f1(h / 2)}`).sort(), [[true, long, 8, f1(h / 2 - 4)]], undefined, undefined, new Set(row!.depths).size]);
      // 넓은 면의 홈은 하나는 앞, 하나는 뒤에 온전한 모양으로
      expect([boxes(dxf, /POCKET|BACK/).map((b) => b[5]), dxf.circles.map((x) => f1(x.r)), dxf.layers.filter((l) => /POCKET|BACK/.test(l)).map((l) => l.replace(/_.*/, '')).sort()], what).toEqual([[(box[2] - box[0]) * (box[3] - box[1])], [15], ['BACK', 'POCKET']]);
      const under = (x: number, y: number): boolean => (x > box[0] && x < box[2] && y > box[1] && y < box[3]) || Math.hypot(x - c[0], y - c[1]) < 15;
      over.bores += holes.filter((x) => Array.from({ length: x.depth }, (_, k) => under(x.edge === 1 ? w - k : k, x.edge === 1 ? x.at : d - x.at)).some(Boolean)).length;
      over.slots += under(at, 9) ? 1 : 0;
    }
    // 위에서 보아 겹친 수
    expect(over).toEqual({ bores: 10, slots: 3 });
  }, 30_000);
});

/** 둥근 구멍·끝이 둥근 홈(tubes)이 넓은 면의 네모 홈(boxes)을 스치거나 뚫고 지나는 판의 손셈. 견줄 수 없는 꼴이면 까닭 */
interface Pierced {
  /** 구멍마다 입구에서 이어진 벽이 닿은 깊이 */
  depth: number[];
  /** 입구에서 이어지지 않은 벽이 남았다 */
  more: boolean;
  /** 네모 칸마다 앞뒤에서 본 깊이(구멍은 메운 것으로) */
  cells: { p: P2; top: number; low: number }[];
  /** 앞뒤의 깊이마다 떨어진 자리의 수와 넓이(다른 깊이를 두른 것이 있으면 NaN — 더 깊은 것의 고리는 따로 두므로 빼지 않고 적는다) */
  spots: [Map<number, P2>, Map<number, P2>];
  ticks: [number[], number[]];
}
function pierced([w, d, h]: V, tubes: readonly Tube[], boxes: readonly Bite[]): Pierced | string {
  const ticks = [0, 1].map((k) => [...new Set([0, [w, d][k]!, ...boxes.flatMap((b) => [b[k]!, b[k + 3]!])])].sort((a, b) => a - b)) as [number[], number[]];
  const inBox = (x: number, y: number, z: number): boolean => boxes.some((b) => x > b[0] && x < b[3] && y > b[1] && y < b[4] && z > b[2] && z < b[5]);
  const depth: number[] = [];
  let more = false;
  for (const t of tubes) {
    const low = t.y0 === 0;
    const ys = [...new Set([t.y0, t.y1, ...ticks[1].filter((y) => y > t.y0 && y < t.y1)])].sort((a, b) => (low ? a - b : b - a));
    // 둘레를 잘게 따라가는 자리(위쪽 벽을 가로지르고 아래쪽 벽으로 돌아온다)
    const wide = t.s + t.r;
    const xs = Array.from({ length: 400 }, (_, k) => t.cx - wide * Math.cos((Math.PI * (k + 0.5)) / 400));
    const ring: P2[] = [...xs.map((x): P2 => [x, span(t, x)[1]]), ...xs.reverse().map((x): P2 => [x, span(t, x)[0]])];
    const n = ys.length - 1;
    const there = ring.map(([x, z]) => Array.from({ length: n }, (_, j) => !inBox(x, (ys[j]! + ys[j + 1]!) / 2, z)));
    const walk = (from: [number, number][]): [number, number][] => {
      const out = from.filter(([i, j]) => there[i]![j]);
      for (const [i, j] of out) there[i]![j] = false;
      for (const [i, j] of out)
        for (const [a, b] of [[(i + 1) % ring.length, j], [(i + ring.length - 1) % ring.length, j], [i, j + 1], [i, j - 1]] as const)
          if (there[a]![b]) {
            there[a]![b] = false;
            out.push([a, b]);
          }
      return out;
    };
    depth.push(walk(ring.map((_, i) => [i, 0])).reduce((m, [, j]) => Math.max(m, Math.abs(ys[j + 1]! - ys[0]!)), 0));
    for (let i = 0; i < ring.length; i++)
      for (let j = 0; j < n; j++) {
        if (!there[i]![j]) continue;
        more = true;
        // 이어지지 않은 벽이 넓은 면에서 다 보이면 바닥에 난 둥근 골이다(여기서는 견주지 않는다). 아래쪽 벽은 앞에서, 위쪽 벽은 뒤에서 본다
        if (walk([[i, j]]).every(([a, b]) => { const [x, y, up] = [ring[a]![0], (ys[b]! + ys[b + 1]!) / 2, a < xs.length]; return boxes.some((c) => x > c[0] && x < c[3] && y > c[1] && y < c[4] && (up ? c[2] === 0 && c[5] > span(t, x)[0] : c[5] === h && c[2] < span(t, x)[1])); })) return '바닥의 골';
      }
  }
  const [nx, ny] = ticks.map((t) => t.length - 1) as P2;
  const at = (x: number, y: number): P2 => [(ticks[0][x]! + ticks[0][x + 1]!) / 2, (ticks[1][y]! + ticks[1][y + 1]!) / 2];
  const over = ([x, y]: P2, side: 0 | 1): number => {
    const mine = boxes.filter((b) => x > b[0] && x < b[3] && y > b[1] && y < b[4]);
    if (mine.some((b) => !b[2] && b[5] === h)) return Infinity;
    return mine.reduce((m, b) => Math.max(m, side ? (b[2] ? 0 : b[5]) : b[5] === h ? h - b[2] : 0), 0);
  };
  const cells: Pierced['cells'] = [];
  for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) cells.push({ p: at(x, y), top: over(at(x, y), 0), low: over(at(x, y), 1) });
  const spots: Pierced['spots'] = [new Map(), new Map()];
  for (const side of [0, 1] as const) {
    const deep = cells.map((c) => (side ? c.low : c.top));
    // 깊이가 다른 두 홈의 경계가 꺾이는 모퉁이를 구멍이 통째로 먹으면 어디서 꺾이는지 모형에 남지 않는다
    for (let x = 1; x < nx; x++) for (let y = 1; y < ny; y++) {
      const near = [[1, 1], [0, 1], [1, 0], [0, 0]].map(([i, j]) => deep[(x - i!) * ny + y - j!]!);
      const both = [...new Set(near)].filter((z) => z && z < Infinity);
      const [u, v] = [ticks[0][x]!, ticks[1][y]!];
      if (both.length > 1 && !(near[0] === near[1] && near[2] === near[3]) && !(near[0] === near[2] && near[1] === near[3]) && tubes.some((t) => Math.abs(u - t.cx) < t.s + t.r && v > t.y0 - 0.01 && v < t.y1 + 0.01 && both.every((z) => { const [lo, hi] = span(t, u); return (side ? z : h - z) > lo && (side ? z : h - z) < hi; }))) return '단의 모퉁이가 먹힘';
    }
    // 모서리끼리만 닿은 자리는 고리가 어떻게 갈리는지 정하지 않았다
    for (let x = 1; x < nx; x++) for (let y = 1; y < ny; y++) { const [a, b, c, e] = [[1, 1], [0, 1], [1, 0], [0, 0]].map(([i, j]) => deep[(x - i!) * ny + y - j!]!); if ((a === e && b !== a && c !== a && a) || (b === c && a !== b && e !== b && b)) return '모서리만 닿음'; }
    const seen = new Set<number>();
    deep.forEach((z, from) => {
      if (!z || z === Infinity || seen.has(from)) return;
      const l = [from];
      seen.add(from);
      for (const k of l)
        for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const [x, y] = [Math.floor(k / ny) + i, (k % ny) + j];
          const to = x * ny + y;
          if (x >= 0 && y >= 0 && x < nx && y < ny && !seen.has(to) && deep[to] === z) seen.add(to), l.push(to);
        }
      // 그 자리의 평평한 바닥이 구멍에 모두 먹혔으면 깊이를 알 수 없다
      const floor = side ? z : h - z;
      const flat = l.some((k) => {
        const [x0, x1, y0, y1] = [ticks[0][Math.floor(k / ny)]!, ticks[0][Math.floor(k / ny) + 1]!, ticks[1][k % ny]!, ticks[1][(k % ny) + 1]!];
        const ys = [y0, y1, ...tubes.flatMap((t) => [t.y0, t.y1])].filter((y) => y >= y0 && y <= y1).sort((a, b) => a - b);
        for (let j = 1; j < ys.length; j++) {
          let run = 0;
          if (ys[j]! - ys[j - 1]! > 0.5) for (let x = x0 + 0.1; x < x1; x += 0.2) if ((run = tubes.some((t) => { const [lo, hi] = span(t, x); return t.y0 < ys[j]! && t.y1 > ys[j - 1]! && floor > lo && floor < hi; }) ? 0 : run + 1) > 2) return true;
        }
        return false;
      });
      const [count, area] = spots[side].get(z) ?? [0, 0];
      // 바깥에서 닿지 않는 칸이 있으면 두른 것이다
      const all = new Set(l);
      const out = deep.flatMap((_, k) => (!all.has(k) && (k < ny || k >= deep.length - ny || k % ny === 0 || k % ny === ny - 1) ? [k] : []));
      const far = new Set(out);
      for (const k of out) for (const to of [k - ny, k + ny, k - 1, k + 1]) if (to >= 0 && to < deep.length && !all.has(to) && !far.has(to)) far.add(to), out.push(to);
      const size = (k: number): number => (ticks[0][Math.floor(k / ny) + 1]! - ticks[0][Math.floor(k / ny)]!) * (ticks[1][(k % ny) + 1]! - ticks[1][k % ny]!);
      spots[side].set(z, [count + (flat ? 1 : NaN), area + l.reduce((n, k) => n + size(k), l.length + far.size < deep.length ? NaN : 0)]);
    });
    if ([...spots[side].values()].some(([n]) => Number.isNaN(n))) return '바닥이 없음';
  }
  return { depth, more, cells, spots, ticks };
}
/** 0.25 mm 눈금으로(만든 치수가 모두 그 배수다) */
const q4 = (v: number): number => Math.round(4 * v) / 4;
/** steps: 같은 쪽의 홈을 겹치고 맞대어 단이 지게 한다 */
function piercing(r: () => number, steps: boolean): { size: V; tubes: Tube[]; boxes: Bite[]; lines: [0 | 1, number][] } {
  const int = (a: number, b: number): number => a + Math.floor(r() * (b - a + 1));
  const d = int(100, 220);
  const [w, h] = [d + int(40, 200), int(18, 34)];
  const boxes: Bite[] = [];
  const tubes: Tube[] = [];
  const clash = (a: Bite, b: Bite, m: number): boolean => [0, 1].every((k) => a[k]! < b[k + 3]! + m && b[k]! < a[k + 3]! + m);
  for (let k = int(1, 3); k; k--) {
    const last = boxes.at(-1);
    const next = steps && last && r() < 0.8;
    const [x0, y0] = next ? [r() < 0.3 ? last[r() < 0.5 ? 0 : 3] : int(last[0], last[3]), r() < 0.3 ? last[r() < 0.5 ? 1 : 4] : int(last[1], last[4])] : [int(8, w - 40), int(8, d - 30)];
    const kind = next ? (last[2] ? 0 : last[5] === h ? 1 : 0.5) : r();
    const deep = int(3, h - 5);
    const b: Bite = [x0, y0, kind < 0.45 ? h - deep : 0, Math.min(w - 8, x0 + int(6, 90)), Math.min(d - 8, y0 + int(8, 70)), kind < 0.45 ? h : kind < 0.9 ? deep : h];
    if (b[3] - b[0] < 5 || b[4] - b[1] < 5 || boxes.some((c) => c !== (next ? last : null) && clash(b, c, 4))) continue;
    boxes.push(b);
  }
  // 좌표가 거의 같은 것(1 mm 안쪽)은 만들지 않는다
  const near = (a: number, b: number): boolean => a !== b && Math.abs(a - b) < 0.9;
  for (let k = int(1, 3); k; k--) {
    const rad = int(6, 16) / 4;
    const s = r() < 0.35 ? int(4, 24) / 2 : 0;
    const b = boxes[int(0, boxes.length - 1)]!;
    const cx = r() < 0.85 ? int(b[0] - 3, b[3] + 3) : int(20, w - 20);
    const cz = int(Math.ceil(rad) + 2, h - Math.ceil(rad) - 2) + (r() < 0.5 ? 0.5 : 0);
    const low = r() < 0.5;
    const end = r() < 0.4 ? b[r() < 0.5 ? 1 : 4] : int(10, d - 10);
    const t: Tube = { cx, cz, r: rad, s, y0: low ? 0 : end, y1: low ? end : d, n: [s ? 24 : 12, 24, 24, 48, 96][int(0, 4)]! };
    if (cx - s - rad < 6 || cx + s + rad > w - 6 || t.y1 - t.y0 < 6 || t.y1 - t.y0 > d - 5 || cz + rad > h - 1.5 || cz - rad < 1.5) continue;
    if (tubes.some((u) => Math.abs(u.cx - cx) < u.s + s + u.r + rad + 2)) continue;
    if (boxes.some((c) => [c[0], c[3]].some((x) => [cx - s - rad, cx + s + rad].some((v) => Math.abs(x - v) < 0.9)) || [c[2], c[5]].some((z) => z > 0 && z < h && [cz - rad, cz + rad].some((v) => Math.abs(z - v) < 0.9)) || [c[1], c[4]].some((y) => near(t.y0, y) || near(t.y1, y)))) continue;
    tubes.push(t);
  }
  const lines = r() < 0.4 ? boxes.flatMap((b): [0 | 1, number][] => [[0, b[0]], [0, b[3]], [1, b[1]], [1, b[4]]]).filter(() => r() < 0.6) : [];
  return { size: [w, d, h], tubes, boxes, lines };
}

/** 그 판(ents)을 읽고 손셈과 견준다. bad: 네 가지 놓임(뒤집기 · 반 바퀴) 어느 것과도 다르면 그 까닭 */
function drilled(ents: Ents, [w, d, h]: V, tubes: readonly Tube[], want: Pierced, m: number[], of: (m: Model) => Uint8Array): { made: Made; bad: string | null } {
  const mirror = m[0]! * (m[4]! * m[8]! - m[5]! * m[7]!) - m[1]! * (m[3]! * m[8]! - m[5]! * m[6]!) + m[2]! * (m[3]! * m[7]! - m[4]! * m[6]!) < 0;
  const made = make(model([['가', ents, [m]]]), of);
  const { list, dxf } = made;
  if (list.rows.length !== 1) return { made, bad: `판이 아님 ${list.other.map((x) => x.why).join()}` };
  const [row] = list.rows;
  const cut = dxf.rings.filter((x) => x.pts);
  const edge = cut.find((x) => x.layer === 'OUTLINE')!.pts!;
  const [x0, y0] = [Math.min(...edge.map((p) => p[0])), Math.min(...edge.map((p) => p[1]))];
  const got = JSON.stringify([
    [...(row!.bores ?? []).map((x) => `${'왼오위아'[x.side]} ${q4(x.at)} ${q4(x.z)} ⌀${q4(x.d)}×${q4(x.depth)}`), ...(row!.slots ?? []).map((x) => `${'왼오위아'[x.side]} ${q4(x.at)} ${q4(x.z)} ${q4(x.len)}×${q4(x.wide)}×${q4(x.depth)}${x.round ? ' 둥근' : ''}`)].sort(),
    [!!row!.side, !!row!.slope, !!row!.tilt],
  ]);
  const views = [false, true].flatMap((turned) =>
    [false, true].map((over) => {
      const flip = turned !== (over !== mirror);
      const [X, Y] = [(x: number): number => (flip ? w - x : x), (y: number): number => (turned ? d - y : y)];
      const said = tubes
        .map((t, k) => {
          const side = (t.y0 === 0) !== turned ? '아' : '위';
          const z = over ? t.cz : h - t.cz;
          return t.s ? `${side} ${q4(X(t.cx) - t.s - t.r)} ${q4(z - t.r)} ${q4(2 * (t.s + t.r))}×${q4(2 * t.r)}×${q4(want.depth[k]!)} 둥근` : `${side} ${q4(X(t.cx))} ${q4(z)} ⌀${q4(2 * t.r)}×${q4(want.depth[k]!)}`;
        })
        .sort();
      const bad: string[] = [];
      for (const { p, top, low } of want.cells) {
        const q: P2 = [x0 + X(p[0]), y0 + Y(p[1])];
        const seen = [deepAt(cut, q, 'POCKET'), deepAt(cut, q, 'BACK')];
        if (top === Infinity ? seen[0] !== Infinity : [over ? low : top, over ? top : low].some((v, k) => Math.abs(seen[k]! - v) > 0.06)) bad.push(`자리 ${p.join()}: ${seen.join()}`);
      }
      // 고리의 꼭짓점은 모두 네모 홈의 모퉁이 자리에만 있다: 뿔도, 구멍 자리의 토막도 없다
      for (const x of cut.filter((x) => /POCKET|BACK|HOLES|OUTLINE/.test(x.layer)))
        for (const p of x.pts!) if (!want.ticks[0].some((v) => Math.abs(x0 + X(v) - p[0]) < 0.06) || !want.ticks[1].some((v) => Math.abs(y0 + Y(v) - p[1]) < 0.06)) bad.push(`${x.layer}의 꼭짓점 ${p.map((v, i) => q4(v - [x0, y0][i]!)).join()}`);
      for (const [k, name] of (['POCKET', 'BACK'] as const).entries())
        for (const [z, [count, area]] of want.spots[over ? 1 - k : k]!) {
          const same = cut.filter((x) => x.layer.startsWith(name) && Math.abs(Number(x.layer.split('_')[1]) - z) < 0.06);
          const outer = same.filter((x) => !same.some((o) => o !== x && o.area > x.area && deepAt([o], [(x.pts![0]![0] + x.pts![1]![0]) / 2, (x.pts![0]![1] + x.pts![1]![1]) / 2], name)));
          const sum = same.reduce((n, x) => n + (outer.includes(x) ? x.area : -x.area), 0);
          if (outer.length !== count || (area && Math.abs(sum - area) > 0.02 * (w + d))) bad.push(`${name} ${z}: 고리 ${outer.length}/${count}, 넓이 ${f1(sum)}/${area}`);
        }
      return { said: JSON.stringify([said, [want.more, false, false]]), bad };
    }),
  );
  return { made, bad: views.some((v) => v.said === got && !v.bad.length) ? null : [`앱 ${got}`, ...views.map((v) => `손 ${v.said === got ? '같음' : v.said} ${v.bad.slice(0, 4).join(' / ')}`)].join('\n   ') };
}

describe('567차: 구멍이 넓은 면의 홈을 스치거나 뚫고 지나는 판', () => {
  const tube = (cx: number, cz: number, r: number, y0: number, y1: number, s = 0, n = 24): Tube => ({ cx, cz, r, s, y0, y1, n });
  /** 홈마다 깊이 가로×세로 = 넓이 */
  const spots = (d: DxfFile): string[] => boxes(d, /POCKET|BACK|HOLES/).map(([l, a, b, c, e, n]) => `${l.split('_')[1] ?? '관통'} ${f1(c! - a!)}×${f1(e! - b!)}=${n}`).sort();
  const CASES: [string, V, Tube[], Bite[], [0 | 1, number][], string[]][] = [
    // 리드가 검토에서 찾은 꼴
    ['윤곽 밖으로 뿔이 뻗던 것', [317, 118, 32], [tube(55, 13, 3.5, 39, 118)], [[45, 51, 0, 116, 83, 14]], [], ['14 71×32=2272']],
    ['홈이 셋으로 갈라지고 가운데가 다른 깊이이던 것', [209, 136, 22], [tube(85, 14, 2.5, 0, 128)], [[66, 68, 0, 155, 128, 14]], [], ['14 89×60=5340']],
    ['그 구멍이 홈의 끝을 지나 더 간 것', [209, 136, 22], [tube(85, 14, 2.5, 0, 132)], [[66, 68, 0, 155, 128, 14]], [], ['14 89×60=5340']],
    ['끝이 둥근 홈: 같은 깊이의 고리가 둘이던 것', [225, 168, 30], [tube(162, 10.5, 2.75, 77, 168, 5.5)], [[156, 91, 0, 176, 126, 11]], [], ['11 20×35=700']],
    ['같은 깊이의 고리가 셋이던 것', [386, 209, 18], [tube(225, 13.5, 3, 0, 141)], [[197, 48, 0, 269, 76, 13]], [], ['13 72×28=2016']],
    ['그 면을 y = 48과 76에서 선으로 나눠 판이 빠지던 것', [386, 209, 18], [tube(225, 13.5, 3, 0, 141)], [[197, 48, 0, 269, 76, 13]], [[1, 48], [1, 76]], ['13 72×28=2016']],
    ['구멍의 가운데 줄에서 나눠 구멍을 못 찾던 것', [333, 162, 27], [tube(144, 5, 2.25, 0, 142)], [[144, 108, 0, 163, 154, 5]], [[0, 144]], ['5 19×46=874']],
    ['옆면이 비스듬하다던 것(앞뒤의 홈 둘)', [292, 110, 26], [tube(170, 9.5, 3.75, 0, 31)], [[118, 22, 11, 171, 73, 26], [155, 8, 0, 181, 16, 16]], [], ['15 53×51=2703', '16 26×8=208']],
    // 씨앗을 바꿔 가며 더 찾은 꼴
    ['끊긴 끝이 둥근 홈의 평평한 바닥이 너머의 홈에 드러난 것', [266, 111, 24], [tube(31, 14.5, 2.25, 22, 111), tube(93, 11.5, 3.5, 0, 82, 7.5)], [[93, 64, 11, 136, 102, 24], [64, 9, 0, 109, 31, 18]], [], ['13 43×38=1634', '18 45×22=990']],
    ['구멍이 0.08 mm만 비어져 나온 것', [318, 197, 31], [tube(37, 23.5, 4, 20, 197)], [[40, 140, 0, 93, 160, 26]], [], ['26 53×20=1060']],
    ['길고 가는 자리에 넓은 데가 달린 토막', [284, 210, 25], [tube(160, 9.5, 1.5, 98, 210, 8)], [[131, 156, 10, 155, 202, 25], [96, 66, 0, 160, 127, 20]], [[1, 156]], ['15 24×46=1104', '20 64×61=3904']],
    ['관통 구멍 같은 틈이 남던 것', [311, 127, 31], [tube(86, 7, 2.5, 19, 127, 6.5)], [[61, 91, 0, 104, 100, 14], [65, 10, 8, 106, 27, 31]], [], ['14 43×9=387', '23 41×17=697']],
    ['토막 96개로 그린 구멍', [314, 187, 20], [tube(215, 7.5, 2.5, 62, 187, 0, 96)], [[169, 62, 0, 222, 116, 7]], [], ['7 53×54=2862']],
    ['가려진 데가 거의 곧은 토막뿐인 구멍', [248, 205, 29], [tube(77, 6, 3, 64, 205, 0, 96)], [[29, 27, 0, 75, 35, 11]], [[0, 75]], ['11 46×8=368']],
    // 단이 진 홈: 나머지를 단의 줄에서 나눈다
    ['단을 가로지르는 구멍', [300, 150, 24], [tube(100, 14, 3, 0, 130)], [[80, 40, 14, 140, 70, 24], [80, 70, 12, 140, 100, 24]], [], ['10 60×30=1800', '12 60×30=1800']],
    ['단의 벽을 따라가는 구멍', [300, 150, 24], [tube(100, 15.5, 3, 0, 130)], [[80, 40, 14, 100, 100, 24], [100, 40, 12, 140, 100, 24]], [], ['10 20×60=1200', '12 40×60=2400']],
    ['홈 속의 더 깊은 홈', [300, 150, 24], [tube(100, 13, 3, 0, 130)], [[70, 30, 14, 150, 110, 24], [90, 50, 12, 120, 80, 24]], [], ['10 80×80=6400', '12 30×30=900']],
  ];
  it.each(CASES)('%s', (_, size, tubes, bites, lines, rings) => {
    const want = pierced(size, tubes, bites);
    if (typeof want === 'string') throw new Error(want);
    for (const [of, m] of [[vffOf, T(I)], [mfcOf, T(spin(37), 900, 400)], [vffOf, T([1, 0, 0, 0, 0, 1, 0, -1, 0], 40, 0, 300)]] as const) {
      const { made, bad } = drilled(bored(size, tubes, bites, { lines }), size, tubes, want, m, of);
      expect(bad).toBeNull();
      expect(spots(made.dxf)).toEqual(rings);
    }
  });
  it.each<[string, number, number, boolean, Record<string, number>]>([
    ['떨어진 홈', 90211, 40, false, { used: 27, bores: 39, spots: 44, '구멍 없음': 11, '점이 너무 가까움': 2 }],
    ['단이 진 홈', 4417, 40, true, { used: 24, bores: 40, spots: 33, '구멍 없음': 11, '점이 너무 가까움': 4, '단의 모퉁이가 먹힘': 1 }],
  ])('무작위: 구멍은 이어진 데까지, 홈은 구멍을 메운 온전한 모양으로 — %s', (_, seed, many, steps, counts) => {
    const r = dice(seed);
    const tally: Record<string, number> = { used: 0, bores: 0, spots: 0 };
    const out: string[] = [];
    for (let n = 0; n < many; n++) {
      const { size, tubes, boxes, lines } = piercing(r, steps);
      const turn = pose(r);
      if (n % 4 === 0) for (const c of [0, 1, 2]) turn[c] = -turn[c]!;
      const m = T(turn, 900 * r(), 900 * r(), 900 * r());
      const want = tubes.length ? pierced(size, tubes, boxes) : '구멍 없음';
      if (typeof want === 'string') {
        tally[want] = (tally[want] ?? 0) + 1;
        continue;
      }
      // 토막 96개짜리는 넷째 자리로 반올림하면 토막마다 방향이 흔들려 원으로 보지 않는 것이 있다
      const ents = bored(size, tubes, boxes, { lines, ...(n % 5 === 3 && tubes.every((t) => t.n! < 96) ? { digits: 4 } : {}) });
      // 앱은 0.01 mm 안쪽의 점을 한 점으로 본다. 구멍과 바닥이 만난 점이 토막의 점에 그만큼 붙은 꼴은 뺀다
      if (closest(ents) < 0.01) {
        tally['점이 너무 가까움'] = (tally['점이 너무 가까움'] ?? 0) + 1;
        continue;
      }
      const { bad } = drilled(ents, size, tubes, want, m, n % 2 ? mfcOf : vffOf);
      if (bad) out.push(`${n} ${JSON.stringify([size, tubes.map((t) => [t.cx, t.cz, t.r, t.s, t.y0, t.y1, t.n]), boxes, lines])}\n   ${bad}`);
      tally.used!++;
      tally.bores! += tubes.length;
      for (const l of want.spots) for (const [k] of l.values()) tally.spots! += k;
    }
    expect(out).toEqual([]);
    expect(tally).toEqual(counts);
  }, 30_000);
});

describe('567차: 비스듬히 깎은 데', () => {
  /** 넓은 면(z = 18)에서 원뿔로 판 자리. 바닥의 반지름 r1, through: 그 아래로 같은 반지름의 구멍이 끝까지 */
  const cone = (c: P2, r0: number, r1: number, depth: number, through: boolean, n = 24): Ents => {
    const e = board(rect(500, 300), 18, []);
    const ring = (z: number, r: number): number[] => Array.from({ length: n }, (_, k) => e.pts!.push([(c[0] + r * Math.cos((2 * Math.PI * k) / n)) / 25.4, (c[1] + r * Math.sin((2 * Math.PI * k) / n)) / 25.4, z / 25.4]) - 1);
    const flat = (z: number): number[][] => e.faces!.find((f) => f.loops[0]!.every((v) => Math.abs(e.pts![v]![2] * 25.4 - z) < 1e-6))!.loops;
    const [a, b] = [ring(18, r0), ring(18 - depth, r1)];
    const skirt = (x: number[], y: number[]): void => x.forEach((v, k) => e.faces!.push({ loops: [[v, x[(k + 1) % n]!, y[(k + 1) % n]!, y[k]!]] }));
    flat(18).push([...a].reverse());
    skirt(a, b);
    if (through) {
      const o = ring(0, r1);
      skirt(b, o);
      flat(0).push(o);
    } else e.faces!.push({ loops: [b] });
    return e;
  };
  const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;
  /** 앞면의 홈(y 140 ~ 160)의 바닥을 좁혀 벽을 기울인다. 두 벽이 똑같이 기울면 크기를 읽으므로(573차 — carves573 시험) 한쪽을 더 기울인다 */
  const lean = ([x, y, z]: V): V => [x, near(z, 12) && near(y, 140) ? 145 : near(z, 12) && near(y, 160) ? 158 : y, z];
  const even = ([x, y, z]: V): V => [x, near(z, 12) && near(y, 140) ? 145 : near(z, 12) && near(y, 160) ? 155 : y, z];
  /** 앞면의 아래쪽 변을 6 mm 깎는다 */
  const bevel = ([x, y, z]: V): V => [x, near(z, 18) && near(y, 0) ? 6 : y, z];
  const CASES: [string, Ents, boolean, boolean][] = [
    ['바깥 옆면을 깎은 판', carved(SIZE, [], { turn: bevel }), true, false],
    ['벽이 비스듬한 홈', carved(SIZE, [[100, 140, 12, 400, 160, 18]], { turn: lean }), false, true],
    ['끝에서 끝까지 난 벽이 비스듬한 홈', carved(SIZE, [[0, 140, 12, 500, 160, 18]], { turn: lean }), false, true],
    ['둘 다', carved(SIZE, [[100, 140, 12, 400, 160, 18]], { turn: (p) => bevel(lean(p)) }), true, true],
    ['두 벽이 똑같이 비스듬한 홈(573차에 읽음)', carved(SIZE, [[100, 140, 12, 400, 160, 18]], { turn: even }), false, false],
    ['바깥 옆면도 깎고 두 벽이 똑같이 비스듬한 홈', carved(SIZE, [[100, 140, 12, 400, 160, 18]], { turn: (p) => bevel(even(p)) }), true, false],
    ['관통 구멍의 접시 자리(573차에 읽음)', cone([250, 150], 6, 3, 3, true), false, false],
    ['원뿔로 판 홈', cone([250, 150], 20, 12, 6, false), false, true],
    ['곧은 홈', carved(SIZE, [[100, 140, 12, 400, 160, 18]]), false, false],
  ];
  it.each(CASES)('%s: 바깥 옆면의 것과 넓은 면에서 깎은 것을 갈라 적는다', (_, e, slope, tilt) => {
    const { list } = make(model([['가', e, [T(I), T(spin(30), 900), T([1, 0, 0, 0, -1, 0, 0, 0, -1], 0, 900, 90)]]]));
    expect(list.rows.map((x) => [x.count, !!x.slope, !!x.tilt, !!x.side])).toEqual([[3, slope, tilt, false]]);
  });
});

describe('567차: 보이는 몫(seen.ts)', () => {
  it('무작위로 놓은 세모들에서 덮이지 않은 넓이가 격자로 센 것과 같고, 조각은 서로 겹치지 않는다', () => {
    const r = dice(56);
    let [partly, tested] = [0, 0];
    const bad: string[] = [];
    for (const many of [3, 30, 90]) {
      const tri = (f: number, size: number): Flap => {
        const [x, y] = [100 * r(), 100 * r()];
        const p = Array.from({ length: 3 }, (): P2 => [x + size * (r() - 0.5), y + size * (r() - 0.5)]);
        const s = (p[1]![0] - p[0]![0]) * (p[2]![1] - p[0]![1]) - (p[1]![1] - p[0]![1]) * (p[2]![0] - p[0]![0]);
        return { f, p: s < 0 ? p.reverse() : p };
      };
      const flaps = Array.from({ length: 12 }, (_, f) => tri(f, 90));
      const covers = Array.from({ length: many }, (_, k) => tri(100 + k, 40));
      // 높이: 번호가 큰 것이 위. 앞의 셋은 덮는 것보다 위에 있다
      const high = (f: number): number => (f < 3 ? 1000 + f : f);
      const { seen, hid } = uncovered(flaps, covers, high, 1e-6);
      const holds = (p: P2[], q: P2): boolean => p.every((a, k) => { const b = p[(k + 1) % p.length]!; return (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) >= 0; });
      for (const { f, p } of flaps)
        for (let k = 0; k < 1500; k++) {
          const q: P2 = [130 * r() - 15, 130 * r() - 15];
          const want = holds(p, q) && (f < 3 || !covers.some((c) => holds(c.p, q)));
          // 점이 5만 개라 어긋난 것만 모은다
          const got = [(seen.get(f) ?? []).filter((x) => holds(x, q)).length, (hid.get(f) ?? []).filter((x) => holds(x, q)).length];
          if (got[0] !== (want ? 1 : 0) || got[1] !== (holds(p, q) && !want ? 1 : 0)) bad.push(`${many} ${f} ${q.join()} ${got.join()}`);
          tested += want ? 1 : 0;
        }
      partly += [...seen].filter(([f, l]) => f > 2 && l.length > 1).length;
    }
    expect(bad).toEqual([]);
    expect([partly > 10, tested > 500], `${partly} ${tested}`).toEqual([true, true]);
  }, 30_000);
  it('덮는 조각이 많아도 견주는 짝은 조각 수에 비례한다', () => {
    /** 띠 하나(두 세모)를 n × n 격자의 세모들이 바둑판처럼 덮는다 */
    const asked = (n: number): number => {
      let calls = 0;
      const covers = Array.from({ length: n * n }, (_, i): Flap => {
        const [x, y] = [i % n, Math.floor(i / n)];
        return { f: 10 + i, p: [[x, y], [x + 0.5, y], [x, y + 0.5]] };
      });
      const { seen } = uncovered([{ f: 0, p: [[0, 0], [n, 0], [n, n]] }, { f: 0, p: [[0, 0], [n, n], [0, n]] }], covers, (f) => (calls++, f), 1e-9);
      const area = seen.get(0)!.reduce((s, p) => s + p.reduce((v, a, k) => { const b = p[(k + 1) % p.length]!; return v + (a[0] * b[1] - a[1] * b[0]) / 2; }, 0), 0);
      expect(area).toBeCloseTo(n * n * 0.875, 6);
      return calls / (n * n);
    };
    const [few, more] = [asked(8), asked(24)];
    expect(more).toBeLessThan(few * 1.6);
  });
});
