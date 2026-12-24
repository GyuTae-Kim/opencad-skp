/**
 * 579차: 각재(src/convert/plates.ts · bars.ts · meets.ts)와 원재에서 자르기(lengths.ts) — 지을 때 넣은 길이 · 단면 · 구멍 자리로 답을 낸다.
 * (ㄱ) 판 · 각재 · 덩어리의 경계와 네모나지 않은 것
 * (ㄴ) 같은 각재: 스물네 자세와 거울
 * (ㄷ) 면 이름: 글 · DXF · 3D 보기의 면이 같은 자리를 가리킨다
 * (ㄹ) 끝을 비스듬히 자른 것 · 장부 · 반턱 · 속에서 만난 구멍
 * (ㅁ) 옆면에 낸 모퉁이만 둥근 자리(판)
 * (ㅂ) 원재: 손으로 셈한 것과 완전 탐색
 */
import { describe, expect, it } from 'vitest';
import type { PlateList, PlateRow } from '../../src/app/protocol';
import { barLots } from '../../src/convert/lengths';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { box2, circle, holed, type Sink, workSaid } from '../barents';
import { readDxf, type DxfFile } from '../dxfread';
import { drilled, scene } from '../mateents';
import { board, carved, I, type P2, T } from '../plateents';
import { type Ents, type Model, type V, vffOf } from '../twowriters';

function made(m: Model): { list: PlateList; dxf: DxfFile } {
  const s = skpToScene(vffOf(m), { name: 'm.skp', outline: true, extras: true, smooth: true });
  const r = sceneToPlates(s, 'm.skp', { ...openingScope(s), plates: { label: '{0}개 · 두께 {1}', bar: '{0}개 · 단면 {1}', guess: true } });
  if (typeof r.plates !== 'object') throw new Error('목록이 없음');
  return { list: r.plates, dxf: readDxf(new TextDecoder().decode(r.data)) };
}
const n2 = (v: number): number => +v.toFixed(2);
const name = (r: PlateRow): string => `${r.bar ? '각재' : '판'} ${r.size.map(n2).join('×')}`;
const works = (r: PlateRow | undefined): string[] => (r?.works ?? []).map(workSaid).sort();
const one = (e: Ents, ...at: number[][]): PlateList => made(scene([['가', e, ...(at.length ? at : [T(I)])]])).list;
const S: V = [700, 40, 40];
/** 48개 자세의 앞 스물넷은 돌린 것, 뒤 스물넷은 거울에 비춘 것 */
const POSES = ((): number[][] => {
  const all = [[0, 1, 2], [1, 2, 0], [2, 0, 1], [0, 2, 1], [2, 1, 0], [1, 0, 2]].flatMap((p, i) => Array.from({ length: 8 }, (_, s) => ({ m: p.map((k, j) => [0, 1, 2].map((v) => (v === k ? (s & (1 << j) ? -1 : 1) : 0))), odd: (Number(i > 2) + (s & 1) + ((s >> 1) & 1) + (s >> 2)) % 2 })));
  return [...all.filter((x) => !x.odd), ...all.filter((x) => x.odd)].map((x) => x.m.flat());
})();
const spread = (l: readonly number[][]): number[][] => l.map((m, k) => T(m, 1500 * (k % 7), 1500 * Math.floor(k / 7), 0));

