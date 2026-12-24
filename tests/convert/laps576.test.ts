/**
 * 576차: 서로 파여 물린 두 판(src/convert/laps.ts · mates.ts) — 넣은 수로 셈하고 칸으로 다시 잰 답(tests/lapents.ts)과 견준다.
 * (ㄱ) 꼴마다: 손가락 장부 · 십자 · T자 · ㄱ자 반턱 · 턱에 놓은 판 · 따낸 자리에 끼운 판
 * (ㄴ) 어긋남: 여유 · 들어가지 않음 · 한쪽이 겹침 · 덜 들어감 · 빠진 손가락 · 넓은 판의 나머지
 * (ㄷ) 물린 것으로 적지 않는 것은 전과 같은 꼴로 적는다
 * (ㄹ) 밑판 홈 · 뒤판 턱이 물린 자리를 지나는 서랍 모서리: 홈이 없을 때와 같다
 * (ㅁ) 무작위: 임의의 자세 · 거울 · 늘임 · 나뉜 면 · 뒤집힌 면 · 그룹 속 · 인치 (큰 수는 따로 한 번 견주었다)
 */
import { describe, expect, it } from 'vitest';
import type { PlateList } from '../../src/app/protocol';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { counted, crossCase, fingerCase, type LapCase, lapDiff, lapScene, notchCase, rabbetCase, rolledLap } from '../lapents';
import { drilled, scene } from '../mateents';
import { carved } from '../plateents';
import { mfcOf, vffOf, type Model } from '../twowriters';

function made(m: Model, of: (m: Model) => Uint8Array = vffOf): PlateList {
  const s = skpToScene(of(m), { name: 'm.skp', outline: true, extras: true, smooth: true });
  const r = sceneToPlates(s, 'm.skp', { ...openingScope(s), plates: { label: '{0}개 · 두께 {1}', guess: false } });
  if (typeof r.plates !== 'object') throw new Error('목록이 없음');
  return r.plates;
}
/** 꼴 · 네모 · 이마다 「판 폭×깊이 옆 여유/깊이의 여유 뜸 겹침 벽」 */
const say = (l: PlateList): string =>
  (l.joins ?? []).map((j) => [j.kind, `${+j.size[0].toFixed(2)}×${+j.size[1].toFixed(2)}`, ...(j.bite ? [`파고듦 ${j.bite}`] : []), ...(j.teeth ?? []).map((t) => `${l.rows[j[t.of][0]]!.names[0]!} ${t.size.join('×')} ${t.room.map((v) => v ?? '-').join('/')}${t.up ? ` 뜸 ${t.up}` : ''}${t.over ? ` 겹침 ${t.over}` : ''}${t.wall === undefined ? '' : ` 벽 ${t.wall}`}`), ...(j.bare ? [`빈 자리 ${j.bare.join('/')}`] : [])].join(' · ')).join(' + ');
