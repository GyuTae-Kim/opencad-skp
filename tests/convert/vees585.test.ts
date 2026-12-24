/**
 * 585차: 끝이 둥글거나 서로 만난 V홈(src/convert/vees.ts)의 크기 · 입구의 모양 · 접는 선과, 연귀로 자른 긴 쪽으로 트인 홈의 재단선(plates.ts의 slid). 답은 지은 이의 표다.
 * 전에는 그런 V홈을 「비스듬히 깎인 데가 있음」으로만 적고, 접는 상자의 펼친 판은 목록에서 빠지고, 연귀의 재단선에는 홈의 폭만큼 따낸 자리가 생겼다
 */
import { describe, expect, it } from 'vitest';
import type { PlateList, PlateLoop } from '../../src/app/protocol';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { boxed, type Half, half, hewn, veeCut, veeRing } from '../cutents';
import { MIRROR, spin, T } from '../plateents';
import { type Ents, vffOf } from '../twowriters';
import { compared, scene } from '../versusents';

type P = [number, number];
function read(e: Ents, m: number[]) {
  const s = skpToScene(vffOf(scene([['P', e, m]])), { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true });
  const r = sceneToPlates(s, 'a.skp', { ...openingScope(s), plates: { label: '{0}', bar: '{0}', guess: true } });
  return { row: (r.plates as PlateList).rows[0]!, loops: r.shapes![0]! };
}
/** 앞을 보게, 비스듬히 돌려 뒤집어서, 거울로 */
const POSES = [T(spin(0)), T([-1, 0, 0, 0, 1, 0, 0, 0, -1], 900, 20, 40), T(MIRROR, 25000, 17000)];
const box = boxed([0, 0, 0, 500, 300, 18]);
const cut = (p: P, q: P, { wide = 12, deep = 6, ...o }: { wide?: number; deep?: number; n?: number; ends?: 'round' | 'square'; foot?: number } = {}): Half[] => veeCut(p, q, 18, wide, deep, o);
const SQ = { ends: 'square' as const }, FOLD = { ...SQ, wide: 35, deep: 17.5 };
const f = (v: number): number => +v.toFixed(1);

/** 접는 상자의 펼친 꼴: 바닥 300 × 100에 날개 넷. by: 날개를 양쪽에서 좁힌 만큼 */
const net = (by: number, o: Parameters<typeof cut>[2]): Half[][] => [
  ...[[-1, -1, 100 + by, 100], [400 - by, -1, 501, 100], [-1, 200, 100 + by, 301], [400 - by, 200, 501, 301], ...(by ? [[-1, -1, 100, 100 + by], [400, -1, 501, 100 + by], [-1, 200 - by, 100, 301], [400, 200 - by, 501, 301]] : [])].map(([a, b, c, d]) => boxed([a!, b!, -1, c!, d!, 19])),
  cut([-50, 100], [550, 100], o), cut([-50, 200], [550, 200], o), cut([100, -50], [100, 350], o), cut([400, -50], [400, 350], o),
];
const loop = (l: P[]): Half[][] => l.map((p, i) => cut(p, l[(i + 1) % l.length]!));
const FRAME: P[] = [[100, 50], [400, 50], [400, 250], [100, 250]];

