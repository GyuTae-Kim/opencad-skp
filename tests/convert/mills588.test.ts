/**
 * 588차: 부품의 줄과 CSV에 넓은 면 구멍의 지름과 홈의 폭 — 전에는 「구멍 3개 · 홈 깊이 8, 12 mm」로만 적어, 부품 하나를 들고 일하는 사람이 어느 날을 쓸지 알 수 없었다(합계에만 있었다).
 * 답은 지은 이의 표에서 손으로 적은 것이고, 값은 가공 합계와 같은 것(PlateRow.mills)이다
 */
import { afterEach, describe, expect, it } from 'vitest';
import { resetEdges, saveEdge, saveThick } from '../../src/app/edgestore';
import { EdgeView } from '../../src/app/edgeview';
import { plainText } from '../../src/app/filetext';
import { plateDetails, platesCsv } from '../../src/app/platesview';
import type { PlateList, PlateRow } from '../../src/app/protocol';
import { DEFAULT_UNITS } from '../../src/app/units';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { box2, circle, holed, type Sink } from '../barents';
import { carving, drill, sunk } from '../carveents';
import { scene } from '../mateents';
import { carved, MIRROR, spin, T } from '../plateents';
import { type Ents, type Model, type V, vffOf } from '../twowriters';

const S: V = [600, 300, 18];
function read(m: Model): { list: PlateList; edges: EdgeView } {
  const s = skpToScene(vffOf(m), { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true });
  const r = sceneToPlates(s, 'a.skp', { ...openingScope(s), plates: { label: '{0}', bar: '{0}', guess: false } });
  const [list, edges] = [r.plates as PlateList, new EdgeView({ units: DEFAULT_UNITS } as never)];
  edges.set(list, r.shapes!);
  return { list, edges };
}
/** 첫 줄의 세부(크기와 재질은 빼고) */
const said = (m: Model): string[] => { const { list, edges } = read(m); return plateDetails(list.rows[0]!, DEFAULT_UNITS, edges.chosen, edges.cut(0)).map(plainText).filter((x) => !/^(마감|재단|재질|엣지|\d+ ×)/.test(x)); };
const dot = (on: 'z+' | 'z-', x: number, y: number, r: number, depth?: number): Sink => ({ on, ring: circle(x, y, r), ...(depth ? { depth } : {}) });
afterEach(resetEdges);