describe('579차: 판 · 각재 · 덩어리의 경계', () => {
  it('폭이 두께의 1.5배(100 mm보다 두꺼우면 5배) 아래이고, 단면의 큰 변이 300 mm까지이고, 길이가 그 1.5배 이상이면 각재', () => {
    const said = (z: V): string => {
      const l = one(carved(z, []));
      return l.rows.length ? name(l.rows[0]!) : l.other.map((x) => x.why).join();
    };
    const bars: V[] = [[700, 40, 40], [700, 59.9, 40], [900, 110, 110], [900, 149, 100], [900, 160, 110], [1200, 300, 250], [60, 40, 40], [700, 5, 5]];
    expect(bars.map(said)).toEqual(bars.map((z) => `각재 ${z.join('×')}`));
    const flat: V[] = [[700, 60, 40], [700, 61, 40], [900, 151, 100], [900, 600, 110]];
    expect(flat.map(said)).toEqual(flat.map((z) => `판 ${z.join('×')}`));
    expect(([[1200, 301, 250], [59.8, 40, 40], [40, 40, 40], [900, 540, 110]] as V[]).map(said)).toEqual(Array(4).fill('block'));
  });
  it('같은 두께의 판이 있는 쫄대와 각재는 전처럼 판이고, 없으면 각재다', () => {
    const both = (a: V, b: V): string[] => made(scene([['가', carved(a, []), T(I)], ['나', carved(b, []), T(I, 0, 500)]])).list.rows.map(name);
    expect(both([700, 300, 18], [700, 25, 18])).toEqual(['판 700×300×18', '판 700×25×18']);
    expect(both([700, 300, 40], S)).toEqual(['판 700×300×40', '판 700×40×40']);
    expect(both([700, 300, 18], S)).toEqual(['판 700×300×18', '각재 700×40×40']);
    expect(one(carved([700, 25, 18], [])).rows.map(name)).toEqual(['각재 700×25×18']);
  });
  it('네모나지 않은 봉 · 속이 빈 것은 까닭과 함께 빠지고, 가늘어지거나 끝을 둥글린 것은 네모가 아닌 데가 있다고 적는다', () => {
    const poly = (n: number): P2[] => Array.from({ length: n }, (_, k) => [20 * Math.cos((2 * Math.PI * k) / n), 20 * Math.sin((2 * Math.PI * k) / n)]);
    const why = (e: Ents): string => { const l = one(e); return l.rows.map((r) => [name(r), ...works(r)].join(' ')).join() || l.other.map((x) => x.why).join(); };
    expect([why(board(poly(6), 700, [])), why(board(poly(8), 700, []))]).toEqual(['block', 'block']);
    expect(why(board(poly(24), 700, []))).toBe('sloped');
    expect(why(board([[0, 0], [40, 0], [40, 4], [4, 4], [4, 40], [0, 40]], 700, []))).toBe('hollow');
    expect(why(carved(S, [[0, 3, 3, 700, 37, 37]]))).toBe('hollow');
    expect(why(board([[0, 0], [700, 10], [700, 40], [0, 40]], 40, []))).toBe('각재 700×40×40 윤곽에 더 있음');
    expect(why(board([[0, 0], [690, 0], [697, 3], [700, 10], [700, 40], [0, 40]], 40, []))).toBe('각재 700×40×40 윤곽에 더 있음');
  });
});

describe('579차: 같은 각재', () => {
  const rows = (parts: Parameters<typeof scene>[0]): string[] => made(scene(parts)).list.rows.map((r) => `${r.count}개 ${works(r).join(' / ')}${r.twin === undefined ? '' : ' 짝'}`);
  it('정사각 단면은 어느 쪽으로 놓아도 한 줄이고, 구멍의 자리가 다르면 갈린다', () => {
    expect(rows([['가', carved(S, []), ...spread(POSES)]])).toEqual(['48개 ']);
    // 면의 가운데를 지나는 구멍은 거울에 비춰도 같다
    expect(rows([['가', drilled(S, [{ on: 'z+', at: [50, 20], r: 5, depth: 25 }]), ...spread(POSES)]])).toHaveLength(1);
    // 치우친 구멍은 거울에 비춘 것이 다른 부품이다
    const off = rows([['가', drilled(S, [{ on: 'z+', at: [50, 12], r: 5, depth: 25 }]), ...spread(POSES)]]);
    expect(off.map((x) => x.slice(0, 3))).toEqual(['24개', '24개']);
    expect(off.filter((x) => x.endsWith('짝'))).toHaveLength(2);
    const drill = (x: number, r = 5): Ents => drilled(S, [{ on: 'z+', at: [x, 20], r, depth: 25 }]);
    expect(rows([['가', drill(50), T(I)], ['나', drill(50), T(POSES[9]!, 0, 900)], ['다', drill(52), T(I, 0, 1800)], ['라', drill(50, 4), T(I, 0, 2700)], ['마', carved(S, []), T(I, 0, 3600)]]).map((x) => x.slice(0, 2))).toEqual(['2개', '1개', '1개', '1개']);
  });
  it('직사각 단면은 뒤집어도 한 줄, 두 면에 낸 구멍은 순서가 달라도 한 줄', () => {
    const e = drilled([700, 50, 40], [{ on: 'z+', at: [50, 25], r: 5, depth: 25 }, { on: 'y+', at: [120, 20], r: 5, depth: 25 }]);
    const l = one(e, ...spread(POSES.slice(0, 24)));
    expect(l.rows.map((r) => [r.count, name(r)])).toEqual([[24, '각재 700×50×40']]);
  });
});

