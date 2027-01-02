/**
 * 636차: 앞판의 줄과 틈 맞추기의 셈(src/app/frontjob.ts · frontstore.ts, 워커의 src/convert/fronts.ts). 화면은 tests/app/front636.test.ts. 답은 손으로 셈한 것이다. 많은 꼴(장 둘 ~ 열의 부엌을 새 앞판으로 처음부터 지은 것과 견줌)은 저장소에 넣지 않은 자가 본다
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { apartsOf, pieceOf } from '../src/app/apartmesh';
import { type Model, modelOf, settled } from '../src/app/checkjob';
import { createDoc, type SkpDoc } from '../src/app/doc';
import { type Face, facesAsk, type Four, planFaces, type Wall, wallsOf, type Want } from '../src/app/frontjob';
import { freshFront, packFront, readFront } from '../src/app/frontstore';
import type { Apart } from '../src/app/apartmesh';
import type { FaceReport, PlateList } from '../src/app/protocol';
import { readTree } from '../src/app/tree';
import { fittedPlates, sceneToPlates } from '../src/convert/platesjob';
import { type Scene, scopeOf } from './finishents';
import { type Box, carcass, door, drawer, fronted } from './frontents';

// ───────────────────────── 줄과 틈 ─────────────────────────

const face = (no: number, at: Four, more: Partial<Face> = {}): Face => ({ key: `f${at.join()}`, no, kind: 'door', i: 0, at, deep: [-580, -562], hinge: null, hinges: [], grips: [], over: [null, null, null, null], ...more });
const wallOf = (...faces: Face[]): Wall => ({ right: [1, 0, 0], front: [0, -1, 0], faces, units: [...new Set(faces.map((f) => f.no))] });
const want = (more: Partial<Want> = {}): Want => ({ ref: null, gap: null, limit: 5, rows: true, cols: true, hold: false, lap: null, cup: null, turn: new Set(), ...more });
const moves = (w: Wall, x: Want): string[] => planFaces(w, x).moves.map((m) => `${m.f}: ${m.by.map((v) => +v.toFixed(3)).join(' ')}`);

describe('636차: 조금 어긋난 줄과 일부러 다른 줄을 가른다', () => {
  // 세 장의 위 · 아래 두 앞판. 둘째는 줄이 3 높고, 셋째는 40 높다
  const stack = (no: number, x: number, v: number, g = 3): Face[] => [face(no, [x, x + 597, 100, v - g / 2]), face(no, [x, x + 597, v + g / 2, 820])];
  const w = wallOf(...stack(1, 0, 500), ...stack(2, 600, 503), ...stack(3, 1200, 540));
  it('줄에서 벗어난 만큼을 말하고, 넣은 만큼보다 더 다른 줄은 저절로 맞추지 않는다. 켜면 가장 가까운 줄에 맞춘다', () => {
    const p = planFaces(w, want());
    expect([p.near.map((x) => [x.no, x.axis, x.faces, x.off.map((v) => +v.toFixed(3)), x.on]), p.apart.map((x) => [x.faces, +(x.at - x.to).toFixed(3), x.on]), moves(w, want())]).toEqual([[[2, 1, [2, 3], [3, 3], true]], [[[4, 5], 40, false]], ['2: 0 0 0 -3', '3: 0 0 -3 0']]);
    expect(moves(w, want({ turn: new Set(p.apart[0]!.keys) }))).toEqual(['2: 0 0 0 -3', '3: 0 0 -3 0', '4: 0 0 0 -40', '5: 0 0 -40 0']);
    // 켠 것은 변마다 적어, 한계를 2로 고쳐 둘째도 일부러 다른 것이 되면 셋째만 옆의 둘째(503)에 맞는다
    expect(moves(w, want({ limit: 2, turn: new Set(p.apart[0]!.keys) }))).toEqual(['4: 0 0 0 -37', '5: 0 0 -37 0']);
    // 맞추지 않기로 하면 그대로다. 맞출 장을 고르면 다른 장이 그리로 간다
    expect([moves(w, want({ turn: new Set(p.near[0]!.keys) })), moves(w, want({ ref: 2 })), moves(w, want({ rows: false })), moves(w, want({ limit: 2 }))]).toEqual([[], ['0: 0 0 0 3', '1: 0 0 3 0'], [], []]);
  });
  it('2와 4로 섞인 틈을 3으로: 사이의 가운데를 지키고 두 앞판을 같은 만큼 옮긴다. 어긋난 줄은 맞춘 다음의 줄에서 나눈다', () => {
    const m = wallOf(...stack(1, 0, 500, 2), ...stack(2, 600, 503, 4), face(3, [1199, 1797, 100, 820]));
    expect([planFaces(m, want({ gap: 3 })).gaps, planFaces(m, want({ gap: 3 })).after, moves(m, want({ gap: 3, cols: false }))]).toEqual([
      // 위아래 사이 2와 4, 옆 사이 3 · 3 · 2 · 2
      [{ gap: 2, n: 3 }, { gap: 3, n: 2 }, { gap: 4, n: 1 }], [{ gap: 3, n: 6 }],
      // 첫 장의 줄 499와 501이 498.5와 501.5로. 둘째 장은 501과 505에서 거기로, 오른쪽 변은 1197과 1199의 가운데에서 0.5씩
      ['0: 0 0 0 -0.5', '1: 0 0 0.5 0', '2: 0 -0.5 0 -2.5', '3: 0 -0.5 -3.5 0', '4: 0.5 0 0 0'],
    ]);
  });
  it('길이가 같은 세 줄이면 이 벽에 흔한 틈의 줄에 맞춘다: 가장 낮은 것을 고르면 4로 벌어진 틈 하나에 나머지를 맞추게 된다', () => {
    // 사이 [338.5, 341.5] · [342, 344] · [338, 342]. 장과 장 사이는 모두 3이다
    const m = wallOf(...stack(1, 0, 340, 3), ...stack(2, 600, 343, 2), ...stack(3, 1200, 340, 4));
    expect([moves(m, want()), planFaces(m, want()).after]).toEqual([['2: 0 0 0 -3.5', '3: 0 0 -2.5 0', '4: 0 0 0 0.5', '5: 0 0 -0.5 0'], [{ gap: 3, n: 7 }]]);
  });
  it('고른 장의 변에 맞춘다: 바로 옆 장의 변이 더 가까워도 고른 장과 어긋난 채 두지 않는다', () => {
    // 밑의 두 장 사이 [398.5, 401.5], 위의 두 문 사이 [400, 404]. 둘째 장을 고르면 404가 401.5로, 맞은편은 틈 4를 지켜 397.5로
    const m = wallOf(face(1, [0, 398.5, 100, 800]), face(2, [401.5, 800, 100, 800]), face(3, [0, 400, 1400, 2100]), face(3, [404, 800, 1400, 2100]));
    expect(moves(m, want({ ref: 2 }))).toEqual(['2: 0 -2.5 0 0', '3: -2.5 0 0 0']);
  });
  it('줄에서의 거리로만 묶는다: 2씩 차례로 높은 넷을 이어 6 다른 것까지 한 줄로 보지 않는다. 경계에 꼭 걸린 것은 든다', () => {
    const l = [0, 2, 4, 6].map((v, k) => face(k, [600 * k, 600 * k + 597 - (k === 0 ? 0 : 1), 100, 500 + v]));
    const p = planFaces(wallOf(...l), want({ limit: 4, cols: false }));
    expect([p.near.map((x) => [x.no, +x.off[0].toFixed(3)]), moves(wallOf(...l), want({ limit: 4, cols: false }))]).toEqual([[[1, 2], [2, 4]], ['1: 0 0 0 -2', '2: 0 0 0 -4']]);
  });
  it('안 되면 까닭과 모자란 길이를 말한다: 덮는 폭, 컵과 문 끝, 통이 앞판 밖, 여러 부품으로 짠 앞판, 겹침', () => {
    const cup = { u: 24, z: 200, r: 17.5, cup: true, irons: [] };
    const two = (a: Partial<Face>, more: Partial<Want> = {}, off = 4): unknown => planFaces(wallOf(face(1, [1.5 + off, 598.5, 100, 820], a), face(2, [1.5, 598.5, 900, 1300])), want({ ref: 2, ...more })).fails.map((f) => [f.why, +f.by.toFixed(3)]);
    /** 서랍 둘([100, 500] · [503, 820])의 통의 윗면이 low와 high이고, 옆 장의 줄이 v다 */
    const tray = (low: number, high: number, v: number): unknown => planFaces(wallOf(...[0, 1].map((k) => face(1, [0, 597, k ? 503 : 100, k ? 820 : 500], { kind: 'drawer', box: { own: [], rails: [], at: [30, 567, k ? 510 : 110, k ? high : low] } })), ...stack(2, 600, v)), want({ ref: 2 })).fails.map((f) => [f.why, +f.by.toFixed(3), f.swap]);
    expect([
      // 왼쪽 변이 5.5에서 1.5로: 덮는 폭이 는다
      two({ over: [[0, 18], null, null, null] }),
      // −4에서 1.5가 아니라 −2.5에서 1.5로 줄면: 덮는 폭 18 → 16.5
      two({ over: [[0, 18], null, null, null] }, { lap: 17 }, -4),
      // 컵의 왼쪽 끝 6.5에서 문 끝까지 9 → 5
      two({ hinge: 'left', hinges: [cup] }, { cup: 5.5 }, -4), two({ hinge: 'left', hinges: [cup] }, {}, -4),
      two({ box: { own: [], rails: [], at: [0, 500, 150, 300] } }, {}, -4), tray(498, 780, 496.5), tray(480, 817, 506.5), two({ odd: 'frame' }),
    ]).toEqual([[], [['lap', 0.5]], [['cup', 0.5]], [], [['box', 1.5]],
      // 아래 통의 윗면 498에 앞판의 윗변이 495로 내려온다. 위의 통은 앞판의 아랫변과 5 올라가 윗변을 2 넘지만, 그대로 두면 안에 든다
      [['box', 3, undefined]], [['box', 2, true]], [['frame', 4]]]);
    // 넣지 않은 한계는 견주지 않았다고 말한다
    expect(planFaces(wallOf(face(1, [-2.5, 598.5, 100, 820], { over: [[0, 18], null, null, null], hinge: 'left', hinges: [cup] }), face(2, [1.5, 598.5, 900, 1300])), want({ ref: 2 })).blinds).toEqual(['lap', 'cup']);
  });
  it('넣은 것을 적고 읽는다. 읽을 수 없는 값은 버린다', () => {
    const k = { ...freshFront(), wall: 1, ref: 2, gap: 3, limit: 4, cols: false, hold: true, lap: 0, cup: 3, turn: ['-10|a'] };
    expect([readFront(JSON.parse(JSON.stringify(packFront(k)))), readFront(packFront(freshFront())), readFront({ g: -1, l: 'x', a: 1.5, t: ['', 3, 'b', 'b'] }), readFront([1])]).toEqual([k, null, { ...freshFront(), turn: ['b'] }, null]);
  });
});