describe('585차: 끝이 둥글거나 서로 만난 V홈', () => {
  // 길이×폭×깊이 각, r = 둥근 끝의 수, m = 다른 홈과 만난 끝의 수, 접 = 접는 선에 남은 두께
  it.each<[string, Ents | Half[][], string]>([
    ['두 끝이 둥긂', [cut([100, 150], [300, 150])], '212×12×6 90° r2'],
    ['여덟모로 그린 날', [cut([100, 100], [300, 200], { n: 8 })], '235.6×12×6 90° r2'],
    ['60° 날, 한 끝은 판의 끝으로 트임', [cut([100, 150], [600, 150], { wide: 12 / Math.sqrt(3) })], '403.5×6.9×6 60° r1'],
    ['비스듬한 십자', [cut([100, 150], [300, 150]), cut([150, 50], [250, 250])], '212×12×6 90° r2 · 235.6×12×6 90° r2'],
    ['T자', [cut([100, 150], [300, 150]), cut([200, 150], [200, 250])], '106×12×6 90° r1m1 · 212×12×6 90° r2'],
    ['둥글게 돈 ㄱ자, 잘게 나눈 원', [cut([100, 100], [300, 100], { n: 36 }), cut([300, 100], [350, 100 + 50 * Math.sqrt(3)], { n: 36 })], '106×12×6 90° r1m1 · 206×12×6 90° r1m1'],
    ['셋이 만난 Y자', [0, 1, 2].map((i) => cut([250, 150], [250 + 100 * Math.cos((i * 2 * Math.PI) / 3), 150 + 100 * Math.sin((i * 2 * Math.PI) / 3)])), '106×12×6 90° r1m1 · 106×12×6 90° r1m1 · 106×12×6 90° r1m1'],
    ['둥글게 돈 네모 둘레', loop(FRAME), '200×12×6 90° m2 · 200×12×6 90° m2 · 300×12×6 90° m2 · 300×12×6 90° m2'],
    ['각진 네모 둘레', veeRing(FRAME, 12, 6, [500, 300, 18]), '200×12×6 90° m2 · 200×12×6 90° m2 · 300×12×6 90° m2 · 300×12×6 90° m2'],
    ['끝까지 간 십자는 만난 끝이 없음', [cut([-50, 150], [550, 150], SQ), cut([250, -50], [250, 350], SQ)], '300×12×6 90° · 500×12×6 90°'],
    ['접는 십자', [cut([-50, 150], [550, 150], FOLD), cut([250, -50], [250, 350], FOLD)], '300×35×17.5 90° 접0.5 · 500×35×17.5 90° 접0.5'],
    ['접는 줄 하나', [cut([200, -50], [200, 350], FOLD)], '300×35×17.5 90° 접0.5'],
    ['접는 상자', net(0, FOLD), '100×35×17.5 90° m2 접0.5 · 100×35×17.5 90° m2 접0.5 · 300×35×17.5 90° m2 접0.5 · 300×35×17.5 90° m2 접0.5'],
    ['날개가 좁은 접는 상자: 접는 줄은 날개가 붙은 데까지', net(3, FOLD), '94×35×17.5 90° 접0.5 · 94×35×17.5 90° 접0.5 · 294×35×17.5 90° 접0.5 · 294×35×17.5 90° 접0.5'],
    ['살이 두꺼우면 접는 선이 아님', net(0, SQ), '100×12×6 90° m2 · 100×12×6 90° m2 · 300×12×6 90° m2 · 300×12×6 90° m2'],
    // 깊이나 각이 하나가 아니거나 길이 휘었으면 전처럼 있다고만
    ['깊이가 다른 십자', [cut([100, 150], [300, 150]), cut([200, 50], [200, 250], { wide: 8, deep: 4 })], '있다고만'],
    ['깊이가 0.3 다른 T자', [cut([100, 150], [300, 150]), cut([200, 150], [200, 250], { wide: 11.4, deep: 5.7 })], '있다고만'],
    ['날의 각이 다른 십자', [cut([100, 150], [300, 150]), cut([200, 50], [200, 250], { wide: 13 })], '있다고만'],
    ['휜 길', Array.from({ length: 5 }, (_, i) => { const p = (k: number): P => [250 + 100 * Math.cos(k * 0.26), 150 + 100 * Math.sin(k * 0.26)]; return cut(p(i), p(i + 1)); }), '있다고만'],
    ['바닥이 평평함', [cut([100, 150], [300, 150], { wide: 15, foot: 3 })], '있다고만'],
    ['끝이 비스듬히 올라옴', [[...cut([100, 150], [600, 150], SQ).filter(([n]) => Math.abs(n[0]) < 1e-9), half([1, 0, -1], 382)]], '있다고만'],
  ])('%s', (_, made, want) => {
    const e = Array.isArray(made) ? hewn(box, made) : made;
    const got = POSES.map((m) => {
      const { row } = read(e, m);
      const l = (row.carves ?? []).sort((a, b) => a.len! - b.len!).map(({ len, wide, depth, shape: s }) => `${f(len!)}×${f(wide!)}×${f(depth)} ${s!.angle}°${s!.round || s!.met ? ' ' : ''}${s!.round ? `r${s!.round}` : ''}${s!.met ? `m${s!.met}` : ''}${s!.fold === undefined ? '' : ` 접${f(s!.fold)}`}`);
      return [...l, ...(row.tilt ? ['있다고만'] : [])].join(' · ');
    });
    expect(got).toEqual(POSES.map(() => want));
  });

  /** 도면의 고리가 두른 넓이(이어진 차례의 토막, 호는 반시계) */
  const area = ({ segs }: PlateLoop): number => {
    const run = segs.flatMap((s): P[] => {
      if (s.kind !== 'arc') return s.kind === 'line' ? [s.a, s.b] : [];
      const span = (((s.to - s.from) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      return Array.from({ length: 33 }, (_, i): P => [s.c[0] + s.r * Math.cos(s.from + (span * i) / 32), s.c[1] + s.r * Math.sin(s.from + (span * i) / 32)]);
    });
    return run.reduce((q, p, i) => { const o = run[(i + 1) % run.length]!; return q + (p[0] * o[1] - o[0] * p[1]) / 2; }, 0);
  };
  it('DXF: 입구의 모양이 겹치지 않고 홈을 꼭 채운다. 접는 선은 가운데 줄 하나이고, 뒤집으면 뒷면의 것이다', () => {
    const sum = (e: Ents): number => read(e, POSES[0]!).loops.filter((l) => l.layer === 'VEE_6_A90').reduce((s, l) => s + area(l), 0);
    expect(sum(hewn(box, [cut([100, 150], [300, 150])]))).toBeCloseTo(200 * 12 + 36 * Math.PI, 0);
    // 네모 둘레: 바깥 네모에서 안쪽 네모를 뺀 것. 둥근 귀는 모퉁이의 네모가 사분원이 된다
    expect(sum(veeRing(FRAME, 12, 6, [500, 300, 18]))).toBeCloseTo(312 * 212 - 288 * 188, 0);
    expect(sum(hewn(box, loop(FRAME)))).toBeCloseTo(312 * 212 - 288 * 188 - 4 * 36 + 36 * Math.PI, 0);
    const names = (m: number[]): string => read(hewn(box, [cut([200, -50], [200, 350], FOLD)]), m).loops.map((l) => `${l.layer}:${l.segs.length}`).join(' ');
    expect(POSES.map(names)).toEqual(['OUTLINE:4 VEE_17.5_A90:4 FOLD_17.5_A90:1', 'OUTLINE:4 BACKVEE_17.5_A90:4 BACKFOLD_17.5_A90:1', 'OUTLINE:4 VEE_17.5_A90:4 FOLD_17.5_A90:1']);
    const [line] = read(hewn(box, net(0, FOLD)), POSES[0]!).loops.filter((l) => l.layer.startsWith('FOLD'))[0]!.segs;
    expect(line!.kind === 'line' && Math.hypot(line!.a[0] - line!.b[0], line!.a[1] - line!.b[1])).toBeCloseTo(300, 3);
  });
  it('두 판 견주기: 다르게 놓은 같은 판은 그대로이고, 둥근 끝을 곧게 한 것과 하나를 더한 것을 가려 적는다', async () => {
    const pair = async (was: Half[][], now: Half[][]) => (await compared(scene([['P', hewn(box, was), T(spin(200), 900)]]), scene([['P', hewn(box, now), T(spin(12))]]))).items.map((x) => [x.what, x.resized?.length ?? 0, ...(x.works ?? []).map((w) => `${w.lost?.length ?? 0}>${w.more?.length ?? 0}`)].join(' '));
    const frame = loop(FRAME);
    expect(await pair(frame, frame)).toEqual(['same 0']);
    expect(await pair([cut([100, 150], [300, 150])], [cut([94, 150], [306, 150], SQ)])).toEqual(['drill 1']);
    expect(await pair(frame, [...frame, cut([100, 150], [400, 150])])).toEqual(['drill 0 0>1']);
  });
});

describe('585차: 연귀로 자른 긴 쪽으로 트인 홈의 재단선', () => {
  const open = (...ends: Half[]): Half[] => [...box.filter(([n]) => n[0] === 0), ...ends];
  const LEFT: Half = [[-1, 0, 0], 0], MITER = half([1, 0, 1], 500), TWO = half([-1, 0, 1], 0);
  const back = (y0: number, y1: number, d = 8): Half[] => boxed([-50, y0, -1, 600, y1, d]);
  // 재단하고 홈을 판 다음 끝을 비스듬히 자른다: 재단선은 네모이고 홈은 그 끝까지 간다
  const CASES: [string, Half[], Half[], string][] = [
    ['가운데 홈', open(LEFT, MITER), back(140, 160), '4 | 500×20'],
    ['두 끝이 연귀', open(TWO, MITER), back(140, 160), '4 | 500×20'],
    ['비스듬한 홈', open(LEFT, MITER), [half([-0.3, 1, 0], 40), half([0.3, -1, 0], -20), [[0, 0, 1], 8], [[0, 0, -1], 1], [[-1, 0, 0], 50], [[1, 0, 0], 600]], '4 | 500×170'],
    ['귀의 턱', open(LEFT, MITER), back(-1, 10), '4 | 500×10'],
    ['뒷면의 V홈', open(LEFT, MITER), veeCut([-50, 150], [600, 150], 0, 12, 6, SQ).map(([m, d]): Half => [[m[0], m[1], -m[2]], d]), '4 | 500×12'],
    ['곧은 데가 남은 모깎기', open(LEFT, [[1, 0, 0], 500], half([1, 0, 1], 508)), back(140, 160, 12), '4 | 500×20'],
    // 짧은 쪽의 홈과, 정말로 따낸 데는 그대로다
    ['짧은 쪽의 홈', open(LEFT, MITER), boxed([-50, 140, 10, 600, 160, 19]), '4 | 490×20'],
    ['끝까지 따낸 데', open(LEFT, MITER), boxed([470, 140, -1, 600, 160, 19]), '8 | '],
    ['끝을 통째로 판 턱', open(LEFT, MITER), boxed([480, -1, -1, 600, 301, 8]), '4 | 12×300'],
  ];
  it.each(CASES)('%s', (_, solid, groove, want) => {
    const e = hewn(solid, [groove]);
    const reach = ({ segs }: PlateLoop): string => [0, 1].map((k) => { const l = segs.flatMap((s) => (s.kind === 'line' ? [s.a[k]!, s.b[k]!] : [])); return f(l.reduce((m, v) => Math.max(m, v)) - l.reduce((m, v) => Math.min(m, v))); }).join('×');
    const got = POSES.map((m) => { const [out, ...rest] = read(e, m).loops; return `${out!.segs.length} | ${rest.map(reach).join(' + ')}`; });
    expect(got).toEqual(POSES.map(() => want));
  });
});