describe('579차: 면 이름은 글 · DXF · 3D 보기에서 같은 자리다', () => {
  // 면마다 자리와 깊이가 모두 다른 구멍 하나씩
  const size: V = [700, 45, 40];
  const drills = [['z+', 50, 12, 10], ['z-', 80, 13, 11], ['y+', 110, 14, 12], ['y-', 140, 15, 13], ['x-', 16, 17, 14], ['x+', 18, 19, 15]] as const;
  const e = drilled(size, drills.map(([on, x, y, depth]) => ({ on, at: [x, y], r: 4, depth })));
  /** 지은 것에서 그 구멍의 입구 가운데 */
  const mouth = ([on, x, y]: (typeof drills)[number]): V => { const [L, W, H] = size; return on[0] === 'z' ? [x, y, on[1] === '+' ? H : 0] : on[0] === 'y' ? [x, on[1] === '+' ? W : 0, y] : [on[1] === '+' ? L : 0, x, y]; };
  const TURN = [0.36, 0.48, -0.8, -0.8, 0.6, 0, 0.48, 0.64, 0.6];
  const poses = [T(I), T(POSES[13]!, 300, 20, -70), T(TURN, -40, 900, 10)];
  it.each(poses.map((m, k) => [k, m] as const))('자세 %i: 글의 자리를 3D 보기의 면에서 재면 구멍의 입구다', (_, m) => {
    const { list, dxf } = made(scene([['가', e, m]]));
    const r = list.rows[0]!;
    expect([r.works?.length, r.frame?.length]).toEqual([6, 18]);
    const f = [0, 1, 2, 3, 4, 5].map((k) => r.frame!.slice(3 * k, 3 * k + 3));
    const [L, W, H] = r.size;
    const axis = (a: number, b: number, long: number): number[] => f[a]!.map((v, k) => (v - f[b]![k]!) / long);
    const [ex, ey, ez] = [axis(1, 0, L), axis(2, 3, W), axis(4, 5, H)];
    const at = (x: number, y: number, z: number): number[] => f[0]!.map((v, k) => v + x * ex[k]! + (y - W / 2) * ey[k]! + (z - H / 2) * ez[k]!);
    const world = (p: V): number[] => [0, 1, 2].map((k) => p[0] * m[3 * k]! + p[1] * m[3 * k + 1]! + p[2] * m[3 * k + 2]! + 25.4 * m[9 + k]!);
    const want = drills.map((d) => [...world(mouth(d)).map((v) => v.toFixed(1)), d[3]].join());
    const got = r.works!.map(({ face, at: [a, b], depth }) => [...(face < 2 ? at(face ? L : 0, a, H - b) : face < 4 ? at(a, face === 2 ? W : 0, H - b) : at(a, b, face === 4 ? H : 0)).map((v) => v.toFixed(1)), n2(depth!)].join());
    const zero = (s: string): string => s.replace(/-0\.0\b/g, '0.0');
    expect(got.map(zero).sort()).toEqual(want.map(zero).sort());
    // DXF: 앞면의 것은 POCKET, 뒷면의 것은 BACK, 옆의 넷은 위에서 본 네모
    const out = dxf.rings.find((x) => x.layer === 'OUTLINE')!.pts!;
    const [x0, y0] = [Math.min(...out.map((p) => p[0])), Math.min(...out.map((p) => p[1]))];
    const flat = r.works!.filter((w) => w.face > 3).map((w) => `${w.face === 4 ? 'POCKET' : 'BACK'}_${n2(w.depth!)} ${n2(w.at[0])},${n2(w.at[1])}`);
    expect(dxf.circles.map((c) => `${c.layer} ${n2(c.c[0] - x0)},${n2(c.c[1] - y0)}`).sort()).toEqual(flat.sort());
    const side = r.works!.filter((w) => w.face < 4).map(({ face, at: [a, b], depth }) => {
      const box = face === 0 ? [0, a - 4, depth!, a + 4] : face === 1 ? [L - depth!, a - 4, L, a + 4] : face === 2 ? [a - 4, W - depth!, a + 4, W] : [a - 4, 0, a + 4, depth!];
      return `SIDE_${n2(b)} ${box.map(n2).join()}`;
    });
    expect(dxf.rings.filter((x) => x.layer.startsWith('SIDE')).map(({ layer, pts }) => { const [xs, ys] = [pts!.map((p) => n2(p[0] - x0)), pts!.map((p) => n2(p[1] - y0))]; return `${layer} ${[Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].join()}`; }).sort()).toEqual(side.sort());
    expect(dxf.texts.at(-1)!.text).toBe('1개 · 단면 45 × 40 mm');
  });
  it('여섯 면의 구멍 · 홈 · 둥근 모퉁이 · 도미노 · 관통', () => {
    const at = (on: Sink['on'], ring: P2[], depth?: number, soft = false): Sink => ({ on, ring, soft, ...(depth === undefined ? {} : { depth }) });
    const l = one(holed([700, 50, 40], [at('z+', box2(100, 15, 140, 25), 12), at('z-', box2(200, 15, 240, 25, 3), 9, true), at('y+', box2(300, 10, 330, 20, 5), 20, true), at('y-', circle(400, 20, 6), 18, true), at('x-', box2(15, 15, 35, 23, 4), 25, true), at('z+', circle(500, 25, 5), undefined, true)]));
    const said = works(l.rows[0]);
    // 앞면과 아래쪽은 어느 쪽으로 잡아도 되므로 마주 보는 면까지 하나로 본다
    const free = said.map((s) => s.replace(/^(앞|뒤)/, '넓은').replace(/^(위|아래) /, '좁은 ').replace(/ @\S+/, '')).sort();
    expect(free).toEqual(['넓은 구멍 10×40 관통', '넓은 타원 40×10×9 R3', '넓은 홈 40×10×12', '왼끝 타원 20×8×25', '좁은 구멍 12×18', '좁은 타원 30×10×20'].map((s) => s.replace('타원 40×10×9', '홈 40×10×9')).sort());
  });
});

