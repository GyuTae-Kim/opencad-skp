// @vitest-environment jsdom
/**
 * 586차: 「가공 합계」의 화면(src/app/worksview.ts) — 합계에 들지 않은 것이 맨 위, 앞 판과 견줘 고른 부품만의 개수, 많은 줄의 더 보기, 네 언어. 크기와 더하기는 tests/convert/mills586.test.ts, 단추는 platesview563 시험이 본다
 * 587차: 줄을 누르면 강조할 부품들을 넘기고 다시 누르면 푼다(3D 보기의 강조는 platesview563 시험이 본다)
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetEdges, saveEdge, saveThick } from '../../src/app/edgestore';
import { EdgeView } from '../../src/app/edgeview';
import { installLocalization, mixText } from '../../src/app/i18n';
import type { PlateLoop, PlateList, PlateRow } from '../../src/app/protocol';
import type { Picks } from '../../src/app/recut';
import { DEFAULT_UNITS } from '../../src/app/units';
import { WorksView } from '../../src/app/worksview';
import { sumsCsv, workSums } from '../../src/app/worksum';

const plate = (o: Partial<PlateRow>): PlateRow => ({ names: ['P'], count: 1, size: [600, 300, 18], mats: [], edges: [], tags: [], nodes: [0], holes: 0, depths: [], ...o });
/** 지은 목록: 줄마다 600 × 300 네모와, 뚫린 네모 100 × 50 하나 */
const OUT: PlateLoop[] = [[[0, 0], [600, 300], 'OUTLINE'] as const, [[100, 100], [200, 150], 'HOLES'] as const].map(([[x0, y0], [x1, y1], layer]) => {
  const p: [number, number][] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  return { layer, segs: p.map((a, k) => ({ kind: 'line' as const, a, b: p[(k + 1) % 4]! })) };
});
const HOLE = { kind: 'hole', len: 100, wide: 50, depth: 18, on: 1 } as const;
const listOf = (rows: PlateRow[], other: PlateList['other'] = []): PlateList => ({ rows, other, rough: 0, guessed: 0, size: [0, 0], unit: 'mm' });
function show(list: PlateList, picks: Picks | null = null, name = 'a.skp') {
  const d = { units: DEFAULT_UNITS, name } as never;
  const edges = new EdgeView(d);
  edges.set(list, list.rows.map(() => OUT));
  const [track, light] = [vi.fn(), vi.fn()];
  const view = new WorksView({ track, light }, d, edges, { picks: () => picks, notice: () => [] } as never);
  view.set(list);
  const box = document.body.appendChild(document.createElement('div'));
  view.render(box);
  const rows = (): HTMLButtonElement[] => [...box.querySelectorAll<HTMLButtonElement>('button.sum-row')];
  /** 누른 채인 줄 */
  const on = (): number[] => rows().flatMap((b, i) => (b.getAttribute('aria-pressed') === 'true' ? [i] : []));
  return { box, edges, track, light, view, rows, on, texts: (q: string): string[] => [...box.querySelectorAll(q)].map((x) => x.textContent!) };
}
afterEach(() => { resetEdges(); document.body.replaceChildren(); });

