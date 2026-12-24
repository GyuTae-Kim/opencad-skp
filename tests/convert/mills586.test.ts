/**
 * 586차: 가공마다의 합계 — 넓은 면에 곧게 판 것의 크기(src/convert/mills.ts · mouths.ts)와, 규격마다 더한 개수와 길이(src/app/worksum.ts). 답은 지은 이의 표에서 손으로 더한 수다.
 * 전에는 넓은 면의 구멍과 홈을 개수와 깊이로만 적어 지름과 폭이 어디에도 없었고, 모두 합쳐 얼마나 가공하는지도 없었다. 무작위 가구의 견줌은 따로 한 번 했다(README)
 */
import { afterEach, describe, expect, it } from 'vitest';
import { resetEdges, saveEdge, saveThick } from '../../src/app/edgestore';
import { EdgeView } from '../../src/app/edgeview';
import { mixText } from '../../src/app/i18n';
import type { PlateList, PlateMill } from '../../src/app/protocol';
import { DEFAULT_UNITS } from '../../src/app/units';
import { sumsCsv, workSums } from '../../src/app/worksum';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { box2, circle, holed, type Sink } from '../barents';
import { carving, drill, sunk, tee } from '../carveents';
import { boxed, half, hewn } from '../cutents';
import { type Bite, carved, MIRROR, spin, T } from '../plateents';
import { type Ents, type Model, type V, vffOf } from '../twowriters';
import { compared, scene } from '../versusents';

const S: V = [600, 300, 18];
/** 띠로도 네모로도 말할 수 없는 자리: 80 × 60과 100 × 70이 겹친 것 */
const ODD: Bite[] = [[100, 100, 10, 180, 160, 19], [140, 130, 10, 240, 200, 19]];
/** 앞을 보게, 비스듬히 돌려 뒤집어서, 거울로 */
const POSES = [T(spin(0)), T([-0.6, 0.8, 0, 0.8, 0.6, 0, 0, 0, -1], 900, 20, 40), T(MIRROR, 25000, 17000)];
function read(m: Model) {
  const s = skpToScene(vffOf(m), { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true });
  const r = sceneToPlates(s, 'a.skp', { ...openingScope(s), plates: { label: '{0}', bar: '{0}', guess: false } });
  return { list: r.plates as PlateList, shapes: r.shapes! };
}
const f = (v: number): string => String(+v.toFixed(1));
/** 합계를 「제목: 규격 ×개수 길이」로. 맨 앞은 따로 볼 것 */
function summed(m: Model, picks: Parameters<typeof workSums>[2] = null): string[] {
  const { list, shapes } = read(m);
  const e = new EdgeView({ units: DEFAULT_UNITS } as never);
  e.set(list, shapes);
  const { groups, missing } = workSums(list, e, picks);
  return [...missing.map((x) => `! ${x.why} ${x.count}`), ...groups.flatMap((g) => g.lines.map((x) => `${g.title}: ${mixText(x.say(f, 'mm'))} ×${x.count}${x.len === undefined ? '' : ` ${f(x.len)}`}`))];
}
const ROUND = '윤곽을 도는 길이: ';
const inner = (l: string[]): string[] => l.filter((x) => !x.startsWith(`${ROUND}바깥`));
afterEach(resetEdges);