describe('579차: 각재의 끝과 장부, 만난 구멍', () => {
  const only = (e: Ents): string[] => { const l = one(e); expect([l.rows.length, l.rows[0]?.bar, l.other.length]).toEqual([1, true, 0]); return works(l.rows[0]); };
  it('비스듬히 자른 끝: 직각에서의 각과 짧은 쪽, 두 끝이 나란하거나 마주 봄', () => {
    const cut = (l: P2[], h = 40): string[] => only(board(l, h, []));
    const swap = (l: string[]): string => l.map((s) => s.replace(/짧은 쪽 /, '')).join(' / ');
    const other: Record<string, string> = { 위: '아래', 아래: '위', 앞: '뒤', 뒤: '앞' };
    const pair = (l: string[]): boolean => { const [a, b] = l.map((s) => s.split(' ').at(-1)!); return a === b; };
    expect(swap(cut([[0, 0], [700, 0], [660, 40], [0, 40]]))).toMatch(/^(왼|오른)끝 45° (위|아래|앞|뒤)$/);
    const frame = cut([[0, 0], [700, 0], [660, 40], [40, 40]]);
    expect([frame.length, pair(frame), frame.every((s) => / 45° /.test(s))]).toEqual([2, true, true]);
    const brace = cut([[0, 0], [660, 0], [700, 40], [40, 40]]);
    const [p, q] = brace.map((s) => s.split(' ').at(-1)!);
    expect([brace.length, other[p!] === q]).toEqual([2, true]);
    // 직사각 단면을 두께 쪽으로 기울인 것도: 30 mm에 15 mm → 26.6°
    expect(cut([[0, 0], [700, 0], [685, 30], [15, 30]]).every((s) => / 26\.6° /.test(s))).toBe(true);
  });
  it('장부 · 가름 홈 · 반턱 · 끝에서 끝까지 판 홈', () => {
    expect(only(carved(S, [[0, 0, 0, 30, 10, 40], [0, 30, 0, 30, 40, 40]]))).toEqual([expect.stringMatching(/^(왼|오른)끝 장부 (20×40|40×20)×30 @(0,10|10,0)$/)]);
    expect(only(carved(S, [[0, 0, 0, 30, 10, 40], [0, 28, 0, 30, 40, 40], [0, 10, 0, 30, 28, 5], [0, 10, 33, 30, 28, 40]]))).toEqual([expect.stringMatching(/^(왼|오른)끝 장부 (18×28|28×18)×30 /)]);
    expect(only(carved(S, [[0, 15, 0, 30, 25, 40]]))).toEqual([expect.stringMatching(/^(왼|오른)끝 홈 40×10×30 트임3 @0,15$|^(왼|오른)끝 홈 10×40×30 온폭 @15,0$/)]);
    expect(only(carved(S, [[300, 0, 20, 340, 40, 40]]))).toEqual([expect.stringMatching(/ 홈 40×40×20 온폭 @(300|360),0$/)]);
    expect(only(carved(S, [[0, 15, 30, 700, 25, 40]]))).toEqual([expect.stringMatching(/ 홈 700×10×10 트임3 @0,15$/)]);
    expect(only(carved(S, [[0, 15, 30, 600, 25, 40]]))).toEqual([expect.stringMatching(/ 홈 600×10×10 트임[12] @\d+,15$/)]);
  });
  it('이웃한 두 면의 장붓구멍이 속에서 만나도 저마다의 크기와 깊이로 적고, 이어졌다고 말한다', () => {
    // 다리의 두 면에서 10×30 자리: 바깥에서 15~25, 깊이 14는 만나지 않고 20은 만난다
    const leg = (d: number, dx = 0): Ents => carved([700, 40, 40], [[600, 15, 40 - d, 630, 25, 40], [600 + dx, 40 - d, 15, 630 + dx, 40, 25]]);
    const said = (e: Ents): string[] => only(e).map((s) => s.replace(/^\S+ /, '').replace(/ @\d+,/, ' ')).sort();
    expect(said(leg(14))).toEqual(Array(2).fill('홈 30×10×14 15'));
    expect(said(leg(20))).toEqual(Array(2).fill('홈 30×10×20 15 이어짐'));
    expect(said(leg(20, 10))).toEqual(Array(2).fill('홈 30×10×20 15 이어짐'));
    expect(said(leg(25, 40))).toEqual(Array(2).fill('홈 30×10×25 15'));
    // 지름 10 다보 구멍 둘: 이웃한 구멍에서 멀면 저마다
    const drill = (x: number): Ents => drilled(S, [{ on: 'z+', at: [50, 20], r: 5, depth: 25 }, { on: 'y+', at: [x, 20], r: 5, depth: 25 }]);
    expect(said(drill(62))).toEqual(Array(2).fill('구멍 10×25 20'));
    expect(said(drill(54))).toEqual(Array(2).fill('구멍 10×25 20 이어짐'));
    expect(said(drill(50))).toEqual(Array(2).fill('구멍 10×25 20 이어짐'));
  });
  it('면을 서로 자르지 않고 밀어 넣기만 한 구멍들도 저마다 읽는다(전에는 속이 비었거나 휜 것으로 빠졌다)', () => {
    const said = (...l: Sink[]): string[] => only(holed(S, l)).map((s) => s.replace(/^\S+ /, '').replace(/@\d+,/, '')).sort();
    const pit = (on: Sink['on'], x: number, depth?: number, r = 0): Sink => ({ on, ring: box2(x, 15, x + 30, 25, r), soft: r > 0, ...(depth === undefined ? {} : { depth }) });
    expect(said(pit('z+', 600, 20), pit('y+', 600, 20))).toEqual(Array(2).fill('홈 30×10×20 15 이어짐'));
    // 바닥이 이웃한 구멍의 벽과 꼭 같은 높이인 것, 바닥이 그 속에 있는 것, 옆으로 어긋난 것
    expect(said(pit('z+', 600, 25), pit('y+', 600, 25))).toEqual(Array(2).fill('홈 30×10×25 15 이어짐'));
    expect(said(pit('z+', 600, 20), pit('y+', 610, 28))).toEqual(['홈 30×10×20 15 이어짐', '홈 30×10×28 15 이어짐']);
    // 변만 맞닿으면 이어진 것이 아니다
    expect(said(pit('z+', 600, 20), pit('y+', 630, 20))).toEqual(Array(2).fill('홈 30×10×20 15'));
    expect(said(pit('z+', 600, 20, 3), pit('y+', 600, 30, 5))).toEqual(['타원 30×10×30 15 이어짐', '홈 30×10×20 R3 15 이어짐']);
    const drill = (on: Sink['on'], r: number, depth?: number): Sink => ({ on, ring: circle(600, 20, r), soft: true, ...(depth === undefined ? {} : { depth }) });
    expect(said(drill('z+', 5, 28), drill('y+', 4, 28))).toEqual(['구멍 10×28 20 이어짐', '구멍 8×28 20 이어짐']);
    expect(said(drill('z+', 5), drill('y+', 4, 28))).toEqual(['구멍 10×40 20 관통 이어짐', '구멍 8×28 20 이어짐']);
    // 끝에서 판 구멍이 두 구멍 속을 지나도 셋을 모두 적는다: 끝에서 60까지라 10~40의 두 구멍을 지난다
    expect(said(pit('z+', 10, 20), pit('y+', 10, 20), { on: 'x-', ring: circle(20, 20, 4), depth: 60, soft: true })).toEqual(['구멍 8×60 20 이어짐', ...Array(2).fill('홈 30×10×20 15 이어짐')]);
  });
});