describe('588차: 부품의 줄과 CSV에 넓은 면 가공의 지름과 폭', () => {
  /** 관통 8 둘, 앞의 5 × 12 셋, 앞의 35 × 13 하나, 뒤의 35 × 13 하나, 창 100 × 50, 모퉁이 반지름 6인 자리 */
  const side = holed(S, [dot('z+', 400, 150, 4), dot('z+', 450, 150, 4), ...[50, 82, 114].map((x) => dot('z+', x, 50, 2.5, 12)), dot('z+', 200, 150, 17.5, 13), dot('z-', 300, 250, 17.5, 13), { on: 'z+', ring: box2(450, 200, 550, 250) }, { on: 'z+', ring: box2(60, 200, 120, 240, 6), depth: 5 }]);
  const front = (back: boolean): string => (back ? '(뒷면)' : '');
  /** 어느 면이 앞인지는 앱이 정한다 */
  const want = (flip: boolean): string[] => ['넓은 면 관통 구멍 2개: 지름 8 mm', ...[`넓은 면 막힌 구멍 3개: 지름 5, 깊이 12 mm${front(flip)}`, `넓은 면 막힌 구멍 1개: 지름 35, 깊이 13 mm${front(!flip)}`, `넓은 면 막힌 구멍 1개: 지름 35, 깊이 13 mm${front(flip)}`].sort(), '넓은 면 둥글지 않은 관통 구멍 1개: 길이 100, 폭 50 mm', `넓은 면 홈 1개: 길이 60, 폭 40(모퉁이 반지름 6), 깊이 5 mm${front(flip)}`];
  it('크기가 같은 것끼리 한 마디로 묶고, 뒷면의 것은 그렇다고 적는다. 놓인 자세와 거울에 상관없이 같다', () => {
    for (const at of [T(spin(0)), T([-0.6, 0.8, 0, 0.8, 0.6, 0, 0, 0, -1], 900, 20, 40), T(MIRROR, 1500)]) {
      const got = said(scene([['옆판', side, at]]));
      expect([false, true].map((flip) => [...want(flip)].sort())).toContainEqual([...got].sort());
      // 둥근 것이 먼저, 그 가운데서 뚫린 것이 먼저
      expect(got.map((x) => /관통|막힌|홈/.exec(x)![0])).toEqual(['관통', '막힌', '막힌', '막힌', '관통', '홈']);
    }
  });
  it('서로 이어진 홈은 저마다, 네모나지 않은 자리는 두른 네모로', () => {
    const joined = carved(S, [[-1, 280, 10, 601, 289, 19], [100, -1, 10, 118, 285, 19]]);
    expect(said(scene([['P', joined, T(spin(30))]]))).toEqual(['넓은 면 홈 1개: 길이 600, 폭 9, 깊이 8 mm(이어짐)', '넓은 면 홈 1개: 길이 284.5, 폭 18, 깊이 8 mm(이어짐)']);
    const odd = carved(S, [[100, 100, 10, 180, 160, 19], [140, 130, 10, 240, 200, 19]]);
    expect(said(scene([['P', odd, T(spin(30))]]))).toEqual(['넓은 면 네모나지 않은 홈 1개: 두른 네모의 길이 140, 폭 100, 깊이 8 mm']);
  });
  it('접시 자리에 이어진 구멍의 지름도 적고, 끝이 뾰족한 구멍은 전처럼 하나로만 적는다', () => {
    const e = carving(S, [{ on: 'top', at: [100, 100], prof: sunk(5, 2.5, 90, 18), through: true }, { on: 'top', at: [200, 100], prof: drill(4, 10, 118) }]);
    expect(said(scene([['P', e, T(spin(0))]]))).toEqual(['넓은 면 관통 구멍 1개: 지름 5 mm', '끝이 뾰족한 구멍 1개: 지름 8, 깊이 10(곧은 데까지, 뾰족한 끝까지는 12.4, 끝의 각 118°) mm', '접시 자리 1개: 입구 지름 10, 구멍 지름 5, 깊이 2.5 mm, 각 90°']);
  });
  it('크기를 적지 못한 구멍과 홈은 전처럼 개수와 깊이가 남는다', () => {
    const plate = (o: Partial<PlateRow>): PlateRow => ({ names: ['P'], count: 1, size: S, mats: [], edges: [], tags: [], nodes: [0], holes: 0, depths: [], ...o });
    const texts = (o: Partial<PlateRow>): string[] => plateDetails(plate(o), DEFAULT_UNITS).map(plainText).slice(1);
    expect(texts({ holes: 2, depths: [8, 12.7] })).toEqual(['구멍 2개', '홈 깊이 8, 12.7 mm']);
    expect(texts({ holes: 2, depths: [8, 12.7], mills: [{ kind: 'hole', d: 5, depth: 18, on: 1 }, { kind: 'pocket', d: 8, depth: 8, on: 2 }] })).toEqual(['구멍 1개', '홈 깊이 12.7 mm', '넓은 면 관통 구멍 1개: 지름 5 mm', '넓은 면 막힌 구멍 1개: 지름 8, 깊이 8 mm']);
  });
  it('곧게 판 갈래가 많아도 전에 보이던 접시 자리와 V홈은 그대로 보인다. 여섯을 넘은 갈래만 수로 적는다', () => {
    const mills: PlateRow['mills'] = Array.from({ length: 8 }, (_, k) => ({ kind: 'pocket' as const, d: 5 + k, depth: 10, on: 0 }));
    const r: PlateRow = { names: ['P'], count: 1, size: S, mats: [], edges: [], tags: [], nodes: [0], holes: 0, depths: [10], mills, carves: [{ kind: 'sink', depth: 3, d: 10, hole: 4, angle: 90 }, { kind: 'groove', depth: 5, len: 300, wide: 10, shape: { form: 'vee', foot: 0, angle: 90 } }] };
    const got = plateDetails(r, DEFAULT_UNITS).map(plainText);
    expect([got.length, ...got.slice(6)]).toEqual([10, '넓은 면 막힌 구멍 1개: 지름 10, 깊이 10 mm', '접시 자리 1개: 입구 지름 10, 구멍 지름 4, 깊이 3 mm, 각 90°', '넓은 면 홈 1개: 길이 300, 폭 10(V홈, 각 90°), 깊이 5 mm', '넓은 면 가공 2갈래 더']);
  });
  /** 왼쪽과 아래쪽 변에 테이프 */
  const taped = (e: Ents): Ents => ({ ...e, faces: e.faces!.map((x) => (([0, 1] as const).some((k) => x.loops[0]!.every((v) => Math.abs(e.pts![v]![k]) < 1e-9)) ? { ...x, mat: 0 } : x)) });
  const TAPE = { materials: [{ name: 'Tape', rgb: [1, 1, 1] as V }] };
  const grooved = taped(carved(S, [[-1, 200, 10, 150, 218, 19], [-1, 280, 10, 601, 289, 19], [400, 50, 12, 440, 90, 19]]));
  it('테이프를 붙일 변까지 트인 홈은 재단한 판에서의 길이도 괄호에 적고, 달라지지 않는 것에는 아무 말도 붙이지 않는다', () => {
    saveEdge(null, 'Tape', true);
    saveThick(null, 'Tape', 2);
    expect(said(scene([['P', grooved, T(spin(12))]], TAPE)).filter((x) => x.startsWith('넓은'))).toEqual([
      '넓은 면 홈 1개: 길이 600, 폭 9, 깊이 8 mm(재단한 판에서는 홈 길이 598)',
      '넓은 면 홈 1개: 길이 150, 폭 18, 깊이 8 mm(재단한 판에서는 홈 길이 148)',
      '넓은 면 홈 1개: 길이 40, 폭 40, 깊이 6 mm',
    ]);
  });
  it('CSV: 「넓은 면 가공」 칸에 같은 글, 두께를 넣었으면 마감과 재단 두 칸. 넓은 면을 파지 않은 부품은 빈 칸', () => {
    const m = scene([['P', grooved, T(spin(12))], ['민판', carved([500, 200, 18], []), T(spin(0), 0, 900)]], TAPE);
    /** 줄마다, 이름이 들어맞는 칸들 */
    const cells = (name: RegExp): string[][] => {
      const { list, edges } = read(m);
      const [head, ...rows] = platesCsv(list, DEFAULT_UNITS, 'ko', edges.chosen, edges).slice(1).trimEnd().split('\r\n').map((l) => l.match(/"(?:[^"]|"")*"|[^,]+|(?<=,)(?=,|$)/g)!.map((x) => x.replace(/^"|"$/g, '')));
      return [head!, ...rows].map((l) => l.filter((_, k) => name.test(head![k]!)));
    };
    const line = (a: number, b: number): string => `넓은 면 홈 1개: 길이 ${a}, 폭 9, 깊이 8 mm · 넓은 면 홈 1개: 길이 ${b}, 폭 18, 깊이 8 mm · 넓은 면 홈 1개: 길이 40, 폭 40, 깊이 6 mm`;
    expect(cells(/^넓은 면 가공/)).toEqual([['넓은 면 가공'], [line(600, 150)], ['']]);
    saveEdge(null, 'Tape', true);
    saveThick(null, 'Tape', 2);
    expect(cells(/^넓은 면 가공/).slice(0, 3)).toEqual([['넓은 면 가공(마감)', '넓은 면 가공(재단)'], [line(600, 150), line(598, 148)], ['', '']]);
  });
});
