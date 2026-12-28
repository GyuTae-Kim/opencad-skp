// @vitest-environment jsdom
/**
 * 596차: 판도 각재도 아닌 것을 종류마다 · 가구마다 세는 셈(src/app/goods.ts)과 「철물 목록」(src/app/goodsview.ts). 답은 지은 표에서 바로 낸다: 무엇을 어디에 몇 개 두었는지 알고 짓는다.
 * 무작위 가구와 견준 것은 README가 말한다. 작업 묶음에 든 것은 tests/app/apart589.test.ts
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { FurnView } from '../../src/app/furnview';
import { goodsCsv, GoodsView } from '../../src/app/goodsview';
import { installLocalization } from '../../src/app/i18n';
import { Keep } from '../../src/app/keep';
import type { PlateList } from '../../src/app/protocol';
import type { Lit } from '../../src/app/worksview';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { drilled } from '../mateents';
import { I, join, MIRROR, spin, T } from '../plateents';
import { type Ents, type Model, type V, vffOf } from '../twowriters';

type Inst = NonNullable<Ents['insts']>[number];
/** 이름마다 정의 하나. 놓을 때는 자리(mm)와 아홉 수 */
class Room {
  readonly defs: NonNullable<Model['defs']> = [];
  add(name: string, ents: Ents, kind: 'component' | 'group' = 'component'): (at?: V, m?: readonly number[], more?: Partial<Inst>) => Inst {
    const def = this.defs.push({ name, kind, ents }) - 1;
    return (at = [0, 0, 0], m = I, more = {}) => ({ kind, def, m: T([...m], ...at), ...more });
  }
  group(name: string, insts: Inst[], ents: Ents = {}): ReturnType<Room['add']> {
    return this.add(name, { ...ents, insts: insts.sort((a, b) => +(a.kind === 'component') - +(b.kind === 'component')) }, 'group');
  }
  file(insts: Inst[]): Uint8Array {
    return vffOf({ materials: [{ name: '검정', rgb: [20, 20, 20] }], defs: this.defs, root: { insts: insts.sort((a, b) => +(a.kind === 'component') - +(b.kind === 'component')) }, options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]] });
  }
}
const box = (...s: V): Ents => drilled(s);
const guid = (n: number): Partial<Inst> => ({ guid: Uint8Array.from({ length: 16 }, (_, k) => (n * (2 * k + 37) + 11 * k) & 255) });
/**
 * 장 셋: 「왼장」과 그것을 거울로 놓은 것(경첩 둘을 모아 둔 묶음, 문과 함께 묶은 꼭지), 「서랍장」(레일 한 쌍을 묶음, 늘인 손잡이와 그대로인 손잡이, 검게 칠한 꼭지, 원판 발굽 넷, 묶지 않은 덩이).
 * 경첩의 컵 · 팔 · 받침과 레일의 두 철판은 저마다 판으로 읽히는 납작한 상자다. more: 경첩 하나를 더 놓은 고친 판
 */