const T: [number, number] = [18, 18];
const FIVE = [0, 40, 80, 120, 160, 200];
const FIT = [0, 0, 0, 0];
const flat = { wide: [60, 80] as [number, number], high: T, dig: [9, 9] as [number, number] };
const tall = { wide: T, high: [100, 100] as [number, number], dig: [50, 50] as [number, number] };
const CASES: [name: string, c: LapCase, said: string][] = [
  ['꼭 맞는 손가락 다섯', fingerCase({ cuts: FIVE, gaps: FIT, thick: T, long: T }), 'finger · 200×18 · 가 40×18 -/- · 나 40×18 0/- · 가 40×18 0/- · 나 40×18 0/- · 가 40×18 -/-'],
  ['손가락마다 여유가 다르다', fingerCase({ cuts: FIVE, gaps: [0.2, 0.4, 0, 0.6], thick: T, long: T }), 'finger · 200×18 · 가 39.9×18 -/- · 나 39.7×18 0.6/- · 가 39.8×18 0.4/- · 나 39.7×18 0.6/- · 가 39.7×18 -/-'],
  ['손가락이 자리보다 넓다. 곁의 끝 손가락은 그 쪽으로 겹쳤다', fingerCase({ cuts: [0, 40, 80, 120], gaps: [-0.4, -0.2], thick: T, long: T }), 'finger · 120×18 · 파고듦 0.4 · 가 40.1×18 -/- 겹침 0.2 · 나 40.3×18 -0.6/- · 가 40.2×18 -/- 겹침 0.4'],
  ['크기로는 들어가지만 0.3 겹쳤다', fingerCase({ cuts: [0, 40, 80, 120], gaps: [-0.3, 0.9], thick: T, long: T }), 'finger · 120×18 · 파고듦 0.3 · 가 40.15×18 -/- 겹침 0.3 · 나 39.7×18 0.6/- 겹침 0.3 · 가 39.55×18 -/-'],
  ['두께가 다르고 나가 3 덜 들어갔다', fingerCase({ cuts: [0, 30, 90, 120], gaps: [0, 0], thick: [18, 12], long: [12, 18], rise: [0, 3] }), 'finger · 120×12 · 가 30×12 -/- · 나 60×15 0/- 뜸 3 · 가 30×12 -/-'],
  ['끝이 2 나온 손가락', fingerCase({ cuts: [0, 40, 80, 120], gaps: [0, 0], thick: T, long: [20, 18] }), 'finger · 120×18 · 가 40×20 -/- · 나 40×18 0/- · 가 40×20 -/-'],
  ['나의 손가락 하나가 빠졌다', fingerCase({ cuts: [...FIVE, 240, 280], gaps: [0, 0, 0, 0, 0, 0], thick: T, long: T, lost: 3 }), 'finger · 280×18 · 가 40×18 -/- · 나 40×18 0/- · 가 40×18 -/- · 가 40×18 -/- · 나 40×18 0/- · 가 40×18 -/- · 빈 자리 1/0'],
  ['상대보다 넓은 판의 나머지는 손가락이 아니다', fingerCase({ cuts: FIVE, gaps: FIT, thick: T, long: T, short: true }), 'finger · 160×18 · 가 40×18 -/- · 나 40×18 0/- · 가 40×18 0/- · 나 40×18 0/-'],
  ['넓은 면끼리 십자', crossCase({ ...flat, room: [0.4, 0.2] }), 'cross · 80×60 · 나 80×9 0.4/0 · 가 60×9 0.2/0'],
  ['세운 판끼리 십자, 바닥 사이 1.5', crossCase({ ...tall, room: [0.4, 0.4], by: [0.2, 0], gap: 1.5 }), 'cross · 98.5×18 · 나 18×48.5 0.4/1.5 · 가 18×48.5 0.4/1.5'],
  ['눕힌 판에 걸터앉은 판', crossCase({ wide: [60, 18], high: [18, 100], dig: [6, 20], room: [0.2, 0.6] }), 'cross · 60×18 · 나 18×6 0.2/0 · 가 60×20 0.6/0'],
  ['45도로 엇갈린 십자: 여유는 벽에 직각으로', crossCase({ ...flat, room: [Math.SQRT2, 0], slant: 1 }), 'cross · 84.85×80 · 나 56.569×9 1/0 · 가 60×9 0/0'],
  ['바닥이 서로 0.4 파고든 십자', crossCase({ ...flat, room: [0.2, 0.2], gap: -0.4 }), 'cross · 80×60 · 파고듦 0.4 · 나 80×9.4 0.2/-0.4 · 가 60×9.4 0.2/-0.4'],
  ['나의 끝이 가의 가운데에', crossCase({ ...flat, room: [0.4, 0], end: [null, 0.6] }), 'tee · 80×60 · 나 80×9 0.4/0 뜸 0.6'],
  ['두 판의 끝에서', crossCase({ ...flat, end: [0, 3] }), 'corner · 80×60 · 나 80×9 -/0 뜸 3 · 가 60×9 -/0'],
  ['세운 판의 끝에서, 손가락 둘과 같다', fingerCase({ cuts: [0, 60, 100], gaps: [0.4], thick: T, long: T, rise: [0, 0.6] }), 'corner · 100×18 · 가 18×59.8 -/0.4 · 나 18×39.8 -/0.4 뜸 0.6'],
  ['턱에 세운 판', rabbetCase({ size: [12, 9], thick: [18, 12], off: [0, 0] }), 'rabbet · 180×12 · 나 12×9 -/0 벽 0'],
  ['턱에 눕힌 판, 벽까지 3 · 바닥까지 0.4', rabbetCase({ size: [20, 9], thick: [18, 9], off: [3, 0.4], lying: true }), 'rabbet · 180×17 · 나 20×9 -/0.4 벽 3'],
  ['턱의 벽을 0.5 파고든 판', rabbetCase({ size: [12, 9], thick: [18, 12], off: [-0.5, 0] }), 'rabbet · 180×11.5 · 파고듦 0.5 · 나 12×9 -/0 겹침 0.5 벽 0'],
  ['따낸 자리에 세운 판, 바닥까지 4', notchCase({ hole: [18.6, 50], board: [18, 80], gap: 4, thick: 18 }), 'groove · 46×18 · 나 18×46 0.6/4'],
];
describe('576차: 서로 파여 물린 두 판', () => {
  it.each(CASES)('%s', (_, c, want) => {
    expect(counted(c)).toBe('');
    const l = made(lapScene(c));
    expect([say(l), lapDiff(l.joins ?? [], l.rows, c.want, 0.002)]).toEqual([want, '']);
  });
  it('두 군데에서 물린 넓은 판은 자리마다 적는다', () => {
    // 나의 띠 둘(폭 60)이 가의 홈 둘에 십자로
    const a = carved([400, 100, 18], [[100, -1, 9, 160.4, 101, 19], [260, -1, 9, 320.4, 101, 19]]);
    const b = carved([400, 400, 18], [[-1, 150, -1, 100, 401, 19], [160, 150, -1, 260, 401, 19], [320, 150, -1, 401, 401, 19], [-1, 200, -1, 401, 300, 9]]);
    expect(say(made(scene([['가', a, [0, 0, 0]], ['나', b, [0, -200, 0]]])))).toBe('cross · 220×100 · 나 60×9 0.4/0 · 가 100×9 0/0 · 나 60×9 0.4/0 · 가 100×9 0/0');
  });
  it('물린 것으로 적지 않는 것은 전과 같은 꼴이다', () => {
    const none = (parts: Parameters<typeof scene>[0]): string => say(made(scene(parts)));
    // 넉넉한 홈의 막힌 끝 · 한 평면의 손가락 · 끝과 끝의 반턱 · 어깨가 두 쪽 다 14 뜬 손가락 · 파이지 않은 판
    const groove = carved([300, 200, 18], [[100, 30, 9, 125, 201, 19]]);
    expect(none([['가', groove, [0, 0, 0]], ['나', drilled([12, 170, 100]), [100, 30, 9]]])).toBe('groove · 170×12');
    const comb = (far: boolean): ReturnType<typeof carved> => carved([200, 90, 18], far ? [[-1, -1, -1, 15, 30, 19], [-1, 60, -1, 15, 91, 19]] : [[185, 30, -1, 201, 60, 19]]);
    expect(none([['가', comb(false), [0, 0, 0]], ['나', comb(true), [185, 0, 0]]])).toMatch(/^ends · [\d.×]+$/);
    expect(none([['가', carved([200, 90, 18], [[170, -1, 9, 201, 91, 19]]), [0, 0, 0]], ['나', carved([200, 90, 18], [[-1, -1, -1, 30, 91, 9]]), [170, 0, 0]]])).toBe('groove · 90×30');
    expect(say(made(lapScene(fingerCase({ cuts: [0, 40, 80, 120], gaps: [0, 0], thick: [40, 40], long: [40, 40], rise: [14, 14] }))))).toMatch(/^ends · [\d.×]+$/);
    expect(none([['가', drilled([300, 200, 18]), [0, 0, 0]], ['나', drilled([18, 200, 100]), [0, 0, 18]]])).toBe('edge · 200×18');
  });
  it('밑판 홈이나 뒤판 턱이 물린 자리를 지나도 홈이 없을 때와 같다', () => {
    // 서랍 모서리: 두 판의 안쪽 넓은 면에서 손가락을 가로질러 판 홈. at: 높이, deep: 깊이(18의 반보다 얕음 · 꼭 반 · 깊음), through: 끝까지 난 홈
    const five = (): LapCase => fingerCase({ cuts: FIVE, gaps: [0.2, 0.4, 0, 0.6], thick: T, long: T, rise: [0, 0.5] });
    const pair = (): LapCase => fingerCase({ cuts: [0, 30, 51], gaps: [0.4], thick: T, long: T, rise: [2, 0.5] });
    const bad: string[] = [];
    const cut = (of: () => LapCase, at: [number, number], deep: number, through: boolean): void => {
      const c = of();
      const [end, foot] = through ? [999, -1] : [300 + deep, 18 - deep];
      c.blocks[0].bites.push([-1, at[0], 18 - deep, end, at[1], 19]);
      c.blocks[1].bites.push([299, at[0], foot, 300 + deep, at[1], 301]);
      const l = made(lapScene(c));
      const diff = lapDiff(l.joins ?? [], l.rows, c.want, 0.002);
      if (diff) bad.push(`${c.tag} ${at.join('~')} 깊이 ${deep} ${through ? '지남' : '멈춤'}: ${say(l)}`);
    };
    for (const deep of [6, 9, 12])
      for (const through of [true, false]) {
        // 손가락의 한쪽 · 한가운데를 걸친 데 · 손가락의 거의 모두 · 두 손가락에 걸친 데 · 끝의 턱
        for (const at of [[44, 50], [56, 66], [42, 74], [76, 85], [194, 201]] as [number, number][]) cut(five, at, deep, through);
        for (const at of [[4, 10], [12, 29], [27, 36], [45, 52]] as [number, number][]) cut(pair, at, deep, through);
      }
    expect(bad).toEqual([]);
    // 칸막이: 세운 판의 넓은 면에 난 홈이 십자 자리를 지난다(꼭 반)
    const c = crossCase({ ...tall, room: [0.4, 0.4] });
    c.blocks[0].bites.push([-1, 9, 20, 999, 19, 24], [-1, 9, 70, 999, 19, 74]);
    const l = made(lapScene(c));
    expect(lapDiff(l.joins ?? [], l.rows, c.want, 0.002)).toBe('');
  });
  it('무작위로 물린 두 판에서 꼴과 크기, 여유가 답과 같다', () => {
    let seed = 57611;
    const roll = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const bad: string[] = [];
    const tally: Record<string, number> = {};
    for (let k = 0; k < 70; k++) {
      const { c, look, slack, tags } = rolledLap(roll);
      const l = made(lapScene(c, look), k % 2 ? mfcOf : vffOf);
      const two = l.rows.reduce((s, r) => s + r.count, 0) === 2;
      const why = !two ? '판이 아님' : c.want ? c.want.kind : '물린 것이 아님';
      tally[why] = (tally[why] ?? 0) + 1;
      const diff = counted(c) || (two && lapDiff(l.joins ?? [], l.rows, c.want, slack));
      if (diff) bad.push(`${k} ${c.tag} ${tags.join()} ${diff}`);
    }
    expect(bad).toEqual([]);
    // 579차: 단면이 네모에 가까워 판이 아니던 하나도 각재로 읽어 견준다
    expect(tally).toEqual({ finger: 21, cross: 10, tee: 5, corner: 9, rabbet: 8, groove: 11, '물린 것이 아님': 6 });
  });
});