// ───────────────────────── 짓기 ─────────────────────────

/**
 * 왼쪽부터 문 하나의 장 600(줄이 맞음), 서랍 둘의 장 600(사이가 3 높음), 아래 서랍 · 위 서랍의 장 600(줄의 기준).
 * 둘째 장: 아래 서랍 [102, 501.5], 위 서랍 [504.5, 818]. 셋째 장: [102, 498.5], [501.5, 818]
 */
const rails = (z: number): [number, number][] => [[-523, z], [-395, z], [-171, z]];
const rail = (name: string, x: number, z: number): Box[] => [{ name: `레일${name}왼`, lo: [x + 18, -555, z - 20], hi: [x + 30.5, -120, z + 20] }, { name: `레일${name}오른`, lo: [x + 569.5, -555, z - 20], hi: [x + 582, -120, z + 20] }];
const drawers = (k: string, x: number, v: number, more: readonly Box[] = [], pins: readonly [number, number][] = []): [string, Box[]] => {
  const [lo, hi] = [v - 1.5, v + 1.5];
  const holes = [...rails(150), ...rails(hi + 50), ...pins];
  return [`${k}장`, [...carcass(k, x, 600, [holes, holes]), ...drawer(`${k}아래`, [x + 1.5, x + 598.5, 102, lo], [x, x + 600], [125, 400]), ...drawer(`${k}위`, [x + 1.5, x + 598.5, hi, 818], [x, x + 600], [hi + 25, hi + 200], [[x + 236, hi + 40], [x + 364, hi + 40]]), ...rail(`${k}아래`, x, 150), ...rail(`${k}위`, x, hi + 50), ...more]];
};
/** 문: 아래에서 102, 위가 818이거나 815(어긋난 것) */
const doored = (k: string, x: number, top: number, more: readonly [number, number][] = []): [string, Box[]] => { const cups = [202, top - 100]; const pins = [...cups.flatMap((z): [number, number][] => [[-523, z - 16], [-523, z + 16]]), ...more]; return [`${k}장`, [...carcass(k, x, 600, [pins, []]), door(`${k}문`, [x + 1.5, x + 598.5, 102, top], 'left', cups, [[x + 550, top - 60], [x + 550, top - 188]])]]; };
let docs = 0;
interface Kit { scene: Scene; model: Model; walls: Wall[]; aparts: readonly Apart[]; name(i: number): string }
function read(groups: readonly [string, Box[]][]): Kit {
  const scene = fronted(groups);
  const list = sceneToPlates(scene, 'a.skp', scopeOf(scene)).plates as PlateList;
  const d: SkpDoc = Object.assign(createDoc('a.skp', 1, { scene } as never), { id: ++docs });
  const aparts = apartsOf(d, list);
  const t = d.tree!;
  const name = (i: number): string => t.definitionNames[t.definition[aparts[i]!.node]!]!;
  const units = groups.map(([k], n) => ({ no: n + 1, name: [k], own: aparts.flatMap((a, i) => (t.definitionNames[t.definition[a.path[0]!]!] === k ? [i] : [])) }));
  const furn = { aparts, units, idOf: (i: number) => `${i}`, facing: function* () { return 0 as const; } };
  const run = <T,>(g: Generator<unknown, T>): T => { let r = g.next(); while (!r.done) r = g.next(); return r.value; };
  const goods = aparts.flatMap((_, i) => (name(i).startsWith('레일') ? [{ name: [name(i)], own: [i] }] : []));
  const { model } = settled(run(modelOf(d, list, furn as never, goods as never)), () => '');
  return { scene, model, aparts, name, walls: run(wallsOf(model, (i) => name(i))) };
}
/** 지은 것에서 그 부품의 점의 높이(겹치는 것은 하나). 못 지었으면 까닭 */
async function build({ scene, model, walls, name }: Kit, x: Want): Promise<{ r: FaceReport; halts: string[]; z(part: string, pick?: (p: number[]) => boolean): number[] }> {
  const plan = planFaces(walls[0]!, x);
  if (plan.fails.length) throw new Error(JSON.stringify(plan.fails));
  const scope = scopeOf(scene);
  const got = await fittedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, fit: { faces: facesAsk(model, walls[0]!, plan) } } });
  const r = got.faced!;
  const halts = [...r.stops.map((s) => s.why), ...r.halts.map((h) => `${h.why} ${name(h.i)} ${h.j === undefined ? '' : name(h.j)} ${+h.by.toFixed(2)}`)];
  const now = got.made && ({ ...scene, ...got.made, meta: { ...scene.meta, ...got.made.meta } } as Scene);
  const t = now && readTree(now)!;
  const l = now ? apartsOf({ scene: now, tree: t! }, got.plates as PlateList) : [];
  return { r, halts, z: (part, pick = () => true) => { const a = l.find((q) => t!.definitionNames[t!.definition[q.node]!] === part)!; const { tris } = pieceOf({ scene: now! }, a, [0, 0, 0]); const pts = Array.from({ length: tris.length / 3 }, (_, k) => [...tris.subarray(3 * k, 3 * k + 3)]); return [...new Set(pts.filter(pick).map((p) => +p[2]!.toFixed(1)))].sort((p, q) => p - q); } };
}
const ends = (l: number[]): [number, number] => [l[0]!, l.at(-1)!];
/** 옆판 안쪽에 난 구멍들의 높이(가운데) */
const pinsOf = (l: number[]): number[] => { const out: number[][] = []; for (const v of l.slice(2).length ? l.filter((q) => q !== 100 && q !== 820) : []) { const last = out.at(-1); if (last && v - last[0]! < 6) last.push(v); else out.push([v]); } return out.map((q) => +((q[0]! + q.at(-1)!) / 2).toFixed(1)); };