describe('579차: 끝에서 판 구멍과 옆면 구멍이 면을 자르지 않고 겹친 것', () => {
  // 막힌 구멍의 바닥이 끝 구멍의 벽에 가려져, 자세에 따라 뚫린 것으로 적거나 빠뜨려 같은 부재가 두세 줄로 갈렸다
  const B: V = [700, 54, 49];
  const end = (depth: number): Sink => ({ on: 'x+', ring: box2(10, 20, 44, 34), depth });
  const drill = (on: Sink['on'], x: number, y: number, depth?: number): Sink => ({ on, ring: circle(x, y, 4), soft: true, ...(depth === undefined ? {} : { depth }) });
  const CASES: [string, V, Sink[], string[]][] = [
    ['끝 홈 + 뚫린 구멍', B, [end(32), drill('z+', 680, 27)], ['구멍 8×49 관통 이어짐', '홈 34×14×32 이어짐']],
    ['끝 홈 + 바닥이 그 속에 있는 구멍', B, [end(32), drill('z+', 680, 27, 20)], ['구멍 8×20 이어짐', '홈 34×14×32 이어짐']],
    ['끝 홈 + 그것을 지나는 구멍', B, [end(32), drill('z+', 680, 27, 36)], ['구멍 8×36 이어짐', '홈 34×14×32 이어짐']],
    ['끝 다보 + 이웃한 두 면의 다보', S, [drill('x+', 20, 20, 60), drill('z+', 660, 20, 25), drill('y+', 660, 20, 25)], ['구멍 8×25 이어짐', '구멍 8×25 이어짐', '구멍 8×60 이어짐']],
    ['끝 다보 + 넓은 면 다보', B, [drill('x+', 27, 24.5, 60), drill('z+', 660, 27, 30)], ['구멍 8×30 이어짐', '구멍 8×60 이어짐']],
    ['끝 장부구멍 + 장붓구멍', B, [end(40), { on: 'z+', ring: box2(670, 12, 690, 42), depth: 30 }], ['홈 20×30×30 이어짐', '홈 34×14×40 이어짐']],
    // 살이 겹쳐 뺀 부피로는 절반이 안 되는 것: 뚫린 구멍 셋 + 길이로 판 관통 홈 + 끝 구멍(깊이 5라 홈의 끝 83에 2 mm 닿는다)
    ['다섯이 겹친 것', [85, 25, 25], [{ on: 'z+', ring: circle(33.5, 7.5, 2), soft: true }, { on: 'x+', ring: circle(10, 14, 6), depth: 5, soft: true }, drill('z+', 34.5, 17.5), { on: 'y+', ring: box2(24, 3.5, 83, 19.5, 8), soft: true }, { on: 'z+', ring: circle(77.5, 17.5, 5.5), soft: true }],
      ['구멍 11×25 관통 이어짐', '구멍 12×5 이어짐', '구멍 4×25 관통 이어짐', '구멍 8×25 관통 이어짐', '타원 59×16×25 관통 이어짐']],
  ];
  it.each(CASES)('%s: 스물네 자세가 한 줄이고, 저마다의 크기와 깊이', (_, size, sinks, want) => {
    const l = one(holed(size, sinks), ...spread(POSES.slice(0, 24)));
    expect([l.rows.map((r) => [name(r), r.count, !!r.side, !!r.hidden]), l.other]).toEqual([[[`각재 ${size.join('×')}`, 24, false, false]], []]);
    expect(works(l.rows[0]).map((s) => s.replace(/^\S+ /, '').replace(/ @[^ ]+/, '')).sort()).toEqual(want);
  });
});

