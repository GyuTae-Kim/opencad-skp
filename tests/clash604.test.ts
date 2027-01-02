/**
 * 604차: 만들기 전 점검의 셈 — 파고든 부품 · 떠 있는 부품 · 문과 서랍이 걸리는 것(src/convert/clash.ts)과 구멍이 남기는 두께(src/app/checks.ts). 답은 네모 덩이의 표에서 손으로 낸 것이다. 화면은 tests/app/checks604.test.ts
 */
import { describe, expect, it } from 'vitest';
import { gapOf, holesOf, oddThick, unmatched } from '../src/app/checks';
import type { PlateList, PlateLoop, PlateRow } from '../src/app/protocol';
import { mmPerSceneUnit } from '../src/app/units';
import { cupsIn, frontsOf, type Hinge, meetAll, motionOf, nearest, overlap, pullOf, sightFor, snagsOf, type Solid, swingOf } from '../src/convert/clash';
import { actsOf, foldedAt, foldingOf, foldOf, pullBehind, stackOf, trackOf, type Way } from '../src/convert/slides';
import { seenIn } from '../src/convert/unmake';
import { openingScope, sceneToPlates } from '../src/convert/platesjob';
import { skpToScene } from '../src/index';
import { type B, type Block, cut, mesh, part, run } from './boxes';
import { drilled } from './mateents';
import { boxTris } from './sizeents';
import { type V, vffOf } from './twowriters';

const [W, D, H, S] = [600, 400, 700, 18];
/** 온 장을 세운 축으로 돌려 놓는다 */
const turned = (t: Float64Array, m: readonly number[]): Float64Array => t.map((_, k) => { const p = k - (k % 3); const r = k % 3; return m[3 * r]! * t[p]! + m[3 * r + 1]! * t[p + 1]! + m[3 * r + 2]! * t[p + 2]!; });
const body = (...holes: B[]): Block[] => [part('왼옆판', [0, 0, 0, S, D, H], ...holes), part('오른옆판', [W - S, 0, 0, W, D, H], ...holes), part('밑판', [S, 0, 0, W - S, D, S]), part('윗판', [S, 0, H - S, W - S, D, H])];
/** 앞에서 y만큼 들어간 서랍. gap: 옆판과의 틈 */
const drawer = (y: number, gap = 13, path: number[] = []): Block[] => {
  const [a, b] = [S + gap, W - S - gap];
  return ([['서랍옆', [a, y, 60, a + 12, 380, 200]], ['서랍옆', [b - 12, y, 60, b, 380, 200]], ['서랍앞', [a + 12, y, 60, b - 12, y + 12, 200]], ['서랍뒤', [a + 12, 368, 60, b - 12, 380, 200]], ['서랍밑', [a + 12, y + 12, 68, b - 12, 368, 74]]] as [string, B][]).map(([name, box]) => ({ ...part(name, box), path }));
};
const DEG = 33;
/** 표의 것들을 33° 돌려 놓고 본다. iron: 철물(조각마다의 네모) */
function look(parts: readonly Block[], iron: readonly { name: string; bits: B[] }[] = [], most = 90) {
  const [c, s] = [Math.cos((DEG * Math.PI) / 180), Math.sin((DEG * Math.PI) / 180)];
  const R = [c, -s, 0, s, c, 0, 0, 0, 1];
  const tri = (boxes: B[]): Float64Array => turned(mesh({ boxes }), R);
  const solids: Solid[] = [...parts.map((p): Solid => ({ tris: tri(p.boxes), board: p.name !== '벽', hard: false })), ...iron.map((x): Solid => ({ tris: tri(x.bits), board: false, hard: true, bits: x.bits.map((b) => tri([b])) }))];
  const name = (i: number): string => parts[i]?.name ?? iron[i - parts.length]!.name;
  const t = (DEG * Math.PI) / 180;
  const at = { right: [Math.cos(t), Math.sin(t), 0] as [number, number, number], front: [Math.sin(t), -Math.cos(t), 0] as [number, number, number] };
  const sight = sightFor(solids, at);
  const own = parts.flatMap((p, i) => (/벽|섬/.test(p.name) ? [] : [i]));
  const fronts = run(frontsOf(sight, { own, hard: iron.map((_, i) => parts.length + i), paths: new Map(own.map((i) => [i, parts[i]!.path ?? []])), ...at }));
  const { leaves, drawers } = fronts;
  const none = solids.map(() => false);
  /** 607차: 문짝을 이름으로 고른 법대로 밀고 접은 것 */
  const move = (ways: Record<string, Way> = {}): string[] => {
    const acts = actsOf(fronts, (x) => ways[name(x.own[0]!)] ?? '');
    const said = (l: readonly { own: number[] }[]): string => l.map((x) => name(x.own[0]!)).join('+');
    const f = (v: number | null): string => (v === null ? '-' : String(Math.round(10 * v) / 10));
    const slides = acts.slides.flatMap((l) => {
      const t = run(trackOf(sight, fronts, own, l, none));
      const behind = drawers.map((d) => { const got = run(pullBehind(sight, d, leaves, t, none)); return got ? `서랍 ${f(got.hit.at)}` : '서랍 나옴'; });
      return [[`미닫이 ${said(l)}`, `겹침 ${t.laps.map((x) => f(x.by)).join(' ')}`, `폭 ${f(t.pass)}`, `틈 ${t.play.map(f).join(' ')}`, ...t.runs.flatMap((r) => (r.early ? [`${name(r.leaf.own[0]!)} ${r.dir < 0 ? '왼' : '오른'}쪽 ${f(r.at)} ${name(r.hit!.to)}`] : [])), ...behind].join(' · ')];
    });
    const folds = acts.folds.flatMap((x) => x.runs.map((r) => {
      const g = foldingOf(sight, r, fronts.joints);
      const { hit, bound, deg } = run(foldOf(sight, g, most, none));
      const s = stackOf(sight, g, deg);
      return [`접는 문 ${said(r.leaves)} ${r.side}${x.guess ? '?' : ''}`, `${f(deg)}°`, ...(bound === null ? [] : ['덜 접힘']), ...(hit ? [name(hit.to)] : []), `끝 ${f(s.edge)}`, `깊이 ${f(s.out)}`, ...drawers.map((d) => { const got = run(pullOf(sight, d, leaves, foldedAt(g, deg), none, [], true)); return got ? `서랍 ${f(got.at)}` : '서랍 나옴'; })].join(' · ');
    }));
    return [...slides, ...folds, ...acts.swings.map((x) => `여닫이 ${name(x.leaf.own[0]!)} ${x.sides.join('/')}`), ...acts.still.map((x) => `고정 ${name(x.leaf.own[0]!)}${x.lost ? ' 짝 없음' : ''}`)];
  };
  const swing = (k: number, side: Hinge): string => { const hit = run(swingOf(sight, leaves[k]!, motionOf(sight, leaves[k]!, side), most, none)); return hit ? `${name(hit.to)} ${hit.at.toFixed(1)}` : '열림'; };
  const pull = (k: number, sides: readonly Hinge[] = []): string => { const hit = run(pullOf(sight, drawers[k]!, leaves, sides.map((side, i) => ({ leaf: leaves[i]!, m: motionOf(sight, leaves[i]!, side), deg: most })))); return hit ? `${name(hit.to)} ${hit.at.toFixed(1)}` : '나옴'; };
  const snags = (k: number): string[] => run(snagsOf(sight, leaves[k]!, drawers, own, 2)).map((x) => `${name(x.part)} ${(x.over ?? x.left)!.toFixed(1)}${x.cup ? ' 컵' : x.left === undefined ? '' : ' 남음'}`);
  return { solids, leaves, drawers, swing, pull, snags, move, names: (l: readonly { own: number[] }[]) => l.map((x) => x.own.map(name).join('+')) };
}
const door = (b: B): Block => part('문', b);
const inset: B = [S + 2, 0, S + 2, W - S - 2, 18, H - S - 2];
const overlay: B = [1.5, -20, 1.5, W - 1.5, -2, H - 1.5];