describe('586차: 넓은 면에 곧게 판 것의 크기', () => {
  const c = Math.cos(0.5), s = Math.sin(0.5);
  /** 비스듬히 놓은 고리 */
  const lean = (l: readonly [number, number][]): [number, number][] => l.map(([x, y]) => [300 + x * c - y * s, 150 + x * s + y * c]);
  const sink = (ring: [number, number][], depth?: number): Ents => holed(S, [{ on: 'z+', ring, ...(depth ? { depth } : {}) }] as Sink[]);
  const bite = (...l: Bite[]): Ents => carved(S, l);
  it.each<[string, Ents, string[]]>([
    ['관통 구멍(곡선 번호 없이 다각형으로)', sink(circle(100, 100, 4)), ['뚫림 ⌀8']],
    ['막힌 구멍', sink(circle(100, 100, 17.5), 13), ['13 ⌀35']],
    ['비스듬히 놓인 홈', sink(lean(box2(-60, -4, 60, 4)), 8), ['8 120×8']],
    ['비스듬히 놓인, 모퉁이가 둥근 자리', sink(lean(box2(-30, -20, 30, 20, 8, 8)), 5), ['5 60×40 r8']],
    ['세모', sink([[300, 100], [360, 100], [330, 150]], 5), ['5 60×50 ?']],
    ['긴 쪽을 따라간 턱', bite([-1, -1, 10, 601, 9, 19]), ['8 600×9 트임']],
    ['끝에서 들어와 멈춘 홈', bite([100, -1, 12, 118, 200, 19]), ['6 200×18']],
    ['깊이가 다른 두 홈이 만남', bite([-1, 280, 10, 601, 289, 19], [100, -1, 12, 118, 285, 19]), ['6 280×18', '8 600×9 트임']],
    ['같은 깊이로 이어진 두 홈', bite([-1, 280, 10, 601, 289, 19], [100, -1, 10, 118, 285, 19]), ['8 600×289 ? = 284.5×18 + 600×9']],
    ['같은 깊이의 십자', bite([100, 100, 12, 400, 118, 19], [200, 50, 12, 218, 250, 19]), ['6 300×200 ? = 200×18 + 300×18']],
    ['띠가 아닌 두 네모가 겹침', bite(...ODD), ['8 140×100 ?']],
    ['폭이 바뀌는 홈', bite([100, 100, 10, 400, 110, 19], [200, 105, 10, 300, 125, 19]), ['8 300×25 ?']],
    ['가운데가 섬으로 남은 자리', bite([100, 100, 10, 300, 110, 19], [100, 190, 10, 300, 200, 19], [100, 105, 10, 110, 195, 19], [290, 105, 10, 300, 195, 19]), ['8 200×100 ? = 190×10 + 190×10 + 90×10 + 90×10']],
    ['단이 진 자리', bite([100, 100, 14, 180, 160, 19], [115, 115, 8, 165, 145, 19]), ['10 50×30', '4 80×60']],
    // 오른쪽 끝이 비스듬하면(600 → 500) 가운데 줄에서 잰다: y = 150에서 550
    ['비스듬한 끝까지 간 홈', hewn([...boxed([0, 0, 0, ...S]), half([300, 100, 0], 600 * 300)], [boxed([-1, 140, 10, 700, 160, 19])]), ['8 550×20 트임']],
    // 주먹장 홈과 T홈의 바닥은 그 홈의 것이라 따로 세지 않는다(전에는 두 판 견주기에서 네모난 홈으로 한 번 더 셌다)
    ['T홈', carving(S, [], [{ on: 'top', along: 'u', s: [0, 600], prof: tee(150, 10, 22, 5, 10) }]), []],
  ])('%s', (_, e, want) => {
    const say = ({ kind, d, len, wide, depth, corner, odd, open, runs }: PlateMill): string => [kind === 'hole' ? '뚫림' : f(depth), d === undefined ? `${f(len!)}×${f(wide!)}` : `⌀${f(d)}`, ...(corner ? [`r${f(corner.r)}`] : []), ...(odd ? ['?'] : []), ...(runs ? [`= ${runs.map((r) => `${f(r.len)}×${f(r.wide)}`).sort().join(' + ')}`] : []), ...(open ? ['트임'] : [])].join(' ');
    expect(POSES.map((m) => (read(scene([['P', e, m]])).list.rows[0]!.mills ?? []).map(say).sort())).toEqual(POSES.map(() => want));
  });
  it('두 판 견주기: T홈의 폭만 달라지면 하나만 적는다', async () => {
    const at = (w: number): Model => scene([['P', carving(S, [], [{ on: 'top', along: 'u', s: [0, 600], prof: tee(150, w, 22, 5, 10) }]), POSES[1]!]]);
    const [x] = (await compared(at(10), at(12))).items;
    expect([x!.works?.length ?? 0, x!.resized?.length ?? 0]).toEqual([0, 1]);
  });
});