function kitchen(more = false): Uint8Array {
  const r = new Room();
  const [side, base, back] = [r.add('옆판', box(18, 500, 720)), r.add('밑판', box(564, 500, 18)), r.add('뒤판', box(564, 6, 684))];
  const shell = (): Inst[] => [side(), side([582, 0, 0]), base([18, 0, 0]), base([18, 0, 702]), back([18, 494, 18])];
  const hinge = r.add('경첩', { insts: [r.add('컵', box(35, 35, 12))([-17, -17, 0]), r.add('팔', box(62, 16, 6))([-6, -8, 12]), r.add('받침', box(14, 40, 9))([40, -20, 16])] });
  const knob = r.add('꼭지', box(28, 28, 25));
  const pull = r.add('손잡이', { insts: [r.add('봉', box(160, 12, 12))([0, 0, 20]), r.add('다리봉', box(12, 12, 20))([10, 0, 0]), r.add('다리봉 끝', box(12, 12, 20.5))([138, 0, 0])] });
  const rail = r.add('레일', { insts: [r.add('바깥', box(450, 1.5, 45))(), r.add('안', box(450, 1.2, 35))([0, 2.5, 5])] });
  const foot = r.add('발굽', box(30, 30, 10));
  const left = r.group('왼장', [...shell(), r.group('철물', [hinge([60, -30, 100]), hinge([60, -30, 600], spin(40), { name: '윗경첩' })])(), r.group('문', [r.add('문짝', box(590, 18, 700))([5, -18, 5]), knob([500, -45, 350])])(), ...(more ? [hinge([60, -30, 350])] : [])]);
  const drawers = r.group('서랍장', [
    ...shell(), r.group('레일 한 쌍', [rail([30, 20, 200], spin(90)), rail([570, 20, 200], spin(90))])(), pull([100, -40, 300]), pull([100, -40, 500], [2, 0, 0, 0, 1, 0, 0, 0, 1]), knob([400, -40, 100], I, { mat: 0 }),
    ...[[40, 40], [530, 40], [40, 430], [530, 430]].map(([x, y]) => foot([x!, y!, -10])),
  ], join([box(28, 28, 26), [300, 200, 900]]));
  const person = r.group('사람', [r.add('몸', box(300, 200, 260))([0, 0, 400]), r.add('다리', box(100, 99, 140))([0, 0, 260]), r.add('다리', box(100, 98, 140))([200, 0, 260])]);
  return r.file([left([0, 0, 0], I, guid(1)), left([1400, 0, 0], MIRROR, guid(2)), drawers([1500, 0, 0], I, guid(3)), person([3000, 0, 0], I, guid(4))]);
}
const READ = { outline: true, extras: true, smooth: true, fine: true };
interface Got { d: SkpDoc; list: PlateList; furn: FurnView; view: GoodsView; lit: (Lit | null)[]; host: HTMLElement; ready: boolean }
/** 파일을 열어 철물 목록을 편다. n: 내용의 지문 */
async function open(file: Uint8Array, n: number, name = '부엌.skp'): Promise<Got> {
  const wide = skpToScene(file, { name, ...READ, placements: true });
  const list = sceneToPlates(wide, name, { ...openingScope(wide), plates: { label: '{0}', bar: '{0}', guess: false } }).plates as PlateList;
  const d = Object.assign(createDoc(name, n, { scene: skpToScene(file, { name, ...READ }) } as never), { id: n }) as SkpDoc;
  const lit: (Lit | null)[] = [];
  let view: GoodsView | null = null;
  const furn = new FurnView({ changed: () => view?.regroup(), show() {}, light() {}, apply: (kept) => (view?.apply(kept?.goods ?? null), 0) }, d, new Keep(Promise.resolve(new Uint8Array(32).fill(n).buffer), d, localStorage));
  furn.set(list);
  await furn.ready();
  view = new GoodsView({ track() {}, light: (x) => lit.push(x), picked() {} }, d, furn);
  view.set(list);
  const host = document.body.appendChild(document.createElement('div'));
  view.render(host);
  return { d, list, furn, view, lit, host, ready: await view.ready() };
}
const lines = (x: ParentNode, q = '.goods-row'): string[] => [...x.querySelectorAll(q)].map((b) => [...b.children].map((c) => c.textContent).join(' | '));
const boxOf = ({ host }: Got, name: string): HTMLInputElement => [...host.querySelectorAll('.furn-line')].find((x) => x.querySelector('.cmp-name')!.textContent === name)!.querySelector('input')!;
const click = (x: HTMLElement): void => x.click();