it('632차: 좁거나 얕은 서랍도 서랍이다. 겉모습이 같은 칸막이 · 가전의 틀 · 받침 틀 · 막힌 상자는 아니다', () => {
  // 폭 280 · 깊이 190의 장과, 널 18 · 218 × 151 × 100의 통: 위에서 보면 절반 넘게가 널이다
  const cab = [part('왼옆판', [0, 0, 0, 18, 190, 640]), part('오른옆판', [262, 0, 0, 280, 190, 640]), part('밑판', [18, 0, 0, 262, 190, 18]), part('윗판', [18, 0, 622, 262, 190, 640]), part('뒤판', [18, 181, 18, 262, 190, 622])];
  const box = (front: number, path: number[] = [], t = 18): Block[] => ([['옆', [31, 0, 40, 31 + t, 151, 140]], ['옆', [249 - t, 0, 40, 249, 151, 140]], ...(front ? [['앞', [31 + t, 0, 40, 249 - t, t, 40 + front]]] : []), ['뒤', [31 + t, 151 - t, 40, 249 - t, 151, 140]], ['밑', [31 + t, t, 50, 249 - t, 151 - t, 56]]] as [string, B][]).map(([name, b]) => ({ ...part(name, b), path }));
  const seen = (l: Block[]): string[] => { const { names, drawers } = look([...cab, ...l]); return names(drawers); };
  expect([
    seen(box(100)), seen([...box(100, [7]), part('앞판', [4, -18, 35, 276, 0, 170])]), seen([...box(100), part('속칸', [136, 18, 56, 144, 133, 130])]),
    // 칸막이가 선반을 받친 칸 · 앞의 가로대만 낮은 틀 · 앞이 트인 상자 · 바닥 없는 틀 · 위를 막은 상자
    seen([...box(100, [7]), part('선반', [18, 0, 140, 262, 181, 158])]), seen(box(24, [7], 32)), seen(box(0, [7], 32)), seen(box(100, [7]).slice(0, 4)), seen([...box(100, [7]), { ...part('뚜껑', [31, 0, 140, 249, 151, 149]), path: [7] }]),
  ]).toEqual([['옆+옆+앞+뒤+밑'], ['옆+옆+앞+뒤+밑+앞판'], ['옆+옆+앞+뒤+밑+속칸'], [], [], [], [], []]);
});
it('632차: 앞이 앞판뿐이고 그 앞판이 통보다 사방으로 30 mm 안으로만 넓은 서랍도, 닫았든 빼 두었든 앞판까지 한 서랍이다', () => {
  const pulled = (y: number, past: number): string[] => { const { names, drawers, leaves } = look([...body(), ...drawer(y).filter((p) => p.name !== '서랍앞'), part('앞판', [31 - past, y - 18, 60 - past, W - 31 + past, y, 200 + past])]); return [...names(drawers), ...names(leaves)]; };
  const whole = ['서랍옆+서랍옆+서랍뒤+서랍밑+앞판'];
  expect([pulled(0, 20), pulled(-250, 20), pulled(0, 40), pulled(-250, 40)]).toEqual([whole, whole, whole, whole]);
  // 639차: 앞판이 120 mm보다 낮아도 그렇다(통 76, 앞판 116)
  const low = (y: number): string[] => { const cheek = (x: number): Block => part('서랍옆', [x, y, 60, x + 12, y + 380, 130]); const { names, drawers, leaves } = look([...body(), cheek(31), cheek(W - 43), part('서랍뒤', [43, y + 368, 60, W - 43, y + 380, 130]), part('서랍밑', [31, y, 54, W - 31, y + 380, 60]), part('앞판', [11, y - 18, 34, W - 11, y, 150])]); return [...names(drawers), ...names(leaves)]; };
  expect([low(0), low(-188)]).toEqual([['서랍옆+서랍옆+서랍뒤+서랍밑+앞판'], ['서랍옆+서랍옆+서랍뒤+서랍밑+앞판']]);
});

it('639차: 통의 밑에 단 긴 레일이 통의 앞널 밑변에 닿아도 앞널은 경첩으로 단 문이 아니다. 앞널과 앞판까지 한 서랍이다', () => {
  const parts = [...body(), ...drawer(0, 5), part('앞판', [2, -18, 40, W - 2, 0, 230])];
  const rail = (x0: number, x1: number): { name: string; bits: B[] } => ({ name: '레일', bits: [[x0, 2, 47, x1, 370, 60]] });
  const { names, drawers, leaves } = look(parts, [rail(S, S + 45), rail(W - S - 45, W - S)]);
  expect([names(drawers), names(leaves), drawers[0]!.rails.length]).toEqual([['서랍옆+서랍옆+서랍앞+서랍뒤+서랍밑+앞판'], [], 2]);
});

describe('604차: 파고든 부품과 떠 있는 부품', () => {
  it('파고든 두께는 가장 얇은 쪽으로 재고, 홈이나 장부로 맞물린 것은 파고든 것이 아니다', () => {
    const slot: B = [S - 8, 374, S, W - S + 8, 380, H - S];
    const parts = [...body(slot), part('뒤판', slot), part('선반', [S - 3, 10, 300, W - S + 3, 370, 318]), part('같은 밑판', [S, 0, 0, W - S, D, S])];
    const { solids } = look(parts);
    const { bites } = run(meetAll(solids, 3));
    expect(bites.map((x) => `${parts[x.a]!.name} ${parts[x.b]!.name} ${x.deep.toFixed(2)}`).sort()).toEqual(['밑판 같은 밑판 18.00', '오른옆판 선반 3.00', '왼옆판 선반 3.00']);
    // 자리는 겹친 데의 가운데다: 왼옆판의 안쪽 면에서 1.5 mm 들어간 데
    const one = bites.find((x) => parts[x.a]!.name === '왼옆판')!;
    const t = (DEG * Math.PI) / 180;
    expect(one.at[0]! * Math.cos(t) + one.at[1]! * Math.sin(t)).toBeCloseTo(S - 1.5, 3);
  });
  it('좁게 겹친 둥근 것도 놓치지 않는다', () => {
    const ring = Array.from({ length: 24 }, (_, k): [number, number] => [50 * Math.cos((k * Math.PI) / 12), 50 * Math.sin((k * Math.PI) / 12)]);
    const disc = Float64Array.from(ring.flatMap(([x, y], k) => { const [u, v] = ring[(k + 1) % 24]!; return [x, y, 0, u, v, 0, u, v, 20, x, y, 0, u, v, 20, x, y, 20, 0, 0, 20, x, y, 20, u, v, 20, 0, 0, 0, u, v, 0, x, y, 0]; }));
    const box = (x: number): Float64Array => mesh({ boxes: [[x, -40, 0, x + 60, 40, 20]] });
    expect([overlap(disc, box(49))?.deep.toFixed(1), overlap(disc, box(50.1))]).toEqual(['1.0', null]);
  });
  it('622차: 비스듬히 선 판이 다른 판의 귀를 스친 자리도 놓치지 않는다. 앞에서 비켜 서면 파고든 것이 아니다', () => {
    const shelf = boxTris([0, 0, 0, 700, 500, 18]);
    // 두께 18인 판을 deg만큼 돌려, 귀(0, 0)의 이등분선에 직각인 면이 귀에서 into만큼 들어가게 세운다
    const upright = (deg: number, into: number, along: number): Float64Array => {
      const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
      const t = boxTris([-along, -18, -300, 900 - along, 0, 400]);
      for (let k = 0; k < t.length; k += 3) { const [x, y] = [t[k]!, t[k + 1]! + into]; t[k] = c * x + s * y; t[k + 1] = c * y - s * x; }
      return t;
    };
    const missed: string[] = [];
    for (let deg = 20; deg <= 70; deg += 5) for (const along of [120, 333, 610, 790]) {
      if (!((overlap(shelf, upright(deg, 14, along))?.deep ?? 0) > 5)) missed.push(`${deg}° ${along}`);
      if (overlap(shelf, upright(deg, -0.5, along))) missed.push(`${deg}° ${along} 떨어짐`);
    }
    expect(missed).toEqual([]);
  });
  it('어디에도 닿지 않은 것만 떠 있고, 가장 가까운 것까지의 거리를 잰다', () => {
    const parts = [...body(), part('뜬 선반', [S + 6, 10, 300, W - S - 9, 390, 318]), part('핀 위의 선반', [S + 1, 10, 500, W - S - 1, 390, 518])];
    const { solids } = look(parts);
    const { groups } = run(meetAll(solids, 3));
    expect([groups.map((g) => g.length).sort(), nearest(solids, [4])]).toEqual([[1, 5], { to: 0, gap: expect.closeTo(6, 3) }]);
  });
  it('638차: 가늘고 긴 각재가 비스듬히 지나가도 파고든 것이다', () => {
    // 823 × 361 × 347의 덩이를 18 × 18의 각재가 32°로 지나간다(함께 든 높이 18). 한 축의 칸은 그 사이마다 비껴가, 전에는 겹치지 않는다고 했다. 줄의 꼴은 온 자세를 돌려 흔든다
    const spin = ([e, f]: readonly [number, number]): number[] => { const [a, b, c, d] = [Math.cos(e), Math.sin(e), Math.cos(f), Math.sin(f)]; return [a, -b, 0, c * b, c * a, -d, d * b, d * a, c]; };
    const meet = (big: B, stick: B, deg: number, [x, y, z]: V, pose: readonly [number, number]): number => {
      const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
      const put = turned(boxTris(stick), [c, -s, 0, s, c, 0, 0, 0, 1]).map((v, k) => v + [x, y, z][k % 3]!);
      return overlap(turned(put, spin(pose)), turned(boxTris(big), spin(pose)))?.deep ?? 0;
    };
    const through = [meet([0, 0, 0, 823, 361, 347], [0, 0, 0, 714, 18, 18], 32, [-46.44235120037397, -1.8950099514510406, 2], [5.0550753376704, 5.54162468367332]), meet([0, 0, 0, 677, 331, 332], [0, 0, 0, 844, 18, 18], 38, [241.72425695618455, -52.35653725777843, 5], [4.25625820004207, 1.83957423076014])];
    expect(through.map((v) => Math.abs(v - 18) < 0.5)).toEqual([true, true]);
    // 덩이의 위에 1 mm 떠서 지나가면 아니다
    expect(meet([0, 0, 0, 823, 361, 347], [0, 0, 0, 714, 18, 18], 32, [-46, -2, 348], [5.055, 5.5416])).toBe(0);
  });
});