describe('586차 합계 묶음의 화면', () => {
  it('더하지 못한 것이 첫 제목이고, 줄마다 규격 · 길이의 합 · 부품 번호 · 개수', () => {
    const groove = { kind: 'pocket', len: 200, wide: 9, depth: 8, on: 0 } as const;
    const s = show(listOf([plate({ count: 3, mills: [HOLE, groove, { kind: 'pocket', d: 5, depth: 12, on: 0 }] }), plate({ count: 2, side: true, mills: [HOLE, { ...groove, wide: 9.04, len: 300 }] })], [{ why: 'curved', count: 4, nodes: [] }, { why: 'void', count: 9, nodes: [] }]));
    expect(s.texts('.cmp-status')).toEqual(['부품 2종 5개의 가공을 더했습니다.']);
    expect(s.texts('h4')).toEqual(['합계에 들지 않았거나 따로 볼 것', '넓은 면의 막힌 구멍', '넓은 면의 홈', '윤곽을 도는 길이']);
    // 막힌 빈 데의 벽(void)은 부품의 일부라 세지 않는다
    expect(s.texts('li')).toEqual([
      '크기를 읽지 못한 구멍이나 홈이 있음부품 2개부품 번호 2',
      '판이나 각재가 아니어서 부품 목록에 없는 것부품 4개',
      '지름 5, 깊이 12 mm3개부품 번호 1',
      '폭 9, 깊이 8 mm5개길이의 합 1200 mm · 부품 번호 1~2',
      '바깥 윤곽, 두께 18 mm5개길이의 합 9000 mm · 부품 번호 1~2',
      '둥글지 않은 관통 구멍의 둘레, 두께 18 mm5개길이의 합 1500 mm · 부품 번호 1~2',
    ]);
  });
  it('앞 판과 견줘 고른 부품만 쓰는 중이면 그 개수로. 고르지 않은 부품의 까닭은 말하지 않는다', () => {
    const list = listOf([plate({ count: 3, mills: [{ kind: 'pocket', d: 5, depth: 12, on: 0 }] }), plate({ count: 2, tilt: true })]);
    const s = show(list, new Map([[0, [1, 2]]]));
    expect([s.texts('.cmp-status'), s.texts('h4'), s.texts('li')[0]]).toEqual([['부품 1종 2개의 가공을 더했습니다.'], ['넓은 면의 막힌 구멍', '윤곽을 도는 길이'], '지름 5, 깊이 12 mm2개부품 번호 1']);
  });
  it('갈래의 줄이 많으면 쉰 줄씩 끝까지 보고, 부품 번호가 많이 흩어졌으면 수로 줄인다', () => {
    const rows = Array.from({ length: 31 }, (_, i) => plate({ mills: i % 2 ? [] : Array.from({ length: i ? 1 : 60 }, (_, k) => ({ kind: 'pocket' as const, d: 5 + k, depth: 10, on: 0 })) }));
    const s = show(listOf(rows));
    const list = (): number => s.box.querySelector('ul')!.children.length;
    expect([list(), s.texts('.more-btn'), s.texts('li')[0]]).toEqual([50, ['… 10개 더 보기'], '지름 5, 깊이 10 mm16개부품 번호 1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23 외 4종']);
    s.box.querySelector<HTMLButtonElement>('.more-btn')!.click();
    expect([list(), s.texts('.more-btn')]).toEqual([60, []]);
  });
  it('587차: 줄을 누르면 그 줄에 든 부품을 모두 넘기고, 다시 누르면 푼다. 한 번에 한 줄만 눌려 있다', () => {
    const bit = (node: number) => ({ node, tris: new Uint32Array([0, node, 1]) });
    const [b7, b8, b9] = [bit(7), bit(8), bit(9)];
    const drilled: PlateRow['mills'] = [{ kind: 'pocket', d: 5, depth: 12, on: 0 }];
    const s = show(listOf(
      [plate({ count: 3, nodes: [1, 2], bits: [b7], mills: drilled }), plate({ count: 1, nodes: [3], side: true, mills: drilled }), plate({ count: 1, nodes: [4] })],
      [{ why: 'curved', count: 2, nodes: [5], bits: [b8] }, { why: 'void', count: 1, nodes: [], bits: [b9] }, { why: 'open', count: 1, nodes: [6] }],
    ));
    expect([s.rows().map((b) => b.querySelector('.cmp-name')!.textContent), s.on()]).toEqual([['크기를 읽지 못한 구멍이나 홈이 있음', '판이나 각재가 아니어서 부품 목록에 없는 것', '지름 5, 깊이 12 mm', '바깥 윤곽, 두께 18 mm'], []]);
    const press = (k: number): unknown[] => { s.rows()[k]!.click(); return [s.light.mock.lastCall![0], s.on()]; };
    expect(press(2)).toEqual([{ nodes: [1, 2, 3], bits: [b7] }, [2]]);
    // 합계에 들지 않은 것: 부품이 있는 까닭과, 부품 목록에 없는 것(막힌 빈 데의 벽은 부품의 일부라 뺀다)
    expect(press(0)).toEqual([{ nodes: [3] }, [0]]);
    expect(press(1)).toEqual([{ nodes: [5, 6], bits: [b8] }, [1]]);
    expect(press(1)).toEqual([null, []]);
    expect(s.light).toHaveBeenCalledTimes(4);
  });
  it('587차: 고른 부품만 쓰는 중이면 고른 것만 넘기고, 「더 보기」로 이어 그린 줄도 누를 수 있다', () => {
    const mills: PlateRow['mills'] = Array.from({ length: 60 }, (_, k) => ({ kind: 'pocket' as const, d: 5 + k, depth: 10, on: 0 }));
    const s = show(listOf([plate({ count: 4, nodes: [11, 12, 13], bits: [{ node: 14, tris: new Uint32Array([0, 0, 1]) }], mills }), plate({ nodes: [15], mills })]), new Map([[0, [1, 3]]]));
    s.box.querySelector<HTMLButtonElement>('.more-btn')!.click();
    s.rows()[55]!.click();
    expect([s.light.mock.lastCall![0], s.on()]).toEqual([{ nodes: [12], bits: [expect.objectContaining({ node: 14 })] }, [55]]);
  });
  it('587차: 다시 그려도 같은 규격의 줄이 눌려 있고, 그 줄이 없어지거나 든 부품이 달라지면 안다', () => {
    const rims: PlateRow['rims'] = [{ mat: 'Tape', len: 300, all: 300, spans: [{ side: 0, edge: 300, len: 300, on: [3, 0, 1], segs: [] }] }];
    const groove = { kind: 'pocket', len: 600, wide: 9, depth: 8, on: 0 } as const;
    const list = listOf([plate({ nodes: [1], mills: [groove, { kind: 'pocket', d: 5, depth: 12, on: 0 }] }), plate({ nodes: [2], mills: [{ ...groove, wide: 9.3 }], rims })]);
    const s = show(list);
    /** 엣지로 고르거나 뺀 것을 다시 읽는다 */
    const taped = (on: boolean): void => { saveEdge(null, 'Tape', on); s.edges.set(list, list.rows.map(() => OUT)); };
    expect(s.view.stale()).toBe(false);
    const at = (name: string): number => s.texts('button.sum-row .cmp-name').indexOf(name);
    const again = (): number[] => { s.box.replaceChildren(); s.view.render(s.box); return s.on(); };
    s.rows()[at('폭 9.3, 깊이 8 mm')]!.click();
    expect([s.view.stale(), again()]).toEqual([false, [at('폭 9.3, 깊이 8 mm')]]);
    // 엣지로 고르면 줄이 더 생겨도 누른 줄은 그대로다
    taped(true);
    expect([s.view.stale(), again()]).toEqual([false, [at('폭 9.3, 깊이 8 mm')]]);
    s.rows()[at('Tape')]!.click();
    expect(s.light.mock.lastCall![0]).toEqual({ nodes: [2] });
    // 엣지에서 빼면 그 줄이 없어진다
    taped(false);
    expect(s.view.stale()).toBe(true);
    s.view.clear();
    expect([s.view.stale(), again()]).toEqual([false, []]);
  });
  it('CSV를 받으면 파일 이름을 알린다', () => {
    const url = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:a'), off = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    try {
      const s = show(listOf([plate({})]), null, '주방.skp');
      s.box.querySelector<HTMLButtonElement>('.sums-csv')!.click();
      expect([s.texts('.nest-said'), s.track.mock.calls, click.mock.calls.length]).toEqual([['주방-machining.csv'], [['csv']], 1]);
    } finally {
      for (const x of [url, off, click]) x.mockRestore();
    }
  });
  it.each(['en', 'de', 'ja', 'zh-CN'])('%s 화면과 CSV에 한국어가 남지 않는다', async (code) => {
    const shape = { form: 'vee', foot: 0, angle: 90 } as const;
    const on: [number, number] = [0, -1];
    const side = { side: 0, edge: 300, at: 50, z: 9, on } as const;
    const works: PlateRow['works'] = [
      { face: 4, kind: 'hole', at: [1, 1], d: 8, depth: 40, through: true }, { face: 4, kind: 'slot', at: [1, 1], len: 200, wide: 8, depth: 10, round: 'end' }, { face: 4, kind: 'slot', at: [1, 1], len: 40, wide: 50, depth: 20, full: true },
      { face: 0, kind: 'tenon', at: [1, 1], len: 30, wide: 30, thick: 20 }, { face: 0, kind: 'miter', at: [0, 0], angle: 45, short: 2 }, { face: 4, kind: 'shape', at: [0, 0] }, { face: 4, kind: 'odd', at: [1, 1], len: 40, wide: 50, depth: 20 },
    ];
    const rows = [
      plate({
        count: 2, side: true, tilt: true, slope: true, cavity: true,
        mills: [HOLE, { kind: 'hole', d: 8, depth: 18, on: 1 }, { kind: 'pocket', d: 5, depth: 12, on: 0 }, { kind: 'pocket', len: 200, wide: 9, depth: 8, round: 2, on: 0 }, { kind: 'pocket', len: 60, wide: 40, depth: 8, corner: { r: 5 }, on: 0 }, { kind: 'pocket', len: 60, wide: 40, depth: 8, odd: true, on: 0 }, { kind: 'pocket', len: 600, wide: 289, depth: 8, odd: true, runs: [{ len: 600, wide: 9 }, { len: 284.5, wide: 18 }], on: 0 }],
        carves: [{ kind: 'sink', depth: 3, d: 10, hole: 4, angle: 90 }, { kind: 'groove', depth: 17.5, len: 300, wide: 35, shape: { ...shape, fold: 0.5 } }],
        bores: [{ ...side, d: 8, depth: 30, tip: { depth: 32, angle: 118 } }], slots: [{ ...side, len: 200, wide: 4, depth: 15, round: 'floor' }, { ...side, len: 20, wide: 10, depth: 25 }],
        // 변의 일부에만 있어 재단 크기를 셈하지 못한다
        rims: [{ mat: 'Tape', len: 100, all: 200, inner: 40, spans: [{ side: 3, edge: 600, len: 100, on: [0, 0, 0.2], segs: [] }] }],
      }),
      ...Array.from({ length: 27 }, (_, i) => plate(i % 2 ? {} : { mills: [{ kind: 'pocket' as const, d: 5, depth: 12, on: 0 }] })), plate({ bar: true, slope: true, size: [800, 50, 40], works }),
    ];
    const [root, was] = [document.body.appendChild(document.createElement('div')), location.pathname];
    let dispose: (() => void) | undefined;
    try {
      history.replaceState(null, '', `/opencad-skp/${code}/`);
      dispose = await installLocalization(root);
      const list = listOf(rows, [{ why: 'curved', count: 4, nodes: [] }]);
      const none = show(list);
      saveEdge(null, 'Tape', true);
      saveThick(null, 'Tape', 1);
      const s = show(list);
      const sums = workSums(list, s.edges, null);
      // 갈래와 까닭이 빠짐없이 들었나(테이프에만 있는 것 · 낱개마다 다른 엣지 · 끝에 걸린 것은 아래에서 따로)
      expect([sums.groups.length, sums.missing.length]).toEqual([16, 9]);
      root.append(none.box, s.box);
      const left = (): string[] => [...root.querySelectorAll('*')].flatMap((x) => [...x.childNodes].filter((c) => c.nodeType === 3).map((c) => c.nodeValue!)).filter((x) => /[가-힣]/.test(x));
      await vi.waitFor(() => expect(left()).toEqual([]), { interval: 5 });
      expect(sumsCsv(sums, DEFAULT_UNITS, code)).not.toMatch(/[가-힣]/);
      const more = ['엣지가 낱개마다 다른 부품: 하나의 길이로 곱함', '재단한 판의 끝에 걸려 크기를 적지 않은 구멍·홈', '테이프에만 있어 재단한 판에는 없는 구멍·홈'].map((x) => mixText([x]));
      expect(more.filter((x) => /[가-힣]/.test(x))).toEqual([]);
    } finally {
      dispose?.();
      history.replaceState(null, '', was);
    }
  });
});