describe('636차: 앞판과 거기 단 것이 함께 간다', () => {
  let kit: Kit;
  beforeAll(() => { kit = read([doored('가', 0, 815), drawers('나', 600, 503), drawers('다', 1200, 500)]); });
  it('벽 하나의 문과 서랍을 읽는다: 경첩의 컵, 통과 레일, 덮고 있는 몸통', () => {
    const [w] = kit.walls;
    expect([kit.walls.length, w!.faces.map((f) => [f.key, f.kind, f.hinge, f.hinges.length, f.box?.own.length ?? 0, f.box?.rails.length ?? 0, f.over.map((v) => (v ? +(v[1] - v[0]).toFixed(1) : 0))])]).toEqual([1, [['가문', 'door', 'left', 2, 0, 0, [18, 18, 18, 18]], ['나아래앞판', 'drawer', null, 0, 5, 2, [18, 18, 18, 0]], ['나위앞판', 'drawer', null, 0, 5, 2, [18, 18, 0, 18]], ['다아래앞판', 'drawer', null, 0, 5, 2, [18, 18, 18, 0]], ['다위앞판', 'drawer', null, 0, 5, 2, [18, 18, 0, 18]]]]);
  });
  it('줄이 3 높은 위 서랍을 내리면 통과 레일, 옆판의 레일 구멍, 손잡이와 앞널의 구멍이 함께 내려간다. 윗변이 3 낮은 문은 위의 경첩과 받침 구멍만 올라간다', async () => {
    const got = await build(kit, want({ ref: 3 }));
    expect([got.halts, got.r.worse]).toEqual([[], []]);
    expect([ends(got.z('나아래앞판')), ends(got.z('나위앞판')), ends(got.z('나위왼널')), ends(got.z('나위밑널')), ends(got.z('레일나위왼')), ends(got.z('나아래왼널')), ends(got.z('레일나아래오른'))]).toEqual([[102, 498.5], [501.5, 818], [526.5, 701.5], [528.5, 536.5], [531.5, 571.5], [125, 400], [130, 170]]);
    // 레일의 구멍: 아래 150은 그대로, 위 554.5는 551.5
    expect([pinsOf(got.z('나왼옆판')), pinsOf(got.z('나오른옆판')), pinsOf(got.z('다왼옆판'))]).toEqual([[150, 551.5], [150, 551.5], [150, 551.5]]);
    // 손잡이: 앞판의 아랫변에서 40이던 것이 그대로 40이고, 앞널의 구멍도 같은 자리다(통과 함께 3)
    expect([got.z('나위앞판').filter((v) => v > 502 && v < 817), got.z('나위앞널').filter((v) => v > 527 && v < 701)].map((l) => +((l[0]! + l.at(-1)!) / 2).toFixed(1))).toEqual([541.5, 541.5]);
    // 문: 윗변 815 → 818. 위의 컵 715 → 718과 받침 699 · 731 → 702 · 734, 아래의 것은 그대로
    expect([ends(got.z('가문')), pinsOf(got.z('가왼옆판')), got.r.drilled.map((x) => [kit.name(x.i), x.n, +x.by.toFixed(2)]).sort()]).toEqual([[102, 818], [186, 218, 702, 734], [['가왼옆판', 2, 3], ['나오른옆판', 3, -3], ['나왼옆판', 3, -3]]]);
  });
  it('레일을 철물로 세지 않은 파일에서도 통과 옆판 사이에 든 것을 레일로 보고, 그 뒤의 구멍까지 함께 옮긴다', async () => {
    const plain = (l: [string, Box[]]): [string, Box[]] => [l[0], l[1].map((b) => ({ ...b, name: b.name.replace(/^레일/, '각재') }))];
    const got = await build(read([plain(drawers('나', 0, 503)), plain(drawers('다', 600, 500))]), want({ ref: 2 }));
    expect([got.halts, ends(got.z('각재나위왼')), ends(got.z('각재나위오른')), ends(got.z('각재나아래왼')), pinsOf(got.z('나왼옆판')), pinsOf(got.z('나오른옆판'))]).toEqual([[], [531.5, 571.5], [531.5, 571.5], [130, 170], [150, 551.5], [150, 551.5]]);
  });
  it('639차: 철물로 세지 않은 작은 노브(판도 각재도 아닌 덩이)도 앞판의 손잡이다. 전에는 벽이나 가전으로 보아 앞판만 내려가고 노브가 제자리에 남았다', async () => {
    const k = read([drawers('나', 600, 503, [{ name: '나노브', lo: [888, -605, 532.5], hi: [912, -580, 556.5] }]), drawers('다', 1200, 500)]);
    const got = await build(k, want({ ref: 2 }));
    expect([k.walls[0]!.faces.map((f) => f.grips.flat().map(k.name)), got.halts, ends(got.z('나위앞판')), ends(got.z('나노브'))]).toEqual([[[], ['나노브'], [], []], [], [501.5, 818], [529.5, 553.5]]);
  });
  it('통은 몸통에 붙은 것이 아니다: 바로 위의 판에서 멀어져도 맞던 자리가 떨어졌다고 하지 않는다', async () => {
    // 위 통의 윗면 704.5에서 0.7 위에 칸막이가 있고, 통은 3 내려간다
    const got = await build(read([drawers('나', 600, 503, [{ name: '나선반', lo: [618, -550, 705.2], hi: [1182, -12, 723.2] }]), drawers('다', 1200, 500)]), want({ ref: 2 }));
    expect([got.halts, got.r.worse, got.r.drilled.length]).toEqual([[], [], 2]);
  });
  it('앞판만 다시 켜면 몸통과 통은 그대로고, 손잡이는 앞판을 따라가며 앞널의 구멍도 그 자리로 옮긴다', async () => {
    const got = await build(kit, want({ ref: 3, hold: true }));
    expect([got.halts, pinsOf(got.z('나왼옆판')), pinsOf(got.z('가왼옆판')), ends(got.z('나위왼널')), ends(got.z('나위앞판')), got.r.drilled]).toEqual([[], [150, 554.5], [186, 218, 699, 731], [529.5, 704.5], [501.5, 818], []]);
    expect(got.z('나위앞널').filter((v) => v > 530 && v < 704).map((v) => +v.toFixed(1)).filter((_, k, l) => k === 0 || k === l.length - 1)).toEqual([539, 544]);
    // 컵은 715에 그대로: 윗변에서의 거리만 100에서 103이 된다
    expect(got.z('가문', (p) => p[1]! > -562.1 && p[0]! < 60 && p[0]! > 3 && p[2]! > 600 && p[2]! < 800).filter((_, k, l) => k === 0 || k === l.length - 1)).toEqual([697.5, 732.5]);
  });
  it('옮긴 레일이 가로대에 걸리거나, 받침을 32 mm 줄 구멍에 달았거나, 구멍을 다른 앞판과 함께 쓰면 까닭을 말하고 짓지 않는다', async () => {
    // 줄이 23 높은 장을 내린다. 통의 뒤쪽에 선 가로대 [515, 533]: 통의 밑 549.5 → 526.5, 레일의 밑 554.5 → 531.5. 밑널은 통의 밑에서 2 위다
    const low = read([drawers('나', 600, 523, [{ name: '나가로대', lo: [618, -500, 515], hi: [1182, -440, 533] }]), drawers('다', 1200, 500)]);
    const row = Array.from({ length: 20 }, (_, k): [number, number] => [-523, 164 + 32 * k]);
    const grid = read([['가장', [...carcass('가', 0, 600, [row, []]), door('가문', [1.5, 598.5, 102, 815], 'left', [212, 724])]], drawers('다', 600, 500)]);
    // 칸막이 하나에 등을 맞대고 단 두 문: 뚫린 구멍을 함께 쓴다. 왼 문의 윗변만 3 낮다
    const back = [202, 715].flatMap((z) => [z - 16, z + 16]);
    const twin = read([['가장', [...carcass('가', 0, 600), { name: '가칸막이', lo: [291, -560, 118], hi: [309, -14, 802], holes: back.map((z) => ({ on: 0 as const, at: [-523, z] as [number, number], r: 2.5 })) }, door('가왼문', [1.5, 298.5, 102, 815], 'right', [202, 715]), door('가오른문', [301.5, 598.5, 102, 818], 'left', [202, 715])]], drawers('다', 600, 500)]);
    // 통의 밑(504.5 + 25)을 받치는 것을 몸통의 각재로 그렸다. 0.6 떨어져 있으면 통과 함께 가지 않는다고 하고, 꼭 닿아 있으면 통째로 몸통으로 읽히므로 앞판만 내려가지 않게 계획에서 막는다
    const held = (top: number): Kit => read([drawers('나', 600, 503, [{ name: '나받침', lo: [618, -550, 509.5], hi: [660, -130, top] }]), drawers('다', 1200, 500)]);
    const [under, stuck] = [held(528.9), held(529.5).walls[0]!];
    expect([planFaces(stuck, want({ ref: 2 })).fails.map((f) => [stuck.faces[f.f]!.key, f.why, +f.by.toFixed(3)]), planFaces(stuck, want({ ref: 2, hold: true })).fails]).toEqual([[['나위앞판', 'tray', 3]], []]);
    const { keys } = planFaces(low.walls[0]!, want({ ref: 2 })).apart[0]!;
    // 옆판 사이에 2씩 띄워 든 문: 윗변이 3 올라가면 윗판(802)에 1 걸린다
    const inset = read([['가장', [...carcass('가', 0, 600), { ...door('가문', [20, 580, 120, 800], 'left', [220, 700]), lo: [20, -560, 120], hi: [580, -542, 800] }]], ['나장', [...carcass('나', 600, 600), { ...door('나문', [620, 1180, 120, 803], 'left', [220, 700]), lo: [620, -580, 120], hi: [1180, -562, 803] }]]]);
    // 몸통의 앞 널에 뒤에서 나사로 붙인 덮는 판: 널의 구멍은 그대로이므로 판의 구멍도 그 자리다
    const screwed = read([['가장', [...carcass('가', 0, 600), door('가문', [1.5, 598.5, 102, 617], 'left', [202, 517]), { name: '가널', lo: [18, -560, 640], hi: [582, -542, 802], holes: [[100, 700], [500, 700]].map((at) => ({ on: 1 as const, at: at as [number, number], r: 2.5 })) }, { name: '가덮개', lo: [1.5, -580, 620], hi: [598.5, -560, 815], holes: [[100, 700], [500, 700]].map((at) => ({ on: 1 as const, at: at as [number, number], r: 1.5, deep: 10, hi: true })) }]], drawers('다', 600, 500)]);
    const fixed = await build(screwed, want({ ref: 2 }));
    expect([(await build(inset, want({ ref: 2 }))).halts, fixed.halts, fixed.r.worse, ends(fixed.z('가덮개')), [...new Set(fixed.z('가덮개').filter((v) => v > 650 && v < 750).map(Math.round))]]).toEqual([['bite 가문 가윗판 1'], [], [], [620, 818], [699, 700, 701, 702]]);
    const told = async (k: Kit, x: Partial<Want>): Promise<string[]> => [...new Set((await build(k, want({ ref: 2, ...x }))).halts.map((q) => q.replace(/나위.+널/, '통').replace(/레일나위.*? /, '레일 ')))].sort();
    expect([await told(under, {}), await told(under, { hold: true })]).toEqual([['left 나받침 통 -3'], []]);
    expect([await told(low, { turn: new Set(keys) }), await told(grid, {}), await told(grid, { hold: true }), await told(twin, {}), await told(twin, { hold: true })]).toEqual([['bite 레일 나가로대 1.5', 'bite 통 나가로대 4.5', 'bite 통 나가로대 6.5'], ['raster 가왼옆판  3'], [], ['both 가칸막이  3'], []]);
  });
});