describe('604차: 문과 서랍', () => {
  it('안으로 든 문은 90° 열어도 서랍을 막고, 덧댄 문은 막지 않는다', () => {
    const a = look([...body(), door(inset), ...drawer(30, 2)]);
    expect([a.names(a.leaves), a.names(a.drawers).map((s) => s.split('+').length), a.leaves[0]!.read, a.leaves[0]!.maybe]).toEqual([['문'], [5], null, ['left', 'right']]);
    // 문의 뒷면(18)과 서랍의 앞(30) 사이
    expect([a.swing(0, 'left'), a.pull(0, ['left']), a.pull(0, ['right'])]).toEqual(['열림', '문 12.0', '문 12.0']);
    const b = look([...body(), door(overlay), ...drawer(30, 13)]);
    expect([b.pull(0, ['left']), b.pull(0, ['right'])]).toEqual(['나옴', '나옴']);
  });
  it('뒷판 없는 장에 큰 서랍 하나: 통의 판이 몸통보다 넓어도 서랍이고, 그 앞판은 문짝이 아니다(616차 검토)', () => {
    // 판의 넓이: 몸통 2.0 m², 통 2.6 m²
    const big: Block[] = [part('통옆', [31, 0, 36, 43, 380, 660]), part('통옆', [557, 0, 36, 569, 380, 660]), part('통앞', [43, 0, 36, 557, 12, 660]), part('통뒤', [43, 368, 36, 557, 380, 660]), part('통밑', [43, 12, 40, 557, 368, 46])];
    const a = look([...body(), ...big, part('서랍앞판', [1.5, -20, 1.5, W - 1.5, -2, H - 1.5])]);
    expect([a.names(a.leaves), a.names(a.drawers).map((x) => x.split('+').sort().join('+')), a.pull(0)]).toEqual([[], ['서랍앞판+통뒤+통밑+통앞+통옆+통옆'], '나옴']);
  });
  it('거의 다 열린 문에는 서랍의 모서리가 닿는 데까지 잰다', () => {
    const a = look([...body(), door(overlay), ...drawer(2)], [], 81);
    // 손으로: 문의 뒷면은 x = 1.5 + 18 sin 81° + u cos 81°, y = -2 - u sin 81°. 서랍의 모서리 x = 31이 닿는 데의 y
    const t = (81 * Math.PI) / 180;
    expect(a.pull(0, ['left'])).toBe(`문 ${(4 + ((31 - 1.5 - 18 * Math.sin(t)) / Math.cos(t)) * Math.sin(t)).toFixed(1)}`);
  });
  it('뒤판이 없고 서랍이 몸통에 딱 닿았어도 SketchUp의 묶음이면 서랍이고, 덧댄 앞판은 서랍과 함께 나온다. 앞 틀이 좁으면 막힌다', () => {
    const front: Block = { ...part('서랍앞판', [1.5, -18, 52, W - 1.5, 0, 208]), path: [7] };
    const a = look([...body(), ...drawer(0, 0, [7]), front]);
    expect([a.leaves.length, a.names(a.drawers)[0]!.split('+').length, a.pull(0)]).toEqual([0, 6, '나옴']);
    const b = look([...body(), part('앞틀', [0, -20, 0, S + 25, 0, H]), part('앞틀', [W - S - 25, -20, 0, W, 0, H]), ...drawer(4, 13)]);
    expect([b.leaves.length, b.pull(0)]).toEqual([0, '앞틀 4.0']);
  });
  it('620차 검토: 서랍의 앞판은 닿지 않아도 튀어나온 손잡이가 앞의 섬에 닿으면 거기서 걸린다', () => {
    // 서랍은 4에서 380까지라 376 나온다. 앞면에서 섬까지는 385이고 손잡이는 30 튀어나왔다: 355에서 닿는다
    const isle = part('섬', [-200, -399, 0, W + 200, -381, H]);
    const pull = { name: '손잡이', bits: [[230, -26, 120, 370, 4, 132]] as B[] };
    expect([look([...body(), ...drawer(4), isle]).pull(0), look([...body(), ...drawer(4), isle], [pull]).pull(0)]).toEqual(['나옴', '섬 355.0']);
  });
  it('문이 걸리는 각: 손잡이가 옆 벽에, 문이 앞의 섬에 닿는 데서 멈춘다', () => {
    const handle = { name: '손잡이', bits: [[530, -60, 300, 542, -20, 460]] as B[] };
    const wall = (x: number): Block => ({ name: '벽', boxes: [[x - 50, -900, 0, x, D, 900]] });
    // 왼쪽 경첩: 90°에서 손잡이는 문의 앞면(x = 1.5)에서 40 mm 나와 벽(x = −20)에 닿는다
    const a = look([...body(), door(overlay), wall(-20)], [handle]);
    const [to, deg] = a.swing(0, 'left').split(' ');
    // 손으로: 손잡이의 끝(변에서 u = 540.5 · 528.5, 앞면에서 40)이 x = −20 − 1.5에 닿는 각
    const reach = (t: number): number => Math.min(...[540.5, 528.5].map((u) => u * Math.cos(t) - 58 * Math.sin(t) + 18 * Math.sin(t)));
    let want = 0;
    while (reach((want * Math.PI) / 180) > -21.5) want += 0.01;
    expect([to, Math.abs(Number(deg) - want) < 0.1, a.swing(0, 'right'), a.leaves[0]!.along.length]).toEqual(['벽', true, '열림', 1]);
    const b = look([...body(), door(overlay), part('섬', [-200, -318, 0, 800, -300, 900])]);
    // 문의 끝(길이 597)이 뒷면에서 298 앞의 섬에 닿는 각
    expect([b.swing(0, 'left').split(' ')[0], Math.abs(Number(b.swing(0, 'left').split(' ')[1]) - ((Math.asin(298 / 597) * 180) / Math.PI - 1.72)) < 0.3]).toEqual(['섬', true]);
  });
  it('옆 벽으로 장과 이어진 앞의 섬이 있어도 문은 문이다. 바로 앞을 막은 것이 있으면 속의 칸막이다', () => {
    const tied = (y: number): ReturnType<typeof look> => look([...body(), door([5, -20, 1.5, W - 1.5, -2, H - 1.5]), part('옆칸', [-S, y - S, 0, 0, D, 900]), part('아일랜드', [-S, y - S, 0, 800, y, 900])]);
    expect([tied(-300).names(tied(-300).leaves), tied(-300).swing(0, 'left').split(' ')[0], tied(-60).leaves.length]).toEqual([['문'], '아일랜드', 0]);
  });
  it('경첩에서 축의 쪽을 읽고, 심이 있으면 심에서 돌린다. 나란히 딱 닿은 두 짝도 저마다 문이다', () => {
    const cup = (z: number) => ({ name: '경첩', bits: [[6, -14, z - 17, 41, -1.5, z + 17], [S, 20, z - 20, S + 9, 60, z + 20], [S + 3, -1.5, z - 8, S + 9, 40, z + 8]] as B[] });
    const a = look([...body(), door([1.5, -20, 1.5, 300, -2, H - 1.5]), door([300, -20, 1.5, W - 1.5, -2, H - 1.5])], [cup(90), cup(H - 90)]);
    expect(a.leaves.map((x) => [x.read, x.irons.length, x.maybe])).toEqual(expect.arrayContaining([['left', 2, []], [null, 0, ['right']]]));
    const slide = look([...body(), part('미닫이', [S + 2, 2, S + 2, 320, 20, H - S - 2]), part('미닫이', [280, 24, S + 2, W - S - 2, 42, H - S - 2])]);
    expect(slide.leaves.map((x) => x.still)).toEqual(['slide', 'slide']);
  });
  it('620차 검토: 틈 없이 닿은 옆 장의 낮은 앞판은 짧은 끝만 닿았으면 한 문짝이 아니다. 울거미로 짠 문은 그대로 한 문짝이다', () => {
    const next = body().map(({ name, boxes: [[a, b, c, d, e, f]] }) => part(name, [a + W, b, c, d + W, e, f]));
    // 왼쪽 장은 앞판 둘, 오른쪽 장은 셋이고 맨 위의 것은 높이가 110이다: 전에는 왼쪽 위의 것까지 셋이 한 문짝이었다
    const [l, r] = [(z0: number, z1: number): B => [0, -20, z0, W, -2, z1], (z0: number, z1: number): B => [W, -20, z0, 2 * W, -2, z1]];
    const a = look([...body(), ...next, part('왼아래', l(0, 530)), part('왼위', l(530, H)), part('오른아래', r(0, 430)), part('오른가운데', r(430, 590)), part('오른위', r(590, H))]);
    expect(a.names(a.leaves).map((x) => x.split('+').sort().join('+')).sort()).toEqual(['오른가운데+오른위', '오른아래', '왼아래', '왼위']);
    const frame = [part('선살', [1.5, -20, 1.5, 61.5, -2, H - 1.5]), part('선살', [W - 61.5, -20, 1.5, W - 1.5, -2, H - 1.5]), part('누운살', [61.5, -20, 1.5, W - 61.5, -2, 61.5]), part('누운살', [61.5, -20, H - 61.5, W - 61.5, -2, H - 1.5]), part('널', [61.5, -14, 61.5, W - 61.5, -8, H - 61.5])];
    expect(look([...body(), ...frame]).names(look([...body(), ...frame]).leaves).map((x) => x.split('+').sort().join('+'))).toEqual(['널+누운살+누운살+선살+선살']);
  });
  it('621차: 넓은 널 둘을 좁은 가로 살로 이은 문은 한 문짝이다. 이음의 뒤에 옆판이 서 있으면 옆 장의 낮은 앞판이다', () => {
    const planks = [part('널', [0, -20, 0, 200, -2, H]), part('널', [W - 200, -20, 0, W, -2, H]), ...[0, 300, 620].map((z) => part('가로살', [200, -20, z, W - 200, -2, z + 80]))];
    const a = look([...body(), ...planks]);
    expect(a.names(a.leaves).map((x) => x.split('+').sort().join('+'))).toEqual(['가로살+가로살+가로살+널+널']);
    // 널 사이가 40 mm라 살이 두께의 두 배보다 짧아도 문이다
    const tight = look([...body(), part('널', [0, -24, 0, 280, -2, H]), part('널', [320, -24, 0, W, -2, H]), ...[0, 620].map((z) => part('가로살', [280, -24, z, 320, -2, z + 40]))]);
    expect(tight.names(tight.leaves).map((x) => x.split('+').sort().join('+'))).toEqual(['가로살+가로살+널+널']);
    // 가운데 장(폭 W)의 낮은 앞판이 두 옆 장의 문 사이에 틈 없이 들었다
    const at = (dx: number, l: Block[]): Block[] => l.map(({ name, boxes }) => { const [p, q, r, s, t, u] = boxes[0]!; return part(name, [p + dx, q, r, s + dx, t, u]); });
    const b = look([...body(), ...at(-W, body()), ...at(W, body()), part('왼문', [-W, -20, 0, 0, -2, H]), part('오른문', [W, -20, 0, 2 * W, -2, H]), part('아래앞판', [0, -20, 0, W, -2, 590]), part('낮은앞판', [0, -20, 590, W, -2, 640]), part('낮은앞판', [0, -20, 640, W, -2, H])]);
    expect(b.names(b.leaves).filter((x) => /문/.test(x)).sort()).toEqual(['오른문', '왼문']);
  });
  it('경첩에 걸리는 선반은 겹친 두께로, 문을 얇게 남긴 경첩은 남은 두께로 말한다. 옆판에 붙은 받침은 걸리는 것이 아니다', () => {
    const iron = { name: '경첩', bits: [[S, 2, 80, S + 12, 60, 120], [6, -14, 83, 41, 2, 117]] as B[] };
    const a = look([...body(), door(overlay), part('선반', [S, 5, 110, W - S, 390, 128])], [iron]);
    expect([a.leaves[0]!.read, a.snags(0)]).toEqual(['left', ['선반 10.0']]);
    const thin = look([...body(), door([1.5, -17, 1.5, W - 1.5, -2, H - 1.5])], [{ name: '경첩', bits: [[S, -2, 80, S + 12, 60, 120], [6, -16, 83, 41, -2, 117]] }]);
    expect(thin.snags(0)).toEqual(['문 1.0 남음']);
  });
});