describe('579차: 판의 옆면에 낸 모퉁이만 둥근 자리', () => {
  it('6 mm 날로 판 자리를 옆면 홈으로 읽어 모퉁이의 반지름을 적고, DXF 도면층에 붙인다', () => {
    const e = (r: number, thick = 24): Ents => holed([500, 300, thick], [{ on: 'y+', ring: box2(100, 7, 140, 17, r), depth: 25, soft: true }]);
    const { list, dxf } = made(scene([['가', e(3), T(I)]]));
    const r = list.rows[0]!;
    expect([name(r), r.side, r.slots?.length]).toEqual(['판 500×300×24', undefined, 1]);
    const s = r.slots![0]!;
    expect([s.len, s.wide, s.depth, s.corner?.r, s.round].map((v) => (typeof v === 'number' ? n2(v) : v))).toEqual([40, 10, 25, 3, undefined]);
    expect(dxf.rings.map((x) => x.layer).filter((x) => x !== 'OUTLINE')).toEqual(['SLOT_7_W10_R3']);
    // 각진 자리와 끝이 둥근 자리는 전과 같다
    expect(one(e(0)).rows[0]!.slots!.map((x) => [x.corner, x.round])).toEqual([[undefined, undefined]]);
    expect(one(e(5)).rows[0]!.slots!.map((x) => [x.corner, x.round])).toEqual([[undefined, true]]);
  });
});