describe('596차: 판도 각재도 아닌 것을 종류마다 · 가구마다 센다', () => {
  let a: Got;
  beforeAll(async () => {
    localStorage.clear();
    a = await open(kitchen(), 1);
  });
  afterEach(() => void document.body.replaceChildren(a.host));

  it('여러 조각으로 된 철물은 바깥 묶음 하나로, 모아 두기만 한 묶음은 안의 것마다 센다. 늘이거나 달리 칠한 것은 다른 줄이고, 뒤집어 놓은 것은 수를 나눠 적는다', () => {
    expect(a.ready).toBe(true);
    const nos = (l: string[]): string => l.map((s) => a.list.rows.findIndex((r) => r.names.includes(s)) + 1).sort((x, y) => x - y).join(', ').replace(/(\d+), (\d+), (\d+)/, (s, x, _, z) => (+z - +x === 2 ? `${x}~${z}` : s)).replace(/^(\d+), (\d+)$/, (s, x, y) => (+y - +x === 1 ? `${x}~${y}` : s));
    // 크기는 묶음의 축으로: 컵의 왼쪽 끝에서 팔의 오른쪽 끝까지
    expect(lines(a.host, '.goods > .goods-list .goods-row')).toEqual([
      `경첩 | 4개 | 73 × 40 × 25 mm · 이름 윗경첩 · 뒤집어 놓은 것 2개 · 부품 ${nos(['컵', '팔', '받침'])}번으로도 셈 · 가구 1에 2개, 가구 2에 2개`,
      '꼭지 | 2개 | 28 × 28 × 25 mm · 뒤집어 놓은 것 1개 · 가구 1에 1개, 가구 2에 1개',
      `레일 | 2개 | 450 × 3.7 × 45 mm · 부품 ${nos(['바깥', '안'])}번으로도 셈 · 가구 3에 2개`,
      '꼭지 | 1개 | 28 × 28 × 25 mm · 재질 검정 · 가구 3에 1개',
      '사람 | 1개 | 300 × 200 × 400 mm · 어느 가구에도 들지 않음 1개',
      expect.stringMatching(/^손잡이 \| 1개 \| 320 × 12 × 32 mm · 부품 [\d, ~]+번으로도 셈 · 가구 3에 1개$/),
      expect.stringMatching(/^손잡이 \| 1개 \| 160 × 12 × 32 mm · 부품 [\d, ~]+번으로도 셈 · 가구 3에 1개$/),
    ]);
    // 낱개로 판인 작은 것은 접어 두고 세지 않는다. 묶지 않은 덩이는 수만 말한다
    expect([lines(a.host, '.goods-maybe .goods-row'), boxOf(a, '발굽').checked, a.host.querySelector('.goods-sum')!.textContent, a.host.querySelector('.goods')!.lastElementChild!.textContent]).toEqual([
      [`발굽 | 4개 | 30 × 30 × 10 mm · 부품 ${nos(['발굽'])}번으로도 셈 · 가구 3에 4개`], false, '철물 7종, 모두 12개', '그룹이나 구성 요소로 묶지 않은 형상 1개는 세지 않았습니다. SketchUp에서 묶어 저장하면 셉니다.',
    ]);
  });
  it('627차: 나무 조각인지 모르는 작은 것을 나무 조각으로 정하면 모르는 것에서 빠지고 다시 열어도 그대로다. 철물로 켜거나 풀면 되돌아간다', async () => {
    const b = await open(kitchen(), 7);
    const wood = ({ host }: Got): HTMLInputElement => host.querySelector<HTMLInputElement>('.goods-wood > input')!;
    const said = ({ host, view: v }: Got): unknown[] => [v.unsure().length, host.querySelector('.goods-maybe > summary')!.textContent, host.querySelector('.goods-woods')!.textContent];
    const was = said(b);
    expect(was).toEqual([4, '판이나 각재로 센 작은 것 1종, 정하지 않은 것 1종', '남은 것을 모두 나무 조각으로 정하기']);
    click(wood(b));
    const now = [0, '판이나 각재로 센 작은 것 1종, 정하지 않은 것 0종', '나무 조각으로 정한 것 모두 풀기'];
    expect([said(b), b.view.kinds.length]).toEqual([now, 7]);
    await b.furn.ready();
    const again = await open(kitchen(), 7);
    expect([said(again), wood(again).checked]).toEqual([now, true]);
    // 철물로 세면 나무 조각이 아니다. 끄면 다시 모르는 것이다
    click(boxOf(again, '발굽'));
    expect([wood(again).checked, wood(again).parentElement!.hidden]).toEqual([false, true]);
    click(boxOf(again, '발굽'));
    expect(said(again)).toEqual(was);
    click(again.host.querySelector<HTMLElement>('.goods-woods')!);
    expect(said(again)).toEqual(now);
    click(again.host.querySelector<HTMLElement>('.goods-woods')!);
    expect(said(again)).toEqual(was);
    for (const x of [b, again]) x.host.remove();
  });
  it('줄을 누르면 그 종류를 모두 강조하고 다시 누르면 푼다. 가구 번호를 고치면 가구마다의 수가 따라 바뀐다', () => {
    const row = a.host.querySelector<HTMLElement>('.goods-row')!;
    row.click();
    expect([a.lit.at(-1)!.nodes.map((n) => a.d.tree!.definitionNames[a.d.tree!.definition[n]!]), row.getAttribute('aria-pressed')]).toEqual([['경첩', '경첩', '경첩', '경첩'], 'true']);
    row.click();
    expect([a.lit.at(-1), row.getAttribute('aria-pressed')]).toEqual([null, 'false']);
    const inner = a.furn as unknown as { no: number[]; number(k: number, n: number): void };
    const at = inner.no.indexOf(2);
    inner.number(at, 1);
    expect(lines(a.host)[0]).toMatch(/· 가구 1에 4개$/);
    inner.number(at, 2);
    expect(lines(a.host)[0]).toMatch(/· 가구 1에 2개, 가구 2에 2개$/);
  });
  it('고른 것은 다시 열어도, 고친 파일에서도 그대로다. CSV와 작업 묶음의 표에는 고른 것만 들고 가구마다의 수를 더하면 모두의 수다', async () => {
    click(boxOf(a, '사람'));
    click(boxOf(a, '발굽'));
    expect([document.activeElement === document.body, a.host.querySelector('.goods-sum')!.textContent]).toEqual([true, '철물 7종, 모두 15개 · 뺀 것 1종']);
    await a.furn.ready();
    const same = await open(kitchen(), 1, '이름만 바꿈.skp');
    const next = await open(kitchen(true), 2);
    expect([same, next].map((x) => [boxOf(x, '사람').checked, boxOf(x, '발굽').checked, x.host.querySelector('.goods-sum')!.textContent])).toEqual([[false, true, '철물 7종, 모두 15개 · 뺀 것 1종'], [false, true, '철물 7종, 모두 17개 · 뺀 것 1종']]);
    expect(JSON.stringify(localStorage)).not.toMatch(/경첩|사람|발굽/);
    const unitOf = (next.view as unknown as { unitOf: Parameters<typeof goodsCsv>[3] }).unitOf;
    const rows = goodsCsv(next.view.kinds, next.list.rows, next.furn.units, unitOf, next.d.units, 'ko').trim().split('\r\n').map((x) => x.replace(/"/g, '').split(','));
    expect(rows[0]!.slice(0, 9)).toEqual(['정의', '이름', '개수', '뒤집어 놓은 개수', '가로(X)', '세로(Y)', '높이(Z)', '단위', '재질']);
    expect(rows[0]!.slice(-3)).toEqual(['가구 1 · 왼장', '가구 2 · 왼장', '가구 3 · 서랍장']);
    expect([rows[1]!.slice(0, 8), rows[1]!.slice(-3)]).toEqual([['경첩', '윗경첩', '6', '3', '73', '40', '25', 'mm'], ['3', '3', '0']]);
    expect(rows.slice(1).filter((r) => r.slice(-3).reduce((s, v) => s + Number(v), 0) !== Number(r[2]))).toEqual([]);
    const [all, one] = [next.view.pack()!, next.view.pack({ unit: next.furn.units[2]! })!];
    expect(lines(all, 'tbody tr').map((x) => x.split(' | ').slice(0, 4))).toContainEqual(['발굽', '30 × 30 × 10 mm', '4개', '가구 3에 4개']);
    expect(lines(one, 'tbody tr').map((x) => x.split(' | ').slice(0, 3).join(' '))).toEqual(['레일 450 × 3.7 × 45 mm 2개', '꼭지 28 × 28 × 25 mm 1개', '손잡이 320 × 12 × 32 mm 1개', '손잡이 160 × 12 × 32 mm 1개', '발굽 30 × 30 × 10 mm 4개']);
    // 모두 끄면 셀 것이 없다. 다시 켜면 접어 둔 것은 그대로다
    click(next.host.querySelector('.goods-all')!);
    click(next.host.querySelector('.goods-all')!);
    click(boxOf(next, '발굽'));
    expect([next.view.empty, next.view.pack(), next.host.querySelector('.goods-sum')!.textContent, next.host.querySelector<HTMLButtonElement>('.goods-csv')!.disabled]).toEqual([true, null, '세는 것이 없습니다. · 뺀 것 7종', true]);
  });
  it.each(['en', 'de', 'ja', 'zh-CN'] as const)('%s: 목록과 표에 한국어가 남지 않는다', async (code) => {
    const back = location.pathname + location.search;
    /** 파일의 이름은 옮기지 않는다 */
    const bare = (s: string): string => s.replace(/(?<=[“„「])(?:철물|레일 한 쌍|문)(?=[”“」])/g, '').replace(/몸|경첩|꼭지|레일|손잡이|발굽|사람|검정|왼장|서랍장|윗/g, '');
    let dispose: (() => void) | undefined;
    try {
      history.replaceState(null, '', `/opencad-skp/${code}/`);
      dispose = await installLocalization(document.body);
      a.view.regroup();
      await expect.poll(() => bare(a.host.textContent! + a.view.pack()!.textContent!).match(/[^.]{0,30}[가-힣]+/g), { interval: 5 }).toBe(null);
      expect([...a.host.querySelectorAll('[aria-label]')].map((x) => x.getAttribute('aria-label')!).filter((x) => /[가-힣]/.test(x))).toEqual([]);
    } finally {
      dispose?.();
      history.replaceState(null, '', back);
    }
  });
});
