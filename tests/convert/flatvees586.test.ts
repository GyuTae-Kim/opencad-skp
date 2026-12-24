/**
 * 586차: 바닥이 평평한 날로 판 V홈이 둥글게 끝나거나 서로 만난 것(src/convert/flatvees.ts)과, 완만한 날로 깊게 판 접는 상자(plates.ts의 swept). 답은 지은 이의 표다. 뾰족한 날은 vees585 시험이 본다.
 * 전에는 앞의 것을 「비스듬히 깎인 데가 있음」으로만 적었고, 120° 날의 접는 상자는 날개 끝이 옆으로 넓다고 목록에서 뺐다. 무작위로 지은 판의 견줌은 따로 한 번 했다(README)
 */
import { describe, expect, it } from 'vitest';
import type { PlateList } from '../../src/app/protocol';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { boxed, type Half, half, hewn, veeCut } from '../cutents';
import { MIRROR, spin, T } from '../plateents';
import { type Ents, vffOf } from '../twowriters';
import { compared, scene } from '../versusents';

type P = [number, number];
function read(e: Ents, m: number[]) {
  const s = skpToScene(vffOf(scene([['P', e, m]])), { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true });
  const r = sceneToPlates(s, 'a.skp', { ...openingScope(s), plates: { label: '{0}', bar: '{0}', guess: true } });
  return { row: (r.plates as PlateList).rows[0], why: (r.plates as PlateList).other.map((x) => x.why), loops: r.shapes?.[0] ?? [] };
}
/** 앞을 보게, 비스듬히 돌려 뒤집어서, 거울로 */
const POSES = [T(spin(0)), T([-0.6, 0.8, 0, 0.8, 0.6, 0, 0, 0, -1], 900, 20, 40), T(MIRROR, 25000, 17000)];
const box = boxed([0, 0, 0, 500, 300, 18]);
type Cut = { wide?: number; deep?: number; n?: number; ends?: 'round' | 'square'; foot?: number };
/** 바닥의 폭 3, 90° */
const cut = (p: P, q: P, { wide = 15, deep = 6, foot = 3, ...o }: Cut = {}): Half[] => veeCut(p, q, 18, wide, deep, { foot, ...o });
const SQ = { ends: 'square' as const };
const loop = (l: P[], o?: Cut): Half[][] => l.map((p, i) => cut(p, l[(i + 1) % l.length]!, o));
const FRAME: P[] = [[100, 50], [400, 50], [400, 250], [100, 250]];
/** 접는 상자의 펼친 꼴: 바닥 300 × 100에 날개 넷. by: 날개를 양쪽에서 좁힌 만큼 */
const net = (by: number, o: Cut): Half[][] => [
  ...[[-1, -1, 100 + by, 100], [400 - by, -1, 501, 100], [-1, 200, 100 + by, 301], [400 - by, 200, 501, 301], ...(by ? [[-1, -1, 100, 100 + by], [400, -1, 501, 100 + by], [-1, 200 - by, 100, 301], [400, 200 - by, 501, 301]] : [])].map(([a, b, c, d]) => boxed([a!, b!, -1, c!, d!, 19])),
  cut([-50, 100], [550, 100], o), cut([-50, 200], [550, 200], o), cut([100, -50], [100, 350], o), cut([400, -50], [400, 350], o),
];
/** 깊이 17.5에 각이 angle인 날 */
const fold = (angle: number, foot: number): Cut => ({ ...SQ, deep: 17.5, foot, wide: foot + 35 * Math.tan((angle * Math.PI) / 360) });
const f = (v: number): number => +v.toFixed(1);
const said = ({ row, why }: ReturnType<typeof read>): string =>
  !row ? `판이 아님 ${why}` : [
    ...(row.carves ?? []).map(({ len, wide, depth, shape: s }) => ({ len: len!, text: `${f(len!)}×${f(wide!)}×${f(depth)} ${s!.angle}°${s!.foot ? ` 바닥${f(s!.foot)}` : ''}${s!.round || s!.met ? ' ' : ''}${s!.round ? `r${s!.round}` : ''}${s!.met ? `m${s!.met}` : ''}${s!.fold === undefined ? '' : ` 접${f(s!.fold)}`}` })).sort((a, b) => a.len - b.len).map((x) => x.text),
    ...(row.tilt ? ['있다고만'] : []),
  ].join(' · ');