describe('627차: 문과 앞판에 붙인 것', () => {
  type Look = ReturnType<typeof look>;
  const on = (l: Look['leaves'] | Look['drawers'], { names }: Look): string[] => names(l.map((x) => ({ own: x.along })));
  /** 떠 있다고 할 부품들 */
  const adrift = ({ solids, leaves, drawers }: Look, parts: readonly Block[]): string[] => {
    const moving = new Set([...leaves, ...drawers].flatMap((x) => [...x.own, ...x.along]));
    return run(meetAll(solids, 1.5, moving)).groups.filter((g) => !g.includes(0)).flatMap((g) => g.filter((i) => solids[i]!.board && !moving.has(i)).map((i) => parts[i]!.name));
  };
  it('상자로 그린 손잡이와 몰딩, 문 안쪽의 거울은 문과 함께 돌고 떠 있지 않다. 돌 때 그것이 벽에 걸리는 것도 본다', () => {
    const grip = part('손잡이', [530, -60, 300, 542, -20, 460]);
    const parts = [...body(), door(overlay), grip, part('몰딩', [40, -29, 100, 480, -20, 112]), part('거울', [80, -2, 80, W - 80, 2, H - 80]), { name: '벽', boxes: [[-70, -900, 0, -20, D, 900]] as B[] }];
    const a = look(parts);
    expect([a.leaves.length, on(a.leaves, a)[0]!.split('+').filter((x) => x !== '거울').sort(), adrift(a, parts).filter((x) => x !== '벽'), a.swing(0, 'right')]).toEqual([1, ['몰딩', '손잡이'], [], '열림']);
    // 604차의 철물로 그린 손잡이와 같은 각이다
    const iron = look(parts.filter((x) => x !== grip), [{ name: '손잡이', bits: grip.boxes }]);
    expect([a.swing(0, 'left').split(' ')[0], a.swing(0, 'left')]).toEqual(['벽', iron.swing(0, 'left')]);
  });
  it('두 발만 철물인 손잡이의 발을 경첩으로 세지 않고, 문에 2 mm 박아 그린 손잡이도 문의 것이다. 앞판의 것은 서랍과 함께 나온다', () => {
    const feet = [340, 480].map((z) => ({ name: '발', bits: [[560, -42, z, 572, -20, z + 12]] as B[] }));
    const a = look([...body(), door(overlay), part('봉', [560, -52, 330, 572, -42, 502])], feet);
    expect([a.leaves[0]!.irons.length, a.leaves[0]!.read, on(a.leaves, a)[0]!.split('+').sort()]).toEqual([0, null, ['발', '발', '봉']]);
    const b = look([...body(), door(overlay), part('손잡이', [540, -50, 300, 552, -18, 460])]);
    expect([b.names(b.leaves), on(b.leaves, b)]).toEqual([['문'], ['손잡이']]);
    const c = look([...body(), ...drawer(0), part('서랍앞판', [1.5, -18, 52, W - 1.5, 0, 208]), part('손잡이', [220, -50, 120, 380, -18, 132])]);
    expect([c.leaves.length, on(c.drawers, c)]).toEqual([0, ['손잡이']]);
  });
  it('몸통에도 닿은 것, 문에 닿기만 한 뜬 선반은 딸리지 않는다. 두 문에 걸친 틈막이는 더 넓게 닿은 문의 것이고, 똑같으면 정하지 않되 두 문은 그대로 문이다', () => {
    const shelf = part('뜬 선반', [S + 3, -2, 300, W - S - 3, 360, 318]);
    const hook = part('걸친 것', [-20, -30, 200, 30, -20, 220]);
    const parts = [...body(), door(overlay), shelf, { ...hook, boxes: [...hook.boxes, [-20, -20, 200, 0, 40, 220]] as B[] }];
    const a = look(parts);
    expect([on(a.leaves, a), adrift(a, parts)]).toEqual([[''], ['뜬 선반']]);
    // 문의 뒷면에 온 면이 닿은 가로대도 옆판 사이에 거의 꼭 맞으면 떠 있는 것이다. 사이가 넓으면 문에 붙인 것이다
    const bar = (x0: number): unknown[] => { const l = [...body(), door(inset), part('가로대', [x0, 18, 560, W - x0, 36, 640])]; const x = look(l); return [x.names(x.leaves).join().includes('가로대') || on(x.leaves, x)[0] === '가로대', adrift(x, l)]; };
    expect([bar(S + 4), bar(S + 60)]).toEqual([[false, ['가로대']], [true, []]]);
    const two = (dx: number): (string | null)[] => {
      const l = [...body(), part('왼문', [1.5, -20, 1.5, 298.5, -2, H - 1.5]), part('오른문', [301.5, -20, 1.5, W - 1.5, -2, H - 1.5]), part('틈막이', [291 + dx, -30, 20, 309 + dx, -20, H - 20])];
      const x = look(l);
      const by = x.leaves.map((d, k) => [x.names([d])[0]!, on([d], x)[0]!, k] as const).sort((p, q) => p[0].localeCompare(q[0]));
      return [...by.map(([n, w]) => `${n}:${w}`), adrift(x, l).join()];
    };
    expect([two(4), two(-4), two(0)]).toEqual([['오른문:틈막이', '왼문:', ''], ['오른문:', '왼문:틈막이', ''], ['오른문:', '왼문:', '틈막이']]);
  });
  it('경첩 쪽 변에 덧댄 몰딩은 문을 90° 넘게 열면 옆 장의 앞을 친다. 경첩을 단 문의 옆 변에 닿기만 한 각재는 딸리지 않는다', () => {
    // 문은 앞면에서 18, 몰딩은 거기서 10 더 나왔다. 90°를 넘긴 각 a에서 몰딩의 귀는 뒷면보다 10·sin(a − 90°)만큼 뒤로 간다: 1.5 mm는 98.6°, 닿기 시작하는 것은 90°
    const near = [...body(), door([1.5, -18, 1.5, W - 1.5, 0, H - 1.5]), part('몰딩', [1.5, -28, 300, W - 1.5, -18, 316]), part('옆 장', [W + 3, 0, 0, W + 400, 350, H])];
    const [who, at] = look(near, [], 110).swing(0, 'right').split(/ (?=[\d.]+$)/);
    expect([who, Math.abs(Number(at) - 90) < 0.3, look(near.filter((x) => x.name !== '몰딩'), [], 110).swing(0, 'right'), look(near).swing(0, 'right')]).toEqual(['옆 장', true, '열림', '열림']);
    const strip = [...body(), door([1.5, -18, 1.5, W - 1.5, 0, H - 1.5]), part('각재', [W - 1.5, -18, 200, W + 13.5, -3, 500])];
    const cups = [200, 520].map((z) => ({ name: '경첩', bits: [[S, -10, z, S + 45, 60, z + 40]] as B[] }));
    const x = look(strip, cups);
    expect([x.names(x.leaves), on(x.leaves, x), adrift(x, strip)]).toEqual([['문'], [''], ['각재']]);
  });
  it('628차: 문에서 1 mm 띄워 두른 몰딩과 얇은 겹판도 그 문의 것이고, 옆 문짝과 미닫이가 아니다. 두께가 같은 두 짝이 1 mm로 비켜 선 것은 미닫이다. 몰딩의 살이 벽에 먼저 닿는 각을 말한다', () => {
    const two = [part('왼문', [1.5, -20, 1.5, 298.5, -2, H - 1.5]), part('오른문', [301.5, -20, 1.5, W - 1.5, -2, H - 1.5])];
    const ring = (x0: number, x1: number, e: number, m = 25): Block[] => ([['살', [x0 + e, -30, e, x0 + e + m, -21, H - e]], ['살', [x1 - e - m, -30, e, x1 - e, -21, H - e]], ['살', [x0 + e + m, -30, e, x1 - e - m, -21, e + m]], ['살', [x0 + e + m, -30, H - e - m, x1 - e - m, -21, H - e]]] as [string, B][]).map(([n, b]) => part(n, b));
    const told = (l: Block[]): unknown[] => { const x = look([...body(), ...l]); return [x.leaves.map((d, k) => `${x.names([d])[0]}:${on([d], x)[0]!.split('+').filter(Boolean).length}:${x.leaves[k]!.still}`).sort(), adrift(x, [...body(), ...l])]; };
    expect(told([...two, ...ring(1.5, 298.5, 1.5)])).toEqual([['오른문:0:null', '왼문:4:null'], []]);
    // 몸통에서 2 mm 뜬 문에 같은 크기의 6 mm 겹판: 서로가 서로에게 딸려 문이 없다고 했다
    expect(told([...two, part('겹판', [1.5, -27, 1.5, 298.5, -21, H - 1.5])])).toEqual([['오른문:0:null', '왼문:1:null'], []]);
    expect(look([...body(), part('가', [20, 10, 20, 320, 28, H - 20]), part('나', [280, 29, 20, W - 20, 47, H - 20])]).leaves.map((d) => d.still)).toEqual(['slide', 'slide']);
    // 살의 귀(문의 변에서 40, 앞면에서 9)가 3 mm 떨어진 벽에: 40·cos a − 9·sin a = −4.5
    const a = look([...body(), door([1.5, -18, 1.5, W - 1.5, 0, H - 1.5]), ...ring(1.5, W - 1.5, 40).map((x) => ({ ...x, boxes: x.boxes.map(([p, , q, r, , t]): B => [p, -27, q, r, -18, t]) })), { name: '벽', boxes: [[-70, -900, 0, -3, D, 900]] as B[] }]);
    const [who, at] = a.swing(0, 'left').split(' ');
    const deg = (Number(at) * Math.PI) / 180;
    expect([who, Math.abs(40 * Math.cos(deg) - 9 * Math.sin(deg) + 4.5) < 0.1]).toEqual(['벽', true]);
  });
  it('문에 붙여 그린 넓은 손잡이는 문의 두께가 아니다: 축을 단 변의 두께로 돈다', () => {
    const parts = [...body(), door(overlay), part('손잡이', [430, -55, 300, 560, -20, 330])];
    const { leaves, solids } = look(parts);
    const t = (DEG * Math.PI) / 180;
    const sight = sightFor(solids, { right: [Math.cos(t), Math.sin(t), 0], front: [Math.sin(t), -Math.cos(t), 0] });
    expect([leaves.length, motionOf(sight, leaves[0]!, 'left').thick]).toEqual([1, expect.closeTo(18, 6)]);
  });
});

