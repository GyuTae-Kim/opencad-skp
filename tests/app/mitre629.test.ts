// @vitest-environment jsdom
/**
 * 629차: 45°로 나눈 두 토막을 마주 대어 원판에 앉히기(src/convert/mitre.ts · nestview.ts의 mated) — ㄷ자 상판을 두 귀에서 45°로 나눈 토막 셋(폭 600)을 2440 × 1220에. 답은 손으로 셈한 것이다
 * 두른 네모로는 1300 + 톱날 + 1300도, 1300 + 톱날 + 1700도 2440을 넘어 줄이 셋이라 원판 둘이다. 첫째와 가운데의 45° 끝을 마주 대면 1300 + 1700 − 600 + 4√2 = 2405.7이라 한 줄이고, 원판은 하나다
 */
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { resetEdges } from '../../src/app/edgestore';
import { EdgeView } from '../../src/app/edgeview';
import { NestView } from '../../src/app/nestview';
import type { MeshResult, PlateList } from '../../src/app/protocol';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { board, type P2 } from '../plateents';
import { type Model, vffOf } from '../twowriters';

/** 앞 변이 아래인 토막들: 첫째는 오른쪽 끝이, 가운데는 두 끝이, 셋째는 왼쪽 끝이 뒤로 갈수록 길다 */
const PIECES: readonly (readonly [string, P2[]])[] = [['왼쪽', [[0, 0], [700, 0], [1300, 600], [0, 600]]], ['가운데', [[600, 0], [1100, 0], [1700, 600], [0, 600]]], ['오른쪽', [[600, 0], [1300, 0], [1300, 600], [0, 600]]]];
let out: MeshResult;
let doc: SkpDoc;
beforeAll(() => {
  const defs: NonNullable<Model['defs']> = PIECES.map(([name, ring]) => ({ name, kind: 'component', ents: board(ring, 30, []) }));
  const scene = skpToScene(vffOf({ defs, root: { insts: PIECES.map((_, def) => ({ kind: 'component' as const, def, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, (def * 1000) / 25.4, 0, 1] })) }, options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]] }), { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true });
  out = sceneToPlates(scene, 'a.skp', { ...openingScope(scene), plates: { label: '{0}', bar: '{0}', guess: false } });
  doc = createDoc('a.skp', 1, { scene } as never);
});
afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); resetEdges(); document.body.replaceChildren(); });
const $ = <E extends HTMLElement = HTMLElement>(q: string): E => { const x = document.querySelector<E>(q); if (!x) throw new Error(`없음 ${q}`); return x; };
const texts = (q: string): string[] => [...document.querySelectorAll(q)].map((x) => x.textContent!.replace(/[\u2066-\u2069]/g, '').replaceAll('\u00a0', ' '));
async function laid(width: string): Promise<NestView> {
  const list = out.plates as PlateList;
  const root = document.body.appendChild(document.createElement('div'));
  const edges = new EdgeView(doc);
  edges.set(list, out.shapes);
  const nest: NestView = new NestView({ show: () => { root.replaceChildren(); nest.render(root); }, track() {} }, doc, edges);
  nest.set(list, out.shapes, out.prints ?? null);
  nest.render(root);
  for (const [k, v] of [['length', '2440'], ['width', width], ['kerf', '4'], ['trim', '0']]) { const x = $<HTMLInputElement>(`[data-nest="${k}"]`); x.value = v!; x.dispatchEvent(new Event('input', { bubbles: true })); x.dispatchEvent(new Event('change', { bubbles: true })); }
  const was = $('.nest-form');
  was.dispatchEvent(new Event('submit', { cancelable: true }));
  await vi.waitFor(() => { if ($('.nest-form') === was || document.querySelector('.nest-stop')) throw new Error('앉히는 중'); }, { interval: 1 });
  return nest;
}
it('45° 토막 둘을 반 바퀴 돌려 마주 대면 원판이 주는 때만 그렇게 앉히고, 네모 하나로 켠 다음 비스듬히 자르게 한다', async () => {
  const nest = await laid('1220');
  const plan = nest.now()!;
  const pieces = plan.groups[0]!.sheets[0]!.pieces;
  const rows = (out.plates as PlateList).rows.map((r) => r.names[0]!);
  const two = pieces.filter((p) => p.match).map((p) => [rows[p.row], p.match!.half, Math.round(p.x), p.dx]);
  // 둘 가운데 하나만 반 바퀴 돌아 있고, 두른 네모는 594.3만큼 겹친다
  expect([plan.sheets, pieces.length, two.sort((a, b) => Number(a[2]) - Number(b[2])), two[0]![1] !== two[1]![1]]).toEqual([1, 3, [['가운데', two[0]![1], 0, 1700], ['왼쪽', two[1]![1], 1106, 1300]], true]);
  const slant = plan.groups[0]!.sheets[0]!.cuts.filter(([x0, y0, x1, y1]) => Math.abs(x1 - x0) > 1 && Math.abs(y1 - y0) > 1).map((c) => c.map(Math.round));
  // 45°로 폭 600을 끝까지
  expect(slant.map(([x0, y0, x1, y1]) => [Math.abs(x1! - x0!), Math.abs(y1! - y0!)])).toEqual([[600, 600]]);
  expect(texts('.nest-pairs')).toEqual(['비스듬히 끝난 부품 1쌍을 마주 대어 앉혀 새 원판이 줄었습니다. 둘을 함께 네모로 켠 다음, 배치도의 비스듬한 줄로 잘라 나눕니다.']);
  // 켜는 차례를 짓고(막히지 않음), 짝은 한 걸음에 함께 나온다
  const when = (nest as unknown as { sequence(p: unknown, g: unknown, s: unknown, h: boolean): { plan: { stuck: unknown; when: number[] }; board: { boxes: unknown[] } } }).sequence(plan, plan.groups[0], plan.groups[0]!.sheets[0], false);
  const at = pieces.flatMap((p, i) => (p.match ? [when.plan.when[i]] : []));
  expect([when.plan.stuck, at[0] === at[1], at[0]! >= 0]).toEqual([null, true, true]);
  // 그린 모양은 네모가 아니다: 하나는 사다리꼴(점 넷), 다른 하나는 톱날만큼 떨어져 귀가 하나 더 있다(점 다섯). 셋째 토막은 네모다
  expect($('.nest-sheets svg .nest-part').getAttribute('d')!.split('z').map((x) => x.match(/L/g)?.length ?? 0).sort()).toEqual([0, 0, 3, 4]);
}, 20000);
it('마주 대어도 원판이 줄지 않으면 하던 대로 네모로 앉힌다', async () => {
  // 폭 700의 원판에는 한 줄뿐이라 셋이 저마다 한 장이고, 첫째와 가운데만 한 장이 된다. 폭 1830이면 줄이 셋이라 마주 댈 것이 없다
  const plan = (await laid('1830')).now()!;
  expect([plan.sheets, plan.groups[0]!.sheets[0]!.pieces.some((p) => p.match), document.querySelector('.nest-pairs')]).toEqual([1, false, null]);
}, 20000);
