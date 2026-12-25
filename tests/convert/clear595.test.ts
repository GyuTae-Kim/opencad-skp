/**
 * 595차: 판에서 구멍도 홈도 비스듬한 변도 없는 가장 넓은 네모(src/convert/clear.ts)와, 그것을 토막으로 써서 앉히는 배치(src/convert/nest.ts NestScrap.room).
 * 답은 지은 표에서 손으로 낸 것이다(자리는 DXF의 모양에서 본 왼쪽 아래부터라, 뒤집거나 돌려 읽어도 같은 넓이와 둘레만 견준다). 무작위 모형과 견준 것은 README가 말한다
 */
import { describe, expect, it } from 'vitest';
import type { PartClear, PlateRow } from '../../src/app/protocol';
import { type NestScrap, type NestSetup, nestLots, nestSteps } from '../../src/convert/nest';
import { nestDxfSteps } from '../../src/convert/nestdxf';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { readDxf } from '../dxfread';
import { drilled, moved, type Drill } from '../mateents';
import { faults, sawn } from '../nestcheck';
import { board, carved, type Bite, type P2, spin, T } from '../plateents';
import { run } from '../sizeents';
import { type Ents, type Model, type V, vffOf } from '../twowriters';

/** 부품마다 하나씩, 저마다 다른 각으로 놓는다 */
const clears = (list: readonly Ents[], unit = 2): Map<number, PartClear | undefined> => {
  const model = { defs: list.map((ents, i) => ({ name: `P${i}`, kind: 'component', ents })), layers: [{ name: 'Layer0' }, ...list.map((_, i) => ({ name: `t${i}` }))], root: { insts: list.map((_, def) => ({ kind: 'component', def, layer: def + 1, m: T(spin(31 * def), 2000 * def, 0, 0) })) }, options: [['UnitsOptions', [['LengthUnit', { i32: unit }]]]] } as unknown as Model;
  const scene = skpToScene(vffOf(model), { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true, placements: true });
  const r = sceneToPlates(scene, 'a.skp', { ...openingScope(scene), plates: { label: '{0}', guess: false } });
  const { rows } = r.plates as { rows: PlateRow[] };
  return new Map(rows.map((x, i) => [Number(x.tags[0]!.slice(1)), r.prints!.rows[i]!.one.clear]));
};
/** 길이와 폭, 네 변에서 떨어진 거리(왼쪽과 오른쪽, 아래와 위는 뒤집어도 같게 작은 것부터) */
const told = (c: PartClear | undefined, [L, W]: readonly number[]): number[] | null => {
  if (!c) return null;
  const [x, y, l, w] = c;
  const pair = (a: number, b: number): number[] => [a, b].sort((p, q) => p - q);
  return [l, w, ...pair(x, L! - x - l), ...pair(y, W! - y - w)].map((v) => +v.toFixed(1));
};

describe('595차: 판의 성한 네모', () => {
  it('구멍과 홈은 어느 면의 것이든 비키고, 둘레를 두른 홈의 안쪽 섬은 쓴다. 옆면 구멍은 들어간 깊이만큼 뺀다', () => {
    const S: V = [900, 400, 18];
    const cup = (x: number): Drill => ({ on: 'z+', at: [x, 22.5], r: 17.5, depth: 12 });
    const cut = (...b: Bite[]): Ents => carved(S, b);
    const list: [Ents, number[]][] = [
      [drilled(S), [900, 400, 0, 0, 0, 0]],
      // 경첩 자리 둘: 가장자리에서 40 mm
      [drilled(S, [cup(100), cup(800)]), [900, 360, 0, 0, 0, 40]],
      [drilled(S, [{ on: 'z-', at: [450, 200], r: 5, depth: 9 }]), [445, 400, 0, 455, 0, 0]],
      // 뒷면의 홈 하나, 앞면의 가로지르는 홈 하나
      [cut([0, 380, 0, 900, 386, 6], [200, 0, 12, 206, 400, 18]), [694, 380, 0, 206, 0, 20]],
      // 둘레를 두른 홈: 섬이 가장 넓다
      [cut([40, 40, 13, 860, 48, 18], [40, 352, 13, 860, 360, 18], [40, 40, 13, 48, 360, 18], [852, 40, 13, 860, 360, 18]), [804, 304, 48, 48, 48, 48]],
      [cut([300, 150, 0, 500, 250, 18]), [400, 400, 0, 500, 0, 0]],
      // 두 끝에 30 mm씩 뚫은 구멍
      [drilled(S, [{ on: 'x-', at: [200, 9], r: 4, depth: 30 }, { on: 'x+', at: [200, 9], r: 4, depth: 30 }]), [840, 400, 30, 30, 0, 0]],
    ];
    const got = clears(list.map((x) => x[0]));
    expect(list.map((_, i) => told(got.get(i), S))).toEqual(list.map((x) => x[1]));
  });
  it('비스듬한 변은 밖으로 나가지 않고, 비스듬히 자른 옆면에서는 두께의 1.2배까지 뺀다. 속이 빈 것은 모른다고 한다. 인치 모형도 mm로 적는다', () => {
    const S: V = [800, 300, 20];
    const slope: P2[] = [[0, 0], [800, 0], [700, 300], [0, 300]];
    const mitre = moved(drilled(S), ([x, y, z]) => [x > 400 ? x - (20 - z) : x, y, z]);
    const box = drilled(S);
    const hollow: Ents = { ...box, pts: [...box.pts!, ...box.pts!.map((p) => p.map((v, k) => v / 4 + (S[k]! * 0.375) / 25.4) as V)], faces: [...box.faces!, ...box.faces!.map((f) => ({ ...f, loops: f.loops.map((l) => [...l].reverse().map((v) => v + box.pts!.length)) }))] };
    const got = clears([board(slope, 20, []), mitre, hollow], 0);
    const [x, y, l, w] = got.get(0)!;
    // 비스듬한 변은 양 끝의 높이에서 곧은 변의 안쪽이다: 오른쪽 끝의 가로 자리는 높이에 따라 800에서 700까지
    const right = Math.min(...[y, y + w].flatMap((v) => [800 - v / 3, 700 + v / 3].slice(y > 0 ? 1 : 0, y > 0 ? 2 : 1)));
    expect([x, x + l <= right + 0.01, l * w > 0.99 * 700 * 300]).toEqual([0, true, true]);
    expect([told(got.get(1), S), got.get(2)]).toEqual([[776, 300, 0, 24, 0, 0], undefined]);
  });
});