describe('607차: 미닫이와 접는 문', () => {
  // 앞 레일의 왼쪽 짝과 뒤 레일의 오른쪽 짝. 옆판의 안쪽은 18 ~ 582, 짝은 저마다 290 넓이로 20 겹친다
  const [z0, z1] = [S + 2, H - S - 2];
  const pane = (name: string, x0: number, x1: number, y: number, lo = z0, hi = z1): Block => part(name, [x0, y, lo, x1, y + 18, hi]);
  const pair = [pane('왼짝', 20, 310, 2), pane('오른짝', 290, 580, 24)];
  const bar = (x: number, y: number) => ({ name: `봉${x}`, bits: [[x - 5, y - 30, 300, x + 5, y - 20, 400], [x - 4, y - 20, 310, x + 4, y, 320]] as B[] });
  it('앞뒤로 비켜 선 두 짝은 옆으로 밀고, 한 짝의 폭보다 넓은 서랍만 걸린다. 세 짝 · 레일 셋은 한쪽으로 모인다', () => {
    expect(look([...body(), ...pair, ...drawer(50)]).move()).toEqual(['미닫이 왼짝+오른짝 · 겹침 20 · 폭 274 · 틈 2 2 - · 서랍 8']);
    const small = drawer(50).map((x): Block => ({ ...x, boxes: x.boxes.map((b) => [31 + (b[0] - 31) * 0.4, b[1], b[2], 31 + (b[3] - 31) * 0.4, b[4], b[5]]) }));
    expect(look([...body(), ...pair, ...small]).move()[0]).toMatch(/서랍 나옴$/);
    // 200씩 셋: 모두 왼쪽으로 밀면 18 + 200까지. 가운데만 앞이면 끝의 둘은 같은 줄이라 저희끼리 막는다
    const three = (y: number[]): string[] => look([...body(), ...['하나', '둘', '셋'].map((name, k) => pane(name, 20 + 180 * k, 220 + 180 * k, y[k]!))]).move();
    expect([three([2, 24, 46]), three([24, 2, 24])]).toEqual([['미닫이 하나+둘+셋 · 겹침 20 20 · 폭 364 · 틈 2 2 -'], ['미닫이 하나+둘+셋 · 겹침 20 20 · 폭 164 · 틈 2 2 -']]);
  });
  it('위아래가 홈에 꼭 끼었거나 몸통에 닿았어도 문짝이고, 튀어나온 손잡이에 걸리는 데까지만 간다. 앞에 덧댄 것은 옆판의 끝까지 민다', () => {
    const slot = (y: number): B[] => [[S, y - 1, S - 8, W - S, y + 19, S], [S, y - 1, H - S, W - S, y + 19, H - S + 10]];
    const deep = pair.map((x) => ({ ...x, boxes: x.boxes.map((b) => [b[0], b[1], S - 8, b[3], b[4], H - S + 6] as unknown as B) }));
    // 밑판과 윗판에만 홈을 판다
    const grooved = body().map((x, k) => (k < 2 ? x : part(x.name, x.boxes[0]!, ...slot(2), ...slot(24))));
    expect(look([...grooved, ...deep]).move()).toEqual(['미닫이 왼짝+오른짝 · 겹침 20 · 폭 274 · 틈 4 0 1']);
    // 뒤 레일의 짝에 단 봉(x 545 ~ 555)이 앞 짝의 오른 변(310)에: 오른짝은 235, 왼짝도 235에서
    expect(look([...body(), ...pair], [bar(550, 24)]).move()).toEqual(['미닫이 왼짝+오른짝 · 겹침 20 · 폭 239 · 틈 2 2 - · 왼짝 오른쪽 235 봉550 · 오른짝 왼쪽 235 왼짝']);
    expect(look([...body(), pane('왼짝', 0, 310, -44, 0, H), pane('오른짝', 290, 600, -22, 0, H)]).move()).toEqual(['미닫이 왼짝+오른짝 · 겹침 20 · 폭 272 · 틈 - - -']);
  });
  it('레일을 철물로 그렸으면 경첩으로 보지 않는다. 반만 가린 한 짝이 긴 레일에 매달렸으면 롤러가 위의 경첩 자리에 있어도 민다', () => {
    // 두 줄 홈: 바닥 2, 앞뒤로 1씩 헐겁다. 문짝의 밑은 바닥에서 6
    const rail = { name: '레일', bits: cut([S, 0, S, W - S, 56, S + 12], [S, 5, S + 2, W - S, 25, S + 12], [S, 31, S + 2, W - S, 51, S + 12]) };
    expect(look([...body(), pane('왼짝', 20, 310, 6, S + 8), pane('오른짝', 290, 580, 32, S + 8)], [rail]).move()).toEqual(['미닫이 왼짝+오른짝 · 겹침 20 · 폭 274 · 틈 2 6 1']);
    // 몸통에서 30 떠 있고 위로 10 ~ 40에 레일. 왼쪽 끝은 레일의 끝(−50)까지, 오른쪽은 650까지
    const hung = look([...body(), pane('한짝', 0, 310, -48, 10, H - 40)], [{ name: '레일', bits: [[-50, -34, H - 30, 650, -28, H]] }, ...[40, 270].map((x) => ({ name: '롤러', bits: [[x - 15, -30, H - 100, x + 15, 0, H - 32]] as B[] }))]);
    expect(hung.move()).toEqual(['미닫이 한짝 · 겹침  · 폭 322 · 틈 10 - -']);
  });
  it('608차: 이어지는 홈에 혼자 든 한 짝은 민다. 홈이 제 폭에서 끝난 판과 뒤쪽의 판은 몸통이고, 온 폭으로 갇힌 앞판은 열지 않는다', () => {
    /** 밑판과 윗판에 x a ~ b, 앞에서 y부터 폭 20의 홈을 8 깊이로 */
    const lone = (y: number, [x0, x1]: [number, number], a = S, b = W - S): string[] => look([...body().map((x, k) => (k < 2 ? x : part(x.name, x.boxes[0]!, [a, y - 1, S - 8, b, y + 19, S], [a, y - 1, H - S, b, y + 19, H - S + 8]))), pane('한짝', x0, x1, y, S - 8, H - S + 6)]).move();
    expect(lone(6, [20, 320])).toEqual(['미닫이 한짝 · 겹침  · 폭 264 · 틈 2 0 1']);
    expect([lone(6, [20, 320], 20, 320), lone(300, [20, 320]), lone(6, [S, W - S])]).toEqual([[], [], []]);
    // 앞뒤로 헐거워 몸통과 닿지 않아도
    const loose = look([...body().map((x, k) => (k < 2 ? x : part(x.name, x.boxes[0]!, [S, 3, S - 8, W - S, 27, S], [S, 3, H - S, W - S, 27, H - S + 8]))), pane('앞판', S + 2, W - S - 2, 6, S - 6, H - S + 6)]);
    expect(loose.move()).toEqual(['고정 앞판']);
  });
  it('안문과 겉문, 앞치마에 가린 문, 겹쳐 이은 뒤판은 미닫이가 아니다. 사람이 고르면 민다', () => {
    const inner = look([...body(), pane('겉문', 20, 580, 2), pane('안문', 22, 578, 40)]);
    expect(inner.move().map((s) => s.split(' ').slice(0, 2).join(' ')).sort()).toEqual(['여닫이 겉문', '여닫이 안문']);
    expect(look([...body(), pane('문', 20, 580, 22), part('앞치마', [0, 0, H - 80, W, 18, H - S])]).move()).toEqual(['여닫이 문 left/right']);
    expect(look([...body(), part('뒤판', [S, D - 12, S, 320, D - 6, H - S]), part('뒤판', [280, D - 6, S, W - S, D, H - S])]).move()).toEqual([]);
    expect([look([...body(), pane('문', 20, 320, 2)]).move({ 문: 'slide' }), look([...body(), ...pair]).move({ 오른짝: 'still' })]).toEqual([['미닫이 문 · 겹침  · 폭 264 · 틈 2 2 -'], ['미닫이 왼짝 · 겹침  · 폭 274 · 틈 2 2 -', '고정 오른짝']]);
  });
  // 덧댄 두 짝(폭 297, 사이 3)과 뒤에서 이은 경첩
  const leaf = (name: string, x0: number, x1: number): Block => part(name, [x0, -20, 1.5, x1, -2, H - 1.5]);
  const twin = [leaf('왼짝', 1.5, 298.5), leaf('오른짝', 301.5, 598.5)];
  const post = [90, 610].map((z) => ({ name: '경첩', bits: [[6, -14, z - 17, 41, -1.5, z + 17], [S, 20, z - 20, S + 9, 60, z + 20], [S + 3, -1.5, z - 8, S + 9, 40, z + 8]] as B[] }));
  const seam = [90, 610].map((z) => ({ name: '이음', bits: [[275, -2, z - 30, 325, 0, z + 30]] as B[] }));
  it('문짝끼리만 이은 경첩이 있으면 접는다: 뿌리의 옆에 두 겹으로 서고, 뒤의 서랍이 걸린다', () => {
    // 90°: 뿌리가 1.5 + 18, 둘째가 그 옆에 18과 사이 3의 절반씩. 앞으로는 이은 축까지(1.5 + 297)와 앞면의 차이. 서랍은 닫힌 문의 뒷면(−2)까지
    expect(look([...body(), ...twin, ...drawer(30)], [...post, ...seam]).move()).toEqual(['접는 문 왼짝+오른짝 left · 90° · 끝 37.5 · 깊이 279 · 서랍 32']);
    // 뿌리를 모르면 두 쪽을 모두
    expect(look([...body(), ...twin], seam).move().map((s) => s.split(' · ')[0])).toEqual(['접는 문 왼짝+오른짝 left?', '접는 문 오른짝+왼짝 right?']);
    // 가운데의 걸쇠 하나는 이은 것이 아니다
    expect(look([...body(), ...twin], [{ name: '걸쇠', bits: [[280, -25, 340, 320, -20, 360]] }]).move().sort()).toEqual(['여닫이 오른짝 right', '여닫이 왼짝 left']);
    // 경첩을 그리지 않았으면 사람이 고른다. 그쪽에 문짝이 없으면 열지 않는다
    const bare = look([...body(), ...twin]);
    expect([bare.move({ 오른짝: 'tie-left' }), bare.move({ 왼짝: 'tie-left' })]).toEqual([['접는 문 왼짝+오른짝 left · 90° · 끝 37.5 · 깊이 279'], ['여닫이 오른짝 right', '고정 왼짝 짝 없음']]);
  });
  it('폭이 다르면 끝이 줄을 벗어나는 각까지만 접히고, 앞의 섬에 닿으면 거기서 멈춘다. 네 짝은 양쪽으로, 위아래 두 짝은 위로 접힌다', () => {
    const odd = look([...body(), leaf('왼짝', 1.5, 398.5), leaf('오른짝', 401.5, 598.5)], [...post, ...[90, 610].map((z) => ({ name: '이음', bits: [[375, -2, z - 30, 425, 0, z + 30]] as B[] }))]).move()[0]!;
    // 이은 축까지 398.5, 끝까지 198.5
    expect([odd.includes('덜 접힘'), Number(/ ([\d.]+)°/.exec(odd)![1])]).toEqual([true, expect.closeTo((Math.asin(198.5 / 398.5) * 180) / Math.PI, 1)]);
    // 섬의 앞면은 닫힌 문의 뒷면에서 198 앞: 이은 자리의 앞 모서리(뒷면에서 18 앞)가 닿는 각을 손으로 푼다
    const isle = look([...body(), ...twin, part('섬', [-200, -318, 0, 800, -200, 900])], [...post, ...seam]).move()[0]!;
    let want = 0;
    while (297 * Math.sin((want * Math.PI) / 180) + 18 * Math.cos((want * Math.PI) / 180) < 198) want += 0.01;
    expect([isle.includes('섬'), Math.abs(Number(/ ([\d.]+)°/.exec(isle)![1]) - want) < 0.5]).toEqual([true, true]);
    const four = [0, 1, 2, 3].map((k) => leaf(`짝${k}`, 1.5 + 149.5 * k, 148 + 149.5 * k));
    const mirror = post.map((x) => ({ ...x, bits: x.bits.map(([a, b, c, d, e, f]) => [W - d, b, c, W - a, e, f] as B) }));
    const at = (x: number) => [90, 610].map((z) => ({ name: '이음', bits: [[x - 20, -2, z - 30, x + 20, 0, z + 30]] as B[] }));
    expect(look([...body(), ...four], [...post, ...mirror, ...at(149.5), ...at(449.5)]).move().map((s) => s.split(' · ').slice(0, 2).join(' ')).sort()).toEqual(['접는 문 짝0+짝1 left 90°', '접는 문 짝3+짝2 right 90°']);
    const flap = [part('아랫짝', [1.5, -20, 1.5, W - 1.5, -2, 348.5]), part('윗짝', [1.5, -20, 351.5, W - 1.5, -2, H - 1.5])];
    const lift = [60, 500].flatMap((x) => [{ name: '경첩', bits: [[x, -14, H - 45, x + 35, 40, H - S]] as B[] }, { name: '이음', bits: [[x, -2, 325, x + 35, 0, 375]] as B[] }]);
    expect(look([...body(), ...flap], lift).move()[0]).toMatch(/^접는 문 윗짝\+아랫짝 up · 90°/);
  });
});

