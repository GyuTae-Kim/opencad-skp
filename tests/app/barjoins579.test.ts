// @vitest-environment jsdom
/**
 * 579차: 각재로 지은 것을 통째로 — 장부 · 다보 · 반턱의 여유와 두 판 견주기의 글(src/convert/mates.ts · versus.ts · src/app/joinview.ts · versusview.ts).
 * 답은 지을 때 넣은 크기에서만 낸다
 */
import { describe, expect, it } from 'vitest';
import { mixText } from '../../src/app/i18n';
import { joinDetails, joinName, joinRows } from '../../src/app/joinview';
import { plateDetails } from '../../src/app/platesview';
import type { PlateList } from '../../src/app/protocol';
import { DEFAULT_UNITS } from '../../src/app/units';
import { versusSay } from '../../src/app/versusview';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { box2, circle, holed } from '../barents';
import { type Drill, drilled, scene } from '../mateents';
import { type Bite, carved, I, T } from '../plateents';
import { type Ents, type Model, type V, vffOf } from '../twowriters';
import { compared } from '../versusents';

const MM = { ...DEFAULT_UNITS, lengthUnit: 'mm' as const };
const n1 = (v: number): string => String(+v.toFixed(1)), n2 = (v: number): string => String(+v.toFixed(2));
function made(m: Model): PlateList {
  const s = skpToScene(vffOf(m), { name: 'm.skp', outline: true, extras: true, smooth: true });
  return sceneToPlates(s, 'm.skp', { ...openingScope(s), plates: { label: '{0}개 · 두께 {1}', guess: true } }).plates as PlateList;
}
/** 이음마다 「몇 개 × 글」. 살필 것에는 ! */
const joins = (l: PlateList): string[] => {
  const by = new Map<string, number>();
  for (const x of joinRows(l)) {
    const name = mixText(joinName(l, x)).replace(/\d+\. /g, '').replace(/ \[\d+\/\d+\]/g, '');
    const t = `${x.look ? '!' : ''}${name} | ${joinDetails(l, x, n1, n2, 'mm').map(mixText).join(' · ').replace(/\d+\. /g, '').replace(/ \[\d+\/\d+\]/g, '')}`;
    by.set(t, (by.get(t) ?? 0) + 1);
  }
  return [...by].map(([t, n]) => `${n}× ${t}`).sort();
};
const rows = (l: PlateList): string[] => l.rows.map((r) => `${r.count}× ${r.bar ? '각재' : '판'} ${r.names.join()} ${plateDetails(r, MM).map(mixText).join(' · ')}`);
/** 옮긴 뒤의 x · y · z가 저마다 어느 쪽에서 오나 */
const turn = (x: V, y: V, z: V): number[] => [...x, ...y, ...z];
const [X, Y, Z]: V[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const minus = (v: V): V => v.map((x) => -x) as V;

/** 다리 60×60×700: 이웃한 두 면에 폭 10 · 길이 80의 장붓구멍. cut: 만난 구멍의 면을 서로 잘랐나 */
const legOf = (deep: number, cut: boolean): Ents => (cut
  ? carved([60, 60, 700], [[60 - deep, 15, 610, 60, 25, 690], [15, 60 - deep, 610, 25, 60, 690]])
  : holed([60, 60, 700], [{ on: 'x+', ring: box2(15, 610, 25, 690), depth: deep }, { on: 'y+', ring: box2(15, 610, 25, 690), depth: deep }]));
/** 테이블: 다리 넷, 두께 20 · 높이 100의 앞치마판에 두께 10 · 폭 80의 장부, 상판. deep: 장붓구멍의 깊이(장부는 1 mm 짧다) */
function table(deep: number, cut = true): Model {
  const [A, off, t, L, D] = [60, 10, 20, 1200, 700];
  const leg = legOf(deep, cut);
  const k = deep - 1;
  const apron = (l: number): Ents => carved([l + 2 * k, t, 100], [0, l + k].flatMap((x): Bite[] => [[x, 0, 0, x + k, 5, 100], [x, 15, 0, x + k, 20, 100], [x, 5, 0, x + k, 15, 10], [x, 5, 90, x + k, 15, 100]]));
  return scene([
    ['다리', leg, T(I), T(turn(minus(X), Y, Z), L, 0, 0), T(turn(X, minus(Y), Z), 0, D, 0), T(turn(minus(X), minus(Y), Z), L, D, 0)],
    ['긴 앞치마', apron(L - 2 * A), T(I, A - k, off, 600), T(I, A - k, D - off - t, 600)],
    ['짧은 앞치마', apron(D - 2 * A), T(turn(Y, minus(X), Z), off, D - A + k, 600), T(turn(Y, minus(X), Z), L - off - t, D - A + k, 600)],
    ['상판', carved([L + 40, D + 40, 25], []), T(I, -20, -20, 700)],
  ]);
}

/**
 * 다리의 장붓구멍: 길이 690−610=80, 폭 25−15=10, 왼쪽 끝(z=0)에서 610. 앞쪽 면으로 삼은 면에 따라 아래쪽에서 25−10=15이거나 60−25=35이고,
 * 옆의 구멍은 그때 위쪽이나 아래쪽 면에 있으면서 앞쪽 면에서 60−25=35다
 */
const legs = (deep: number, low: boolean, more = ''): string => {
  const slot = (face: string, from: string, at: number): string => `${face} 면 홈 1개: 길이 80, 폭 10, 깊이 ${deep}, 왼쪽 끝에서 홈까지 610, ${from} 면에서 홈까지 ${at} mm${more}`;
  return `4× 각재 다리 700 × 60 × 60 mm · ${slot('앞쪽', '아래쪽', low ? 15 : 35)} · ${slot(low ? '위쪽' : '아래쪽', '앞쪽', 35)}${more && ' · 서로 이어진 구멍과 홈은 저마다 그 면에서 잰 깊이로 적음'}`;
};

describe('579차: 각재로 지은 것', () => {
  it('테이블: 다리의 이웃한 두 면에 끼운 앞치마판의 장부 여덟이 모두 여유 폭 0 · 두께 0 · 깊이 1', () => {
    const l = made(table(20));
    expect(l.other).toEqual([]);
    // 앞치마: 1200−120+2×19=1118, 700−120+2×19=618. 볼따구니는 두 끝의 앞뒤에 80 × 19 × 5(588차부터 크기까지). 상판 1200+40, 700+40
    expect(rows(l)).toEqual([
      '1× 판 상판 1240 × 740 × 25 mm',
      '2× 판 긴 앞치마 1118 × 100 × 20 mm · 넓은 면 홈 2개: 길이 80, 폭 19, 깊이 5 mm · 넓은 면 홈 2개: 길이 80, 폭 19, 깊이 5 mm(뒷면)',
      '2× 판 짧은 앞치마 618 × 100 × 20 mm · 넓은 면 홈 2개: 길이 80, 폭 19, 깊이 5 mm · 넓은 면 홈 2개: 길이 80, 폭 19, 깊이 5 mm(뒷면)',
      legs(20, false),
    ]);
    // 장부의 폭 80 · 두께 10이 구멍과 같고 길이는 20−1=19. 앞치마의 위쪽 옆면은 장부를 뺀 1200−120=1080과 700−120=580
    const peg = '끼운 자리 1곳(80 × 10 mm): 여유 폭 0, 두께 0, 깊이 1 mm';
    expect(joins(l)).toEqual([
      `4× 긴 앞치마 → 다리 | 홈이나 구멍에 끼움 · 80 × 19 mm · ${peg}`,
      `4× 짧은 앞치마 → 다리 | 홈이나 구멍에 끼움 · 80 × 19 mm · ${peg}`,
      '2× 긴 앞치마 → 상판 | 옆면을 넓은 면에 댐 · 1080 × 20 mm',
      '2× 짧은 앞치마 → 상판 | 옆면을 넓은 면에 댐 · 580 × 20 mm',
      '4× 다리 → 상판 | 각재의 끝을 넓은 면에 댐 · 60 × 60 mm',
    ].sort());
  });
  it.each([true, false])('장붓구멍이 다리 속에서 만나도 여유는 같고, 서로 부딪히는 두 장부는 살필 것이다(면을 서로 자름: %s)', (cut) => {
    const l = made(table(45, cut));
    expect(l.other).toEqual([]);
    expect(rows(l).filter((s) => s.includes('다리')).map((s) => s.replace(/아래쪽 면에서 홈까지 15(.*)위쪽 면 홈/, '아래쪽 면에서 홈까지 35$1아래쪽 면 홈'))).toEqual([legs(45, false, '(이어짐)')]);
    // 장부 길이 45−1=44는 바깥 면에서 60−44=16까지 와, 바깥 면에서 15~25에 있는 이웃 장부와 9 mm 겹친다
    const peg = '끼운 자리 1곳(80 × 10 mm): 여유 폭 0, 두께 0, 깊이 1 mm';
    expect(joins(l).filter((s) => s.includes('파고듦') || s.includes('여유'))).toEqual([
      '2× !짧은 앞치마 → 긴 앞치마 | 홈이나 구멍에 끼움 · 80 × 9 mm · 9 mm 파고듦',
      '2× !긴 앞치마 → 짧은 앞치마 | 홈이나 구멍에 끼움 · 80 × 9 mm · 9 mm 파고듦',
      `4× 긴 앞치마 → 다리 | 홈이나 구멍에 끼움 · 80 × 44 mm · ${peg}`,
      `4× 짧은 앞치마 → 다리 | 홈이나 구멍에 끼움 · 80 × 44 mm · ${peg}`,
    ].sort());
  });
  it('만난 구멍의 면을 서로 자른 다리와 자르지 않은 다리는 한 줄이다', () => {
    const l = made(scene([['가', legOf(45, true), T(I)], ['나', legOf(45, false), T(turn(X, Z, minus(Y)), 200)]]));
    expect(l.rows.map((r) => r.count)).toEqual([2]);
  });
  it('각재 틀: 다보 구멍 여섯 쌍', () => {
    const post = drilled([800, 40, 40], [20, 400, 780].map((x) => ({ on: 'z+' as const, at: [x, 20] as [number, number], r: 5, depth: 25 })));
    const rail = drilled([400, 40, 40], (['x-', 'x+'] as const).map((on) => ({ on, at: [20, 20] as [number, number], r: 5, depth: 25 })));
    const l = made(scene([['세로대', post, T(turn(Z, Y, X)), T(turn(minus(Z), Y, X), 480, 0, 0)], ['가로대', rail, T(I, 40), T(I, 40, 0, 380), T(I, 40, 0, 760)]]));
    const end = (side: string): string => `${side} 끝면 구멍 1개: 지름 10, 깊이 25, 앞쪽 면에서 20, 아래쪽 면에서 20 mm`;
    expect(rows(l)).toEqual([
      '2× 각재 세로대 800 × 40 × 40 mm · 앞쪽 면 구멍 3개: 지름 10, 깊이 25, 왼쪽 끝에서 20, 400, 780, 아래쪽 면에서 20 mm',
      `3× 각재 가로대 400 × 40 × 40 mm · ${end('왼쪽')} · ${end('오른쪽')}`,
    ]);
    // 가로대의 z는 0~40 · 380~420 · 760~800이라 가운데가 구멍의 20 · 400 · 780과 같다
    expect(joins(l)).toEqual(['6× 가로대 → 세로대 | 각재의 끝을 각재의 면에 댐 · 40 × 40 mm · 맞는 구멍 1쌍(지름 10 mm)']);
    expect(l.lone).toBeUndefined();
  });
  it('반턱으로 물린 십자', () => {
    const half = carved([600, 40, 40], [[280, 0, 20, 320, 40, 40]]);
    const l = made(scene([['가', half, T(I)], ['나', half, T(turn(Y, X, minus(Z)), 280, -280, 40)]]));
    expect(rows(l)).toEqual(['2× 각재 가,나 600 × 40 × 40 mm · 앞쪽 면 홈 1개: 길이 40, 폭 40(면의 폭 모두), 깊이 20, 왼쪽 끝에서 홈까지 280 mm']);
    const bite = (n: string): string => `${n}의 물린 자리 1곳(폭 40, 깊이 20 mm): 여유 폭 0, 깊이 0 mm`;
    expect(joins(l)).toEqual([`1× 가 ↔ 나 | 십자 반턱으로 물림 · 40 × 40 mm · ${bite('가')} · ${bite('나')}`]);
  });
});

describe('579차: 두 판의 각재 견주기', () => {
  const versus = async (a: Model, b: Model): Promise<string[]> => {
    const r = await compared(a, b);
    return r.items.map((x) => { const s = versusSay(r, { rows: r.now }, x, MM); return [x.what, mixText(s.size ?? []), ...[...s.diffs, ...s.works, ...s.notes].map(mixText)].join(' | '); });
  };
  const S: V = [700, 40, 40];
  const H = (on: 'z+' | 'z-' | 'y+' | 'y-', x: number, y = 20): Drill => ({ on, at: [x, y], r: 5, depth: 25 });
  const one = (e: Ents, m = I): Model => scene([['다리', e, T(m)]]);
  const R1 = turn(X, minus(Z), Y), R2 = turn(minus(X), minus(Y), Z);
  /** 구멍 하나: 그 면에서 본 자리 */
  const hole = (x: number | string, y: number, face = '앞쪽', from = '아래쪽', n = 1): string => `${face} 면 구멍 ${n}개: 지름 10, 깊이 25, 왼쪽 끝에서 ${x}, ${from} 면에서 ${y} mm`;
  const same = 'same | 700 × 40 × 40 mm', drill = 'drill | 700 × 40 × 40 mm';
  it('옆으로 돌려 놓아도 같은 것이고, 옮기거나 더하거나 없앤 구멍만 적는다', async () => {
    const by = '이름과 자리로 짝을 지음';
    expect(await versus(one(drilled(S, [H('z+', 50)])), one(drilled(S, [H('z+', 50)]), R1))).toEqual([same]);
    expect(await versus(one(drilled(S, [H('z+', 50), H('y+', 100)])), one(drilled(S, [H('z+', 60), H('y+', 100)]), R1))).toEqual([`${drill} | 없어진 것: ${hole(50, 20)} | 더해진 것: ${hole(60, 20)} | 이름으로 짝을 지음`]);
    // 구멍이 둘인 면을 앞으로, 하나인 면을 위로 놓으면 오른쪽 끝이 x=0이라 왼쪽 끝에서는 700−200=500과 700−100=600이다
    expect(await versus(one(drilled(S, [H('z+', 50)])), one(drilled(S, [H('z+', 50), H('y+', 100), H('y+', 200)]), R2))).toEqual([`${drill} | 더해진 것: ${hole('500, 600', 20, '앞쪽', '아래쪽', 2)} | 더 뚫기만 하면 됨 | 이름으로 짝을 지음`]);
    // 남은 구멍(y-)을 앞으로 놓으면 없어진 구멍은 위쪽 면에 있다
    expect(await versus(one(drilled(S, [H('z+', 50), H('y-', 100)])), one(drilled(S, [H('y-', 100)])))).toEqual([`${drill} | 없어진 것: ${hole(50, 20, '위쪽', '앞쪽')} | ${by}`]);
    // 거울에 비춘 것: 이웃한 면의 구멍은 그대로인데 가운데에서 12−20=−8이던 것이 +8이 된다
    expect(await versus(one(drilled(S, [H('z+', 50, 12), H('y+', 100)])), one(drilled(S, [H('z+', 50, 28), H('y+', 100)])))).toEqual([`${drill} | 없어진 것: ${hole(50, 12)} | 더해진 것: ${hole(50, 28)} | ${by}`]);
  });
  it('길이나 단면이 바뀌면 다시 자르고, 판이 된 것과 반턱 · 장부를 적는다', async () => {
    const [cut, by, off, look] = ['cut | 700 × 40 × 40 → ', '이름과 자리로 짝을 지음', '정가운데에서 벗어남', '거리가 달라진 구멍·홈이 있음: 옮기는 것을 잊은 것인지 살필 것'];
    expect(await versus(one(drilled(S, [H('z+', 50)])), one(drilled([720, 40, 40], [H('z+', 50), H('y-', 100)])))).toEqual([`${cut}720 × 40 × 40 mm | 더해진 것: ${hole(100, 20, '아래쪽', '앞쪽')} | 길이가 바뀌어도 자리를 지킨 것: 왼쪽 끝에서 잰 것(1개) | ${by}`]);
    expect(await versus(one(drilled(S, [H('z+', 50)])), one(drilled([700, 45, 45], [H('z+', 50)])))).toEqual([`${cut}700 × 45 × 45 mm | 두께가 다름 | 폭의 가운데에서의 거리 0 → 2.5 mm: 앞쪽 면 구멍 1개: 지름 10, 깊이 25 mm, ${off} | 폭이 바뀌어도 자리를 지킨 것: 아래쪽 면에서 잰 것(1개) | ${look} | ${by}`]);
    expect(await versus(one(drilled(S, [H('z+', 50)])), one(drilled([700, 70, 40], [H('z+', 50)])))).toEqual([`${cut}700 × 70 × 40 mm | 폭의 가운데에서의 거리 0 → 15 mm: 구멍·홈 1개(지름 10, 깊이 25 mm 막힌 구멍), ${off} | 폭이 바뀌어도 자리를 지킨 것: 아래 끝에서 잰 것(1개) | ${look} | ${by}`]);
    expect(await versus(one(carved(S, [])), one(carved(S, [[300, 0, 20, 340, 40, 40]])))).toEqual([`${drill} | 더해진 것: 앞쪽 면 홈 1개: 길이 40, 폭 40(면의 폭 모두), 깊이 20, 왼쪽 끝에서 홈까지 300 mm | 더 뚫기만 하면 됨 | 이름과 자리로 짝을 지음`]);
    const tenon = (l: number): Ents => carved(S, [[0, 0, 0, l, 40, 10], [0, 0, 30, l, 40, 40]]);
    const said = (l: number): string => `왼쪽 끝면 장부: 폭 40, 두께 20, 길이 ${l}, 앞쪽 면에서 장부까지 10, 아래쪽 면에서 장부까지 0 mm`;
    expect(await versus(one(tenon(30)), one(tenon(35)))).toEqual([`cut | 700 × 40 × 40 mm | 없어진 것: ${said(30)} | 더해진 것: ${said(35)} | 이름과 자리로 짝을 지음`]);
  });
  it('뚫린 구멍은 어느 쪽이 앞으로 놓여도 그대로다', async () => {
    // 뚫린 구멍 둘(앞뒤 · 위아래)은 두고 막힌 구멍 하나를 반대쪽 면에 더한다: 막힌 구멍이 난 면이 앞이 되어 앞뒤가 뒤바뀐다
    const R3 = turn(X, minus(Y), minus(Z));
    const holes = (...more: Drill[]): Ents => drilled(S, [{ on: 'z+', at: [100, 12], r: 5 }, { on: 'y+', at: [200, 15], r: 4 }, ...more]);
    for (const m of [I, R1, R2, R3]) {
      expect(await versus(one(holes()), one(holes(), m))).toEqual([same]);
      const [x] = await versus(one(holes()), one(holes(H('z-', 300, 25)), m));
      expect(x).toMatch(/^drill \| 700 × 40 × 40 mm \| 더해진 것: \S+ 면 구멍 1개: 지름 10, 깊이 25, [^|]+ \| 더 뚫기만 하면 됨 \| /);
    }
  });
  it('원으로 적혀 있지 않은 작은 구멍의 자리와 크기도 본다(각재와 판)', async () => {
    const plain = (x: number, y: number, r = 4): Drill => ({ on: 'z+', at: [x, y], r, depth: 10, plain: true });
    for (const size of [S, [600, 300, 18] as V]) {
      const [L, W] = size;
      const pair = (d: Drill): string[] => rows(made(scene([['가', drilled(size, [plain(100, 12)]), T(I)], ['나', drilled(size, [d]), T(I, 0, 0, 500)]]))).map((t) => `${t.split(' ')[0]} ${t.match(/\d번과 거울 모양/)?.[0] ?? ''}`);
      // 반 바퀴 돌리면 포개지는 자리 · 거울 자리 · 지름이 0.8 mm 큰 것
      expect(pair(plain(L - 100, W - 12))).toEqual(['2× ']);
      expect(pair(plain(L - 100, 12))).toEqual(['1× 2번과 거울 모양', '1× 1번과 거울 모양']);
      expect(pair(plain(100, 12, 4.4))).toEqual(['1× ', '1× ']);
      expect((await versus(one(drilled(size, [plain(100, 12)])), one(drilled(size, [plain(160, 12)]))))[0]).toMatch(/^drill /);
    }
  });
  it('면을 자르지 않고 겹친 구멍도 자른 것과 같은 부품이다', async () => {
    const uncut = holed(S, [{ on: 'z+', ring: circle(600, 20, 5), depth: 28, soft: true }, { on: 'y+', ring: circle(640, 20, 5), depth: 28, soft: true }]);
    expect(await versus(one(drilled(S, [{ ...H('z+', 600), depth: 28 }, { ...H('y+', 640), depth: 28 }])), one(uncut, R1))).toEqual([same]);
    // 두 구멍은 끝에서 40 떨어져 있어 만나지 않는다. 자리를 맞춰 만나게 한 것
    const met = holed(S, [{ on: 'z+', ring: circle(600, 20, 5), depth: 28, soft: true }, { on: 'y+', ring: circle(600, 20, 5), depth: 28, soft: true }]);
    expect(await versus(one(met), one(met, R1))).toEqual([same]);
  });
});