const row = (l: number, w: number, count = 1): PlateRow => ({ names: [`${l}x${w}`], count, size: [l, w, 18], mats: [], edges: [], tags: [], nodes: [], holes: 0, depths: [] });
describe('595차: 성한 네모에만 앉히기', () => {
  const setup: NestSetup = { length: 2440, width: 1220, kerf: 4, trim: 10, turn: false };
  const nest = (rows: PlateRow[], ...l: NestScrap[]) => run(nestSteps(rows, setup, new Map(), new Map(), null, new Map([[nestLots(rows)[0]!.key, l]])));
  it('폭 700의 문이 650이 되면 남은 문을 한 번 켜서 쓴다: 가장자리 여유를 빼지 않고, 자르는 줄은 구멍이 있는 데까지 끝에서 끝으로 지나간다', () => {
    const door: NestScrap = { length: 2000, width: 700, count: 2, room: [0, 40, 2000, 660], part: '7' };
    const one = nest([row(2000, 650)], door);
    const [sheet] = one.groups[0]!.sheets;
    expect([one.sheets, one.scraps, sheet!.scrap!.part, sheet!.pieces.map(({ x, y, dx, dy }) => [x, y, dx, dy]), sheet!.cuts]).toEqual([1, 1, '7', [[0, 40, 2000, 650]], [[0, 36, 2000, 36], [0, 690, 2000, 690]]]);
    // 꼭 맞으면 그 끝도 켠다. 테이프뿐인 끝은 켜지 않는다
    const cuts = (room: NonNullable<NestScrap['room']>, tape?: number) => nest([row(1900, 600)], { ...door, room, ...(tape ? { tape } : {}) }).groups[0]!.sheets[0]!.cuts;
    expect([cuts([50, 50, 1900, 600]), cuts([1, 1, 1998, 600], 1)]).toEqual([[[46, 0, 46, 700], [1950, 0, 1950, 700], [50, 46, 1950, 46], [50, 650, 1950, 650]], [[0, 601, 2000, 601], [1901, 0, 1901, 601]]]);
  });
  it('이름이 다른 남은 부품은 크기가 같아도 따로 세고, 저마다 가진 장수까지만 쓴다. 겹치지 않고 성한 자리 안에 있다', () => {
    const rows = [row(600, 300, 5), row(450, 250, 6)];
    const stock: NestScrap[] = [{ length: 1300, width: 700, count: 1, room: [30, 60, 1200, 640], part: '3' }, { length: 1300, width: 700, count: 2, room: [0, 0, 1300, 420], part: '9' }];
    const plan = nest(rows, ...stock);
    const used = plan.groups[0]!.sheets.filter((s) => s.scrap);
    const wrong = used.flatMap((s) => {
      const [x, y, l, w] = s.scrap!.room!;
      const full = { length: 1300, width: 700, kerf: 4, trim: 0 };
      return [...faults(s.pieces, full), ...sawn(s.pieces, s.cuts, full), ...s.pieces.filter((p) => p.x < x || p.y < y || p.x + p.dx > x + l + 0.02 || p.y + p.dy > y + w + 0.02)];
    });
    expect([used.map((s) => s.scrap!.part).sort(), plan.count, wrong]).toEqual([['3', '9', '9'], 11, []]);
    // 드는 부품이 없으면 쓰지 않은 배치와 같다
    expect(nest(rows, { ...stock[0]!, room: [0, 0, 200, 640] })).toEqual(nest(rows));
    // DXF: 제 크기의 테두리와 쓸 수 있는 자리
    const dxf = readDxf(run(nestDxfSteps(plan, rows.map(() => []), rows.map((r) => r.size), 'mm', { names: ['a', 'b'], sheet: (n) => `s${n}` })));
    expect(['SCRAP', 'USABLE', 'SHEET'].map((n) => dxf.rings.filter((x) => x.layer === n).length)).toEqual([3, 3, plan.sheets - 3]);
  });
});