describe('586차: 바닥이 평평한 V홈', () => {
  // 길이×폭×깊이 각 바닥의 폭, r = 둥근 끝의 수, m = 다른 홈과 만난 끝의 수, 접 = 접는 선에 남은 두께. 둥근 끝은 폭의 절반만큼 더 간다
  it.each<[string, Half[][], string]>([
    ['두 끝이 둥긂', [cut([100, 150], [300, 150])], '215×15×6 90° 바닥3 r2'],
    ['여덟모로 그린 날', [cut([100, 100], [300, 200], { n: 8 })], '238.6×15×6 90° 바닥3 r2'],
    ['비스듬한 십자', [cut([100, 150], [300, 150]), cut([150, 50], [250, 250])], '215×15×6 90° 바닥3 r2 · 238.6×15×6 90° 바닥3 r2'],
    ['T자', [cut([100, 150], [300, 150]), cut([200, 150], [200, 250])], '107.5×15×6 90° 바닥3 r1m1 · 215×15×6 90° 바닥3 r2'],
    ['둥글게 돈 ㄱ자', [cut([100, 100], [300, 100]), cut([300, 100], [350, 100 + 50 * Math.sqrt(3)])], '107.5×15×6 90° 바닥3 r1m1 · 207.5×15×6 90° 바닥3 r1m1'],
    ['둥글게 돈 네모 둘레', loop(FRAME), '200×15×6 90° 바닥3 m2 · 200×15×6 90° 바닥3 m2 · 300×15×6 90° 바닥3 m2 · 300×15×6 90° 바닥3 m2'],
    ['끝까지 간 십자', [cut([-50, 150], [550, 150], SQ), cut([250, -50], [250, 350], SQ)], '300×15×6 90° 바닥3 · 500×15×6 90° 바닥3'],
    ['접는 상자(알루미늄 복합판을 접는 날의 꼴)', net(0, fold(90, 3)), '100×38×17.5 90° 바닥3 m2 접0.5 · 100×38×17.5 90° 바닥3 m2 접0.5 · 300×38×17.5 90° 바닥3 m2 접0.5 · 300×38×17.5 90° 바닥3 m2 접0.5'],
    ['날개가 좁은 접는 상자', net(3, fold(90, 1.5)), '94×36.5×17.5 90° 바닥1.5 접0.5 · 94×36.5×17.5 90° 바닥1.5 접0.5 · 294×36.5×17.5 90° 바닥1.5 접0.5 · 294×36.5×17.5 90° 바닥1.5 접0.5'],
    ['120° 날로 판 접는 상자', net(0, fold(120, 0)), '100×60.6×17.5 120° m2 접0.5 · 100×60.6×17.5 120° m2 접0.5 · 300×60.6×17.5 120° m2 접0.5 · 300×60.6×17.5 120° m2 접0.5'],
    // 날이 하나가 아니면 전처럼 있다고만
    ['바닥의 폭이 0.5 다른 십자', [cut([100, 150], [300, 150]), cut([200, 50], [200, 250], { foot: 3.5, wide: 15.5 })], '있다고만'],
    ['바닥의 폭이 0.5 다른, 곧게 끝난 십자', [cut([100, 150], [300, 150], SQ), cut([200, 50], [200, 250], { ...SQ, foot: 3.5, wide: 15.5 })], '있다고만'],
    ['깊이가 0.3 다른 T자', [cut([100, 150], [300, 150]), cut([200, 150], [200, 250], { wide: 14.4, deep: 5.7 })], '있다고만'],
    ['뾰족한 것과 평평한 것이 만남', [cut([100, 150], [300, 150]), cut([200, 50], [200, 250], { foot: 0, wide: 12 })], '있다고만'],
  ])('%s', (_, cuts, want) => {
    const e = hewn(box, cuts);
    expect(POSES.map((m) => said(read(e, m)))).toEqual(POSES.map(() => want));
  });
  it('크기를 읽지 못한 비스듬한 자리의 바닥은 곧은 홈으로 세지 않는다', () => {
    const { row } = read(hewn(box, [cut([100, 150], [300, 150]), cut([200, 50], [200, 250], { foot: 3.5, wide: 15.5 })]), POSES[0]!);
    expect([row!.mills ?? [], row!.depths]).toEqual([[], [6]]);
  });
  it('V홈의 벽과 한 평면이 아닌 넓은 비스듬한 끝은 전처럼 판이 아니다', () => {
    const wedge = [...box.filter(([n]) => n[0] <= 0), half([18, 0, 30], 500 * 18)];
    expect(said(read(hewn(wedge, []), POSES[0]!))).toBe('판이 아님 sloped');
    expect(said(read(hewn(wedge, [cut([100, -50], [100, 350], { ...SQ, foot: 0, wide: 12 })]), POSES[0]!))).toBe('판이 아님 sloped');
  });
  it('두 판 견주기: 다르게 놓은 같은 판은 그대로이고, 입구와 깊이가 같아도 바닥의 폭이 다르면 다른 것이다', async () => {
    const pair = async (now: Half[][]): Promise<string[]> => (await compared(scene([['P', hewn(box, loop(FRAME)), T(spin(200), 900)]]), scene([['P', hewn(box, now), T(spin(12))]]))).items.map((x) => x.what);
    expect(await pair(loop(FRAME))).toEqual(['same']);
    expect(await pair(loop(FRAME, { foot: 4 }))).toEqual(['drill']);
  });
});