describe('586차: 가공마다의 합계', () => {
  it('부품의 개수를 곱하고, 거울로 놓은 것과 앞뒤로 뒤집힌 것까지 규격마다 더한다', () => {
    // 옆판 셋(하나는 거울): 저마다 관통 8 하나, 앞의 5 × 12 둘, 뒤의 35 × 13 하나, 옆면의 8 × 30 하나. 선반 둘: 폭 18 × 6 홈 200 하나, 창 100 × 50 하나
    const side = holed(S, [{ on: 'z+', ring: circle(400, 150, 4) }, { on: 'z+', ring: circle(50, 50, 2.5), depth: 12 }, { on: 'z+', ring: circle(82, 50, 2.5), depth: 12 }, { on: 'z-', ring: circle(200, 150, 17.5), depth: 13 }, { on: 'x-', ring: circle(100, 9, 4), depth: 30 }]);
    const shelf = carved([500, 300, 18], [[100, -1, 12, 118, 200, 19], [300, 100, -1, 400, 150, 19]]);
    const got = summed(scene([['옆판', side, ...POSES], ['선반', shelf, T(spin(33), 0, 2000), T(spin(0), 0, 4000)]]));
    // 24각으로 그린 지름 8의 둘레는 24 × 8 × sin 7.5° = 25.06
    expect(got).toEqual([
      '넓은 면의 관통 구멍: 지름 8, 깊이 18(관통) mm ×3',
      '넓은 면의 막힌 구멍: 지름 5, 깊이 12 mm ×6',
      '넓은 면의 막힌 구멍: 지름 35, 깊이 13 mm ×3',
      '옆면 구멍: 지름 8, 깊이 30 mm ×3',
      '넓은 면의 홈: 폭 18, 깊이 6 mm ×2 400',
      `${ROUND}바깥 윤곽, 두께 18 mm ×5 8600`,
      `${ROUND}둥글지 않은 관통 구멍의 둘레, 두께 18 mm ×2 600`,
      `${ROUND}둥근 관통 구멍의 둘레, 두께 18 mm ×3 75.2`,
    ]);
  });
  it('0.1 mm보다 적게 다른 지름은 가장 많은 값에 모으고, 0.1 mm부터는 가른다(조금씩 다른 것이 줄줄이 묶이지 않는다)', () => {
    const one = (d: number, ...at: number[]): [string, Ents, ...number[][]] => [`d${d}`, holed([300 + 40 * d, 200, 18], [{ on: 'z+', ring: circle(100, 100, d / 2), depth: 10 }]), ...at.map((y) => T(spin(0), 0, y))];
    const got = summed(scene([one(5, 0, 300, 600), one(5.06, 900), one(4.95, 1200), one(5.12, 1500), one(5.18, 1800)]));
    expect(inner(got)).toEqual(['넓은 면의 막힌 구멍: 지름 5, 깊이 10 mm ×5', '넓은 면의 막힌 구멍: 지름 5.1, 깊이 10 mm ×2']);
  });
  it('원뿔 끝과 접시 자리, 각재의 가공, 길이가 폭의 3배가 안 되는 자리', () => {
    const plate = carving(S, [{ on: 'top', at: [100, 100], prof: sunk(5, 2.5, 90, 18), through: true }, { on: 'top', at: [200, 100], prof: drill(4, 10, 118) }, { on: 'bot', at: [300, 100], prof: drill(4, 10, 118) }]);
    // 앞뒤를 가로지른 반턱 둘, 양쪽 어깨의 장부 하나, 긴 구멍 하나와 네모난 장부 구멍 하나
    const bar = carved([800, 50, 40], [[200, -1, 20, 250, 51, 41], [400, -1, 20, 450, 51, 41], [-1, -1, -1, 30, 10, 41], [-1, 40, -1, 30, 51, 41], [-1, 9, -1, 30, 41, 10], [-1, 9, 30, 30, 41, 41], [500, 20, 15, 580, 30, 41], [650, 20, 15, 680, 35, 41]]);
    expect(inner(summed(scene([['판', plate, POSES[1]!], ['각재', bar, T(spin(20), 0, 3000), T(spin(0), 0, 5000)]])))).toEqual([
      '넓은 면의 관통 구멍: 지름 5, 깊이 18(관통) mm ×1',
      '넓은 면의 막힌 구멍: 지름 8, 깊이 10(곧은 데까지, 뾰족한 끝까지는 12.4, 끝의 각 118°) mm ×2',
      '접시 자리: 입구 지름 10, 구멍 지름 5, 각 90°, 깊이 2.5 mm ×1',
      '각재의 홈: 폭 10, 깊이 25 mm ×2 160',
      '각재의 네모 자리: 길이 30, 폭 15, 깊이 25 mm ×2',
      '각재의 네모 자리: 길이 50, 폭 50(면의 폭 모두), 깊이 20 mm ×4',
      '각재의 장부: 폭 30, 두께 20, 길이 30 mm ×2',
      expect.stringMatching(/^윤곽을 도는 길이: 둥근 관통 구멍의 둘레, 두께 18 mm ×1 15\.[67]$/),
    ]);
  });
  it('더하지 못한 것을 까닭마다 말한다: 이어진 자리, 비스듬한 옆면, 읽지 못한 구멍, 판이 아닌 것. 고른 부품만이면 그 개수로', () => {
    const joined = carved(S, ODD);
    const miter = hewn([...boxed([0, 0, 0, 500, 300, 18]).filter(([n]) => n[0] <= 0), half([1, 0, 1], 500)], [boxed([-50, 140, -1, 600, 160, 8])]);
    const block = carved([400, 390, 380], []);
    const m = scene([['이음', joined, POSES[0]!, POSES[1]!], ['연귀', miter, T(spin(10), 0, 3000)], ['덩이', block, T(spin(0), 0, 6000)]]);
    const BLOCK = '! 판이나 각재가 아니어서 부품 목록에 없는 것 1';
    expect(summed(m)).toEqual([
      '! 네모나지 않은 자리: 개수만 세고 길이는 더하지 않음 2',
      '! 옆면이 비스듬한 판: 윤곽에는 가장 바깥의 길이로 들었고, 비스듬히 깎는 길이는 더하지 않음 1',
      BLOCK,
      '넓은 면의 홈: 폭 20, 깊이 8 mm ×1 500',
      '네모나지 않은 자리(두른 네모의 크기): 길이 140, 폭 100, 깊이 8 mm ×2',
      `${ROUND}바깥 윤곽, 두께 18 mm ×3 5200`,
    ]);
    const at = read(m).list.rows.findIndex((r) => r.names[0] === '이음');
    expect(summed(m, new Map([[at, [1]]]))).toEqual(['! 네모나지 않은 자리: 개수만 세고 길이는 더하지 않음 1', BLOCK, '네모나지 않은 자리(두른 네모의 크기): 길이 140, 폭 100, 깊이 8 mm ×1', `${ROUND}바깥 윤곽, 두께 18 mm ×1 1800`]);
  });
  it('뒤판 홈과 선반 홈이 같은 깊이로 만난 옆판: 홈마다 하나로 세고, 만난 끝은 두 가운데 줄이 만나는 데까지 잰다. 테이프를 붙인 변에서는 그만큼 짧다', () => {
    const e = carved(S, [[-1, 280, 10, 601, 289, 19], [100, -1, 10, 118, 285, 19], [300, -1, 10, 318, 285, 19]]);
    const low = (l: number[]): boolean => l.every((v) => Math.abs(e.pts![v]![1]) < 1e-6);
    const m = scene([['옆판', { ...e, faces: e.faces!.map((x) => (low(x.loops[0]!) ? { ...x, mat: 0 } : x)) }, POSES[1]!, POSES[2]!]], { materials: [{ name: 'Tape', rgb: [1, 1, 1] }] });
    expect(summed(m).slice(0, 2)).toEqual(['넓은 면의 홈: 폭 9, 깊이 8 mm ×2 1200', '넓은 면의 홈: 폭 18, 깊이 8 mm ×4 1138']);
    saveEdge(null, 'Tape', true);
    saveThick(null, 'Tape', 2);
    expect(summed(m).slice(0, 2)).toEqual(['넓은 면의 홈: 폭 9, 깊이 8 mm ×2 1200', '넓은 면의 홈: 폭 18, 깊이 8 mm ×4 1130']);
  });
  it('테이프의 두께를 넣으면 재단한 판의 값으로: 트인 홈은 짧아지고 옆면 구멍은 얕아진다. 엣지는 마감 길이다', () => {
    // 왼쪽 변(300)과 아래쪽 변(600)에 2 mm. 왼쪽 변에 구멍, 아래 변을 따라 턱, 왼쪽 변에서 들어온 홈
    const e = carved(S, [[-1, -1, 10, 601, 9, 19], [-1, 200, 10, 150, 218, 19]]);
    const at = (v: number, k: 0 | 1): number => e.pts![v]![k] * 25.4;
    const mat = (l: number[]): number | undefined => ([0, 1] as const).some((k) => l.every((v) => Math.abs(at(v, k)) < 1e-6)) ? 0 : undefined;
    const m = scene([['P', { ...e, faces: e.faces!.map((x) => { const v = mat(x.loops[0]!); return v === undefined ? x : { ...x, mat: v }; }) }, POSES[1]!]], { materials: [{ name: 'Tape', rgb: [1, 1, 1] }] });
    const BEFORE = ['넓은 면의 홈: 폭 9, 깊이 8 mm ×1 600', '넓은 면의 홈: 폭 18, 깊이 8 mm ×1 150', `${ROUND}바깥 윤곽, 두께 18 mm ×1 1800`];
    expect(summed(m)).toEqual(BEFORE);
    saveEdge(null, 'Tape', true);
    expect(summed(m)).toEqual([...BEFORE, '엣지: Tape ×1 900']);
    saveThick(null, 'Tape', 2);
    expect(summed(m)).toEqual(['넓은 면의 홈: 폭 7, 깊이 8 mm ×1 598', '넓은 면의 홈: 폭 18, 깊이 8 mm ×1 148', `${ROUND}바깥 윤곽, 두께 18 mm ×1 1792`, '엣지: Tape ×1 900']);
  });
  it('CSV: 따로 볼 것이 맨 앞이고, 지름 · 폭 · 깊이는 수로도, 부품 번호는 이어서', () => {
    const { list, shapes } = read(scene([['이음', carved(S, ODD), POSES[0]!], ...[400, 500].map((l): [string, Ents, number[]] => [`판${l}`, holed([l, 300, 18], [{ on: 'z+', ring: circle(100, 100, 2.5), depth: 12 }]), T(spin(0), 0, 10 * l)])]));
    const e = new EdgeView({ units: DEFAULT_UNITS } as never);
    e.set(list, shapes);
    const lines = sumsCsv(workSums(list, e, null), DEFAULT_UNITS, 'ko').replace('\ufeff', '').trimEnd().split('\r\n');
    expect(lines).toEqual([
      '"가공","규격","지름","폭","깊이","개수","길이의 합","단위","부품 번호"',
      '"합계에 들지 않았거나 따로 볼 것","네모나지 않은 자리: 개수만 세고 길이는 더하지 않음",,,,1,,,"1"',
      '"넓은 면의 막힌 구멍","지름 5, 깊이 12 mm",5,,12,2,,"mm","2~3"',
      '"네모나지 않은 자리(두른 네모의 크기)","길이 140, 폭 100, 깊이 8 mm",,100,8,1,,"mm","1"',
      '"윤곽을 도는 길이","바깥 윤곽, 두께 18 mm",,,,3,4800,"mm","1~3"',
    ]);
  });
});