describe('579차: 원재에서 자르기', () => {
  type Rows = Parameters<typeof barLots>[0];
  const row = (len: number, count: number, size: [number, number] = [40, 40], mat = '참나무'): Rows[number] => ({ bar: true, size: [len, ...size], mats: [mat], count });
  it('톱날은 부재 사이마다 한 번: 꼭 맞는 것과 톱날만큼 모자란 것', () => {
    const said = (rows: Rows, stock = 3600, kerf = 4): unknown => barLots(rows, stock, kerf).map((l) => [l.size.join('×'), l.count, l.sure, l.stocks.map((x) => [x.times, x.cuts.map((c) => `${c.row + 1}번 ${c.n}`).join(), n2(x.left)]), l.over.map((o) => `${o.row + 1}번 ${o.n}`)]);
    // 897 × 4 + 4 × 3 = 3600
    expect(said([row(897, 4)])).toEqual([['40×40', 1, true, [[1, '1번 4', 0]], []]]);
    expect(said([row(897.1, 4)])).toEqual([['40×40', 2, true, [[1, '1번 3', 896.7], [1, '1번 1', 2698.9]], []]]);
    expect(said([row(3600, 1)])).toEqual([['40×40', 1, true, [[1, '1번 1', 0]], []]]);
    expect(said([row(3601, 2), row(700, 1)])).toEqual([['40×40', 1, true, [[1, '2번 1', 2896]], ['1번 2']]]);
    // 다리 700 넷과 가로대 1100 둘: 700 × 4 + 1100 × 2 + 4 × 5 = 5020 → 둘
    expect((said([row(700, 4), row(1100, 2)]) as [string, number, boolean][])[0]!.slice(0, 3)).toEqual(['40×40', 2, true]);
  });
  it('단면이나 재질이 다르면 따로, 같은 배치는 한 묶음', () => {
    const l = barLots([row(700, 10), row(700, 2, [60, 40]), row(700, 2, [40, 60]), row(700, 1, [40, 40], '소나무'), { ...row(700, 5), bar: undefined }], 3600, 4);
    expect(l.map((x) => [x.size.join('×'), x.mats[0], x.parts, x.count, x.stocks.map((s) => s.times)])).toEqual([['60×40', '참나무', 4, 1, [1]], ['40×40', '소나무', 1, 1, [1]], ['40×40', '참나무', 10, 2, [2]]]);
  });
  it('무작위 60벌: 원재를 넘지 않고, 빠뜨리지 않고, 완전 탐색보다 적지 않으며, 가장 적다고 한 것은 가장 적다', () => {
    let seed = 57921;
    const roll = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const fewest = (a: number[], stock: number, kerf: number): number => {
      let best = a.length;
      const bins: number[] = [];
      const go = (k: number): void => {
        if (bins.length >= best) return;
        if (k === a.length) return void (best = bins.length);
        for (let i = 0; i < bins.length; i++) {
          const v = bins[i]!;
          if (bins.indexOf(v) < i || v + kerf + a[k]! > stock + 1e-6) continue;
          bins[i] = v + kerf + a[k]!;
          go(k + 1);
          bins[i] = v;
        }
        bins.push(a[k]!);
        go(k + 1);
        bins.pop();
      };
      go(0);
      return best;
    };
    const tally: Record<string, number> = {};
    for (let t = 0; t < 60; t++) {
      const [stock, kerf] = [[2400, 3600][Math.floor(roll() * 2)]!, [0, 3, 4.5][Math.floor(roll() * 3)]!];
      const rows = Array.from({ length: 1 + Math.floor(roll() * 3) }, () => row(roll() < 0.2 ? stock / (2 + Math.floor(roll() * 3)) - (roll() < 0.5 ? kerf : 0) : Math.round(100 + roll() * stock * (roll() < 0.25 ? 1.6 : 0.7)), 1 + Math.floor(roll() * 3)));
      const [lot] = barLots(rows, stock, kerf);
      const got = rows.map(() => 0);
      for (const x of lot!.stocks) {
        const all = x.cuts.flatMap((c) => Array<number>(c.n).fill(rows[c.row]!.size[0]));
        expect(all.reduce((s, v) => s + v, kerf * (all.length - 1))).toBeLessThanOrEqual(stock + 0.021);
        for (const c of x.cuts) got[c.row]! += c.n * x.times;
      }
      for (const o of lot!.over) got[o.row]! += o.n;
      expect(got).toEqual(rows.map((r) => r.count));
      const least = fewest(rows.filter((r) => r.size[0] <= stock).flatMap((r) => Array<number>(r.count).fill(r.size[0])).sort((a, b) => b - a), stock, kerf);
      expect(lot!.count).toBeGreaterThanOrEqual(least);
      if (lot!.sure) expect(lot!.count).toBe(least);
      for (const k of [lot!.sure ? '가장 적음' : '어림', ...(lot!.over.length ? ['원재보다 김'] : [])]) tally[k] = (tally[k] ?? 0) + 1;
    }
    // 60벌 모두 완전 탐색과 견줬고, 어림이라 적은 것도 섞여 있다
    expect(tally).toEqual({ '가장 적음': 56, '어림': 4, '원재보다 김': 5 });
  });
});