// ── 구멍 ──
const read = (size: [number, number, number], drills: Parameters<typeof drilled>[1]): { row: PlateRow; shapes: PlateLoop[]; unit: PlateList['unit']; scene: ReturnType<typeof skpToScene> } => {
  const scene = skpToScene(vffOf({ defs: [{ name: '판', kind: 'component', ents: drilled(size, drills) }], root: { insts: [{ kind: 'component', def: 0, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1] }] }, options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]] }), { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true });
  const out = sceneToPlates(scene, 'a.skp', { ...openingScope(scene), plates: { label: '{0}', bar: '{0}', guess: false } });
  const list = out.plates as PlateList;
  return { row: list.rows[0]!, shapes: out.shapes![0]!, unit: list.unit, scene };
};
const faults = (size: [number, number, number], drills: Parameters<typeof drilled>[1], limits = { thin: 2, edge: 3 }): string[] => {
  const { row, shapes, unit } = read(size, drills);
  return holesOf(row, 0, shapes, unit, limits).faults.map((f) => `${f.what} ${f.left}${f.n > 1 ? ` × ${f.n}` : ''}`).sort();
};
describe('604차: 구멍이 남기는 두께와 사이', () => {
  it('막힌 바닥 · 옆면 구멍의 벽 · 변까지 · 두 구멍의 사이를 잰다', () => {
    expect(faults([400, 200, 18], [
      { on: 'z+', at: [100, 100], r: 17.5, depth: 17.5 }, // 바닥 0.5
      { on: 'z+', at: [300, 19.5], r: 17.5, depth: 12 }, // 아래 변까지 2
      { on: 'x-', at: [60, 5], r: 4, depth: 30 }, // 넓은 면까지 1
      { on: 'x-', at: [69, 9], r: 4, depth: 30 }, // 위의 것과 사이 √(9² + 4²) − 8
      { on: 'z-', at: [200, 60], r: 4, depth: 9 },
      { on: 'z-', at: [200, 68.6], r: 4, depth: 9 }, // 사이 0.6
    ])).toEqual(['edge 2', 'floor 0.5', 'skin 1', 'wall 0.6', 'wall 1.849'].sort());
    // 한계를 줄이면 그만큼만
    expect(faults([400, 200, 18], [{ on: 'z+', at: [300, 19.5], r: 17.5, depth: 16.5 }], { thin: 1.5, edge: 2 })).toEqual([]);
  });
  it('문의 뒷면에 판 컵 자리를 찾는다. 앞면에 판 것과 작은 구멍은 아니다', () => {
    const cups = (on: 'y+' | 'y-', r: number) => {
      const { scene } = read([400, 18, 600], [{ on, at: [21.5, 100], r, depth: 12 }]);
      const mm = mmPerSceneUnit(scene.units);
      const tris = Float64Array.from(scene.meshes.flatMap(({ positions: p, indices, origin = [0, 0, 0] }) => Array.from(indices ?? p.map((_, k) => k).filter((_, k) => k < p.length / 3), (v) => [0, 1, 2].map((c) => (p[3 * v + c]! + origin[c]!) * mm)).flat()));
      return cupsIn(seenIn([[1, 0, 0], [0, 1, 0], [0, 0, 1]], tris));
    };
    expect([cups('y+', 17.5), cups('y-', 17.5), cups('y+', 4)]).toEqual([[{ x: expect.closeTo(21.5, 2), z: expect.closeTo(100, 2), r: expect.closeTo(17.5, 1), left: expect.closeTo(6, 2) }], [], []]);
  });
  it('각재는 여섯 면의 것을 함께 본다', () => {
    expect(faults([500, 60, 45], [{ on: 'y+', at: [100, 22.5], r: 5, depth: 59 }, { on: 'z+', at: [250, 6.5], r: 5, depth: 20 }, { on: 'x-', at: [30, 22.5], r: 5, depth: 40 }])).toEqual(['edge 1.5', 'floor 1']);
  });
  it('두 덩이의 사이: 수직인 두 구멍은 가장 가까운 단면에서, 만나면 0보다 크지 않다', () => {
    const [v, h] = [{ a: 2 as const, c: [0, 0] as [number, number], r: 5, lo: 0, hi: 10 }, (y: number, z: number) => ({ a: 0 as const, c: [y, z] as [number, number], r: 4, lo: -20, hi: 20 })];
    expect([gapOf(v, h(12, 5)), gapOf(v, h(0, 17)), gapOf(v, h(0, 13)) <= 0]).toEqual([expect.closeTo(3, 2), expect.closeTo(3, 2), true]);
    // 바닥의 모서리끼리 가장 가까운 두 구멍: 원기둥을 고르게 나눠 자르면 가파른 가장자리를 놓쳐 0.723으로 잰다
    expect(gapOf({ a: 2, c: [16, 40], r: 4, lo: 0, hi: 25 }, { a: 0, c: [33.4, 26.5], r: 2.5, lo: 0, hi: 15 })).toBeCloseTo(0.599, 3);
    expect(gapOf(v, { lo: [6, 8, 0], hi: [10, 12, 5] })).toBeCloseTo(5, 6);
  });
  it('캠 · 자리파기 · 홈 안의 구멍은 일부러 만나게 한 것이고, 홈에 반만 걸친 구멍은 만난 것이다', () => {
    const line = (l: [number, number][]) => l.map((a, k) => ({ kind: 'line' as const, a, b: l[(k + 1) % l.length]! }));
    const rect = (x0: number, y0: number, x1: number, y1: number, layer: string): PlateLoop => ({ layer, segs: line([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) });
    const ring = (x: number, y: number, r: number, layer: string): PlateLoop => ({ layer, segs: [{ kind: 'circle', c: [x, y], r }] });
    const row = (more: Partial<PlateRow>): PlateRow => ({ names: ['판'], count: 1, size: [400, 200, 18], mats: [], edges: [], tags: [], nodes: [], holes: 0, depths: [], ...more });
    const bore = (at: number, depth: number, on: number) => ({ side: 0 as const, edge: 200, at, z: 9, d: 8, depth, on: [3, on] as [number, number] });
    const pocket = (d: number, depth: number, on: number) => ({ kind: 'pocket' as const, d, depth, on });
    const shapes = [rect(0, 0, 400, 200, 'OUTLINE'), ring(34, 60, 7.5, 'POCKET'), rect(0, 56, 34, 64, 'SIDE_9'), ring(200, 100, 10, 'POCKET'), ring(200, 100, 4, 'HOLES'), rect(0, 150, 400, 160, 'POCKET'), ring(100, 155, 3, 'POCKET'), ring(300, 149, 4, 'POCKET')];
    const cam = holesOf(row({ mills: [pocket(15, 13, 1)], bores: [bore(60, 34, 2)] }), 0, shapes, 'mm', { thin: 2, edge: 3 });
    expect([cam.faults, cam.cams]).toEqual([[], 1]);
    const got = holesOf(row({ mills: [pocket(20, 5, 3), { kind: 'hole', d: 8, depth: 18, on: 4 }, { kind: 'pocket', len: 400, wide: 10, depth: 8, open: true, on: 5 }, pocket(6, 14, 6), pocket(8, 14, 7)] }), 0, shapes, 'mm', { thin: 2, edge: 3 });
    expect([got.faults.map((f) => [f.what, f.left, f.a.size, f.b?.size]), got.cams]).toEqual([[['wall', 0, 8, 10]], 2]);
  });
  it('두께: 같은 재질에서 1 mm 안으로 다른 것만, 쓰는 두께를 적으면 거기 없는 것 모두', () => {
    const row = (t: number, count: number, mats = ['자작']): PlateRow => ({ names: ['판'], count, size: [400, 200, t], mats, edges: [], tags: [], nodes: [], holes: 0, depths: [] });
    const rows = [row(18, 6), row(17.5, 1), row(15, 2), row(18.4, 1, ['호두']), row(6, 1)];
    expect([oddThick(rows, []), oddThick(rows, [6, 15, 18]).map((x) => [x.row, x.like])]).toEqual([[{ row: 1, like: 18, count: 6 }], [[1, 18], [3, 18]]]);
  });
  it('짝이 없는 구멍: 경첩의 컵처럼 굵은 것은 세지 않는다', () => {
    const pair = (what: 'only' | 'off' | 'fit', d: number) => ({ what, a: { d, depth: 12 }, p: [0, 0, 0] as [number, number, number] });
    const join = { kind: 'edge', a: [0, 0], b: [1, 0], size: [400, 18], axes: ['X', 'Y'], at: [] } as const;
    const joins = [{ ...join, pairs: [pair('only', 8), pair('only', 35), pair('fit', 8)] }, { ...join, pairs: [pair('fit', 8)] }] as unknown as PlateList['joins'];
    expect(unmatched({ joins, lone: [{ a: [0, 0], holes: [] }] })).toEqual([{ join: 0, what: 'only', pairs: [0] }, { lone: 0 }]);
  });
});
