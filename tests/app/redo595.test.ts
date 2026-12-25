// @vitest-environment jsdom
/**
 * 595차: 앞 판의 파일 없이 기억한 번호와 개수만으로 새로 자를 것을 고르고(src/app/partnos.ts redoOf · recut.ts), 설계가 바뀌어 남은 부품을 새 부품의 재료로 쓴다(src/app/spares.ts · nestview.ts · labelview.ts).
 * 596차: 재료로 켠 남은 부품을 기억해 다음부터 빼는 것(partnos.ts burn · spares.ts)과, 크기가 같은 부품이 많이 바뀔 때의 셈의 양도.
 * 답은 지은 표에서 바로 낸다: 판마다 세 치수와 구멍을 알고 짓는다. 여러 판을 잇는 것과 무작위 모형은 README가 말한다. 앱에 이은 것은 tests/app/apart589.test.ts
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { EdgeView } from '../../src/app/edgeview';
import { resetEdges, saveThick } from '../../src/app/edgestore';
import { installLocalization } from '../../src/app/i18n';
import { labelTexts, LabelView, resetLabels } from '../../src/app/labelview';
import { nestCsv, NestView } from '../../src/app/nestview';
import { burn, type KeptParts, type Numbered, numbering, packParts, pinned, readParts, redoOf, redoSteps, refit } from '../../src/app/partnos';
import type { PartPrints, PlateList, PlateLoop, VersusItem } from '../../src/app/protocol';
import { type FromNumbers, recutPicks, recutSums, RecutView, type RecutKind, sparesOf } from '../../src/app/recut';
import { DEFAULT_UNITS } from '../../src/app/units';
import type { NestPlan } from '../../src/convert/nest';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { spin } from '../plateents';
import { run } from '../sizeents';
import { compared, drilled, type Drill, type Ents, type Model, painted, scene, type V } from '../versusents';
import { vffOf } from '../twowriters';

const MATS = { materials: [['Oak', 190], ['White', 240], ['Tape', 120]].map(([name, v]) => ({ name: name as string, rgb: [v, v, v] as V })) };
const H = (x: number, y: number, r = 4, depth?: number): Drill => ({ on: 'z+', at: [x, y], r, ...(depth ? { depth } : {}) });
/** mat: 넓은 면, side: 옆면의 재질 */
const wood = (size: V, holes: Drill[] = [], mat = 0, side = mat): Ents => painted(drilled(size, holes), mat, side);
type Line = readonly [name: string, ents: Ents, count: number];
/** 저마다 떨어뜨려 deg만큼 돌려 놓는다 */
const room = (l: readonly Line[], deg = 0): Model => scene(l.map(([name, ents, n], i): [string, Ents, ...number[][]] => [name, ents, ...Array.from({ length: n }, (_, k) => [...spin(deg + 7 * i), 100 * i, 100 * k, 0, 1])]), MATS, 2);
const sheet = (m: Model): { list: PlateList; prints: PartPrints; shapes: PlateLoop[][] } => {
  const s = skpToScene(vffOf(m), { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true, placements: true });
  const r = sceneToPlates(s, 'a.skp', { ...openingScope(s), plates: { label: '{0}', guess: false } });
  return { list: r.plates as PlateList, prints: r.prints!, shapes: r.shapes! };
};
const kept = (n: Numbered): KeptParts => readParts(JSON.parse(JSON.stringify(packParts(n.kept))))!;
const FIRST = new Set<RecutKind>(['cut', 'new', 'more']);
const nameOf = (l: PlateList, row: number): string => l.rows[row]!.names[0]!;
/** 고른 것과 남은 것을 이름과 개수로 */
const cutOf = (l: PlateList, items: readonly VersusItem[], kinds: ReadonlySet<RecutKind> = FIRST): Record<string, number> => Object.fromEntries([...recutPicks(items, l.rows, kinds)].map(([row, x]) => [nameOf(l, row), x.length]));

describe('595차: 기억한 번호와 개수만으로 새로 자를 것을 고른다', () => {
  const [A, B, C, D]: Ents[] = [wood([600, 300, 18]), wood([700, 320, 18]), wood([800, 340, 18]), wood([900, 360, 18])];
  it('늘어난 것은 늘어난 만큼, 새 번호는 모두, 없어지거나 줄어든 것은 남은 것이다. 뽑은 뒤와 다시 연 뒤에도 그대로이고, 다음 판은 마지막으로 뽑은 개수와 견준다', () => {
    const v1 = sheet(room([['A', A!, 4], ['B', B!, 1], ['C', C!, 2]]));
    const one = pinned(v1.list.rows, v1.prints, null, () => '', false);
    // 처음 뽑은 판에는 견줄 것이 없다
    expect(redoOf(v1.list.rows, v1.prints, run(numbering(v1.list.rows, v1.prints, [kept(one)], true))!).items.every((x) => x.what === 'same')).toBe(true);
    const v2 = sheet(room([['D', D!, 2], ['A', A!, 1], ['B', B!, 3]], 40));
    const say = (n: Numbered, l = v2): unknown[] => {
      const { items, old, made } = redoOf(l.list.rows, l.prints, n);
      return [cutOf(l.list, items), Object.fromEntries(sparesOf(items, old, FIRST).map((x) => [x.print.still[0], x.n])), made.filter((x) => x.count !== x.first).length];
    };
    const two = run(numbering(v2.list.rows, v2.prints, [kept(one)], false))!;
    const want = [{ D: 2, B: 2 }, { 600: 3, 800: 2 }, 0];
    const pin = pinned(v2.list.rows, v2.prints, two, () => '', false);
    const again = run(numbering(v2.list.rows, v2.prints, [kept(pin), kept(one)], true))!;
    expect([say(two), say(pin), say(again), say(pinned(v2.list.rows, v2.prints, again, () => '', false))]).toEqual([want, want, want, want]);
    // 뽑기만 하고 자르지 않은 것이 있으면 개수를 고친다. 고친 것은 다시 열어도 남고, 되돌리면 고친 것이 없다
    const no = (l: number): number => pin.kept.list.find((x) => x.print.still[0] === l)!.no;
    const fixed = { ...pin, kept: refit(refit(pin.kept, no(600), 0), no(700), 5) };
    const read = run(numbering(v2.list.rows, v2.prints, [kept(fixed)], true))!;
    expect([say(fixed), say(read), refit(refit(fixed.kept, no(600), 4), no(700), 1)]).toEqual([[{ D: 2, A: 1 }, { 700: 2, 800: 2 }, 2], [{ D: 2, A: 1 }, { 700: 2, 800: 2 }, 2], pin.kept]);
    // 셋째 판: 지웠던 C가 돌아왔다. 둘째 판을 뽑은 때에는 없었으므로 다시 자른다
    const v3 = sheet(room([['C', C!, 1], ['A', A!, 2], ['B', B!, 3], ['D', D!, 1]], 80));
    expect(say(run(numbering(v3.list.rows, v3.prints, [kept(fixed), kept(one)], false))!, v3)).toEqual([{ C: 1, A: 1 }, { 900: 1 }, 0]);
    // 이 앱의 앞 판이 적은 것(성한 네모도 가구도 없다)도 읽는다
    const old = JSON.parse(JSON.stringify(packParts(one.kept))) as { l: unknown[][] };
    old.l = old.l.map((x) => x.slice(0, 9));
    expect(say(run(numbering(v2.list.rows, v2.prints, [readParts(old)!], false))!)).toEqual(want);
  });
  it('596차: 재료로 켠 것은 다시 열어도 기억하고, 뽑지 않은 채 다음 판으로 넘어가면 앞 개수에서 뺀다. 뽑았으면 앞 개수는 이미 쓰는 것뿐이다', () => {
    const [v1, v2, v3] = [4, 1, 1].map((n, i) => sheet(room([['A', A!, n], ['B', B!, 1 + i]], 30 * i))) as [ReturnType<typeof sheet>, ReturnType<typeof sheet>, ReturnType<typeof sheet>];
    const next = (l: ReturnType<typeof sheet>, was: KeptParts[], own = false): Numbered => run(numbering(l.list.rows, l.prints, was, own))!;
    const left = (l: ReturnType<typeof sheet>, n: Numbered): number[] => { const { items, old } = redoOf(l.list.rows, l.prints, n); return sparesOf(items, old, FIRST).map((x) => x.n); };
    const two = next(v2, [kept(pinned(v1.list.rows, v1.prints, null, () => '', false))]);
    const no = two.kept.list.find((x) => x.count === 4)!.no;
    const cut = { ...two, kept: burn(burn(two.kept, no, 3), no, -1) };
    const pin = pinned(v2.list.rows, v2.prints, cut, () => '', false);
    expect([kept(cut).used, next(v2, [kept(cut)], true).kept.used, kept(pin).used, burn(cut.kept, no, -2).used]).toEqual([[[no, 2]], [[no, 2]], [[no, 2]], undefined]);
    expect([left(v2, cut), left(v3, next(v3, [kept(cut)])), left(v3, next(v3, [kept(pin)]))]).toEqual([[3], [1], []]);
  });
  it('596차: 크기가 같은 부품이 모두 함께 바뀌어도 돌려 포개 보는 짝은 종의 수만큼이고, 나눠 셈한다', () => {
    const N = 16;
    const all = (by: number): Model => room(Array.from({ length: N }, (_, k): Line => [`P${k}`, wood([600, 300, 18], [H(40 + 11 * k, 40 + by), H(50 + 29 * k, 200, 3)]), 1]), by);
    const [a, b] = [sheet(all(0)), sheet(all(9))];
    const n = run(numbering(b.list.rows, b.prints, [pinned(a.list.rows, a.prints, null, () => '', false).kept], false))!;
    const turned = vi.spyOn(Math, 'atan2');
    let [steps, seen] = [0, 0];
    try {
      const g = redoSteps(b.list.rows, b.prints, n);
      let r = g.next();
      for (; !r.done; r = g.next()) steps++;
      seen = turned.mock.calls.length;
      expect(r.value.items.map((x) => x.what)).toEqual(Array(N).fill('drill'));
    } finally {
      turned.mockRestore();
    }
    // 짝 하나에 네 귀마다 두 번씩
    expect([steps > N, seen <= 16 * N]).toEqual([true, true]);
  });
  it('구멍이나 옆면 재질만 달라진 것도 앞 판의 파일과 견준 뒤와 같은 갈래다. 더 뚫기만 하면 되는 앞의 부품은 남은 것이 아니다', async () => {
    const bar = (holes: Drill[]): Ents => wood([700, 60, 45], holes);
    const was: Line[] = [['더함', wood([500, 260, 18], [H(60, 50)]), 2], ['옮김', wood([520, 270, 18], [H(60, 50), H(300, 90)]), 1], ['옆면', wood([540, 280, 18]), 1], ['넓힘', wood([560, 290, 18], [H(80, 40)]), 1], ['재질', wood([580, 300, 18]), 1], ['막대', bar([H(100, 30)]), 1]];
    const now: Line[] = [['더함', wood([500, 260, 18], [H(60, 50), H(400, 200, 6)]), 3], ['옮김', wood([520, 270, 18], [H(60, 50), H(340, 90)]), 1], ['옆면', wood([540, 280, 18], [], 0, 2), 1], ['넓힘', wood([600, 290, 18], [H(80, 40)]), 1], ['재질', wood([580, 300, 18], [], 1), 1], ['막대', bar([H(100, 30), H(500, 30)]), 1]];
    const [a, b] = [sheet(room(was, 20)), sheet(room(now, 65))];
    const n = run(numbering(b.list.rows, b.prints, [pinned(a.list.rows, a.prints, null, () => '', false).kept], false))!;
    const { items, old } = redoOf(b.list.rows, b.prints, n);
    const ALL = new Set<RecutKind>([...FIRST, 'drill', 'edge']);
    const pair = await compared(room(was, 20), room(now, 65));
    const [mine, versus] = [items, pair.items].map((x) => [cutOf(b.list, x), cutOf(b.list, x, ALL), [...recutSums(x)].filter(([k]) => k === 'drill' || k === 'edge' || k === 'more').sort(), x.filter((y) => y.add).map((y) => nameOf(b.list, y.now[0]!.row)).sort()]);
    expect(mine).toEqual([{ 더함: 1, 넓힘: 1, 재질: 1 }, { 더함: 1, 옮김: 1, 옆면: 1, 넓힘: 1, 재질: 1 }, [['drill', 1], ['edge', 1], ['more', 1]], ['더함', '막대']]);
    expect(versus).toEqual(mine);
    const left = (kinds: ReadonlySet<RecutKind>): number[] => sparesOf(items, old, kinds).map((x) => x.print.still[0]!).sort();
    expect([left(FIRST), left(ALL)]).toEqual([[560, 580], [520, 540, 560, 580]]);
  });
});

describe('595차: 남은 부품을 새 부품의 재료로', () => {
  afterEach(() => {
    document.body.replaceChildren();
    localStorage.clear();
    resetEdges();
    resetLabels();
  });
  const cup = (x: number): Drill => H(x, 22.5, 17.5, 12);
  /** 문 둘의 폭을 700에서 650으로, 선반 하나를 뺐다. 옆판은 그대로다. 흰 판은 같은 재질의 새 부품이 없고, 틀은 가운데가 뚫려 있다 */
  const was: Line[] = [['문', wood([1900, 700, 18], [cup(100), cup(1800)], 0, 2), 2], ['옆판', wood([800, 500, 18]), 2], ['선반', wood([760, 480, 18]), 3], ['흰 판', wood([640, 420, 18], [], 1), 1]];
  const now: Line[] = [['문', wood([1900, 650, 18], [cup(100), cup(1800)], 0, 2), 2], ['옆판', wood([800, 500, 18]), 2], ['선반', wood([760, 480, 18]), 2], ['받침', wood([700, 300, 18]), 1]];
  const UNITS_OF: Record<string, number[]> = { 문: [1, 3], 선반: [1, 2, 3] };
  const setup = () => {
    const [a, b] = [sheet(room(was, 15)), sheet(room(now, 50))];
    const one = pinned(a.list.rows, a.prints, null, () => '', false, undefined, (row) => UNITS_OF[nameOf(a.list, row)]);
    let n = run(numbering(b.list.rows, b.prints, [kept(one)], false))!;
    b.list.rows.forEach((r, i) => (r.no = n.nos[i]!));
    const d = Object.assign(createDoc('고침.skp', 1, { scene: { meshes: [], lines: [], points: [], units: 'in' } } as never), { units: { ...DEFAULT_UNITS } }) as SkpDoc;
    const edges = new EdgeView(d);
    const box = document.body.appendChild(document.createElement('div'));
    const went: string[] = [];
    const draw = (): void => {
      box.replaceChildren();
      recut.renderNumbers(box);
      nest.render(box);
      labels.render(box);
    };
    const recut: RecutView = new RecutView(draw, () => void (went.push('배치'), draw()), () => void (went.push('이름표'), draw()), () => went.push('다시'), d.units);
    const spent = ({ no }: { no: number }): number => n.kept.used?.find((x) => x[0] === no)?.[1] ?? 0;
    const spend = (l: readonly { no: number; n: number }[]): never[] => ((n = { ...n, kept: l.reduce((k, x) => burn(k, x.no, x.n), n.kept) }), []);
    const nest: NestView = new NestView({ show: draw, track: () => undefined, owners: () => ({ units: [], owner: () => null, spent, spend, pinParts: () => void went.push('번호') }) }, d, edges, recut);
    const labels = new LabelView(d, () => false, edges, recut, () => null, () => null, () => undefined, () => nest.fromOf());
    const source = (): FromNumbers => ({ ...redoOf(b.list.rows, b.prints, n, { units: (row) => (nameOf(b.list, row) === '선반' ? [1, 3] : undefined) }), rows: b.list.rows, change: (no, count) => { n = { ...n, kept: refit(n.kept, no, count) }; recut.numbers(source()); } });
    edges.set(b.list, b.shapes);
    nest.set(b.list, b.shapes, b.prints);
    labels.set(b.list, b.shapes);
    recut.numbers(source());
    draw();
    const $ = <E extends HTMLElement = HTMLElement>(q: string): E | null => box.querySelector<E>(q);
    const all = (q: string): string[] => [...box.querySelectorAll(q)].map((x) => x.textContent!);
    const plan = (): NestPlan | null => (nest as unknown as { plan: NestPlan | null }).plan;
    const lay = async (): Promise<NestPlan> => { $<HTMLFormElement>('.nest-form')!.requestSubmit(); await vi.waitFor(() => { if (!plan()) throw new Error('앉히는 중'); }, { timeout: 2000, interval: 5 }); return plan()!; };
    const no = (name: string): number => one.kept.list[a.list.rows.findIndex((r) => r.names[0] === name)]!.no;
    const tick = (q: string): void => { const x = $<HTMLInputElement>(q)!; x.checked = !x.checked; x.dispatchEvent(new Event('change')); };
    const type = (q: string, v: string): void => { const x = $<HTMLInputElement>(q)!; x.value = v; x.dispatchEvent(new Event('input')); };
    /** 이름표를 뽑았다: 번호와 지문을 다시 적는다 */
    const pin = (): void => { n = pinned(b.list.rows, b.prints, n, () => '', false); n = { ...n, kept: kept(n) }; recut.numbers(source()); draw(); };
    return { b, box, $, all, lay, no, pin, tick, type, went, nest, recut, edges, d, draw };
  };
  it('고른 부품만 앉히고, 남은 부품은 사람이 고를 때만 쓴다. 어느 판을 켜는지와 못 쓰는 자리를 적고, 새 원판이 몇 장 줄었는지 말한다', async () => {
    const t = setup();
    const { $, all, no } = t;
    expect(all('.recut .prow')).toEqual(['달라졌거나 새로 생긴 부품3개']);
    expect($('.nest-spares')).toBe(null);
    $('.recut-go')!.click();
    expect([t.went, all('.nest .hint').filter((x) => x.startsWith('이미 뽑은 것과')).length, $<HTMLDetailsElement>('.nest-scraps')!.open]).toEqual([['배치'], 2, true]);
    // 폭의 40 mm는 경첩 자리다. 가구는 앞의 이름표에 적힌 것이고, 선반은 지금 쓰지 않는 가구 2의 것이다
    expect(all('.nest-spare .prow')).toEqual([`남은 부품 ${no('문')}번 · 가구 1, 31900 × 700 mm · 쓸 수 있는 자리 1900 × 660 mm2개`, `남은 부품 ${no('선반')}번 · 가구 2760 × 480 mm1개`]);
    expect(all('.nest-scraps .nest-left li')).toEqual([`두께와 재질이 같은 새 부품이 없음: ${no('흰 판')}`]);
    const plain = await t.lay();
    expect([plain.scraps, plain.sheets, $('.nest-dead')]).toEqual([undefined, 2, null]);
    $('.nest-spare-all')!.click();
    const plan = await t.lay();
    const names = [`남은 부품 ${no('문')}번(가구 1)에서`, `남은 부품 ${no('문')}번(가구 3)에서`, `남은 부품 ${no('선반')}번(가구 2)에서`];
    expect([plan.sheets, plan.scraps, plan.count]).toEqual([3, 3, 3]);
    expect($('.nest .cmp-status')!.textContent).toBe('남은 부품 3장과 새 원판 0장에 부품 3개 · 쓴 넓이 89 %');
    expect(all('.nest-out > .hint')).toContain('남은 부품을 써서 새 원판이 2장 줄었습니다(2장 → 0장).');
    expect(all('.nest-sheets .nest-head').map((x) => x.split(' · ').slice(0, 2).join(' · '))).toEqual(names.map((x, i) => `${i + 1}번 장 · ${x}`));
    expect([t.box.querySelectorAll('.nest-dead').length, all('.nest-sheets .hint').filter((x) => x.startsWith('쓸 수 있는'))]).toEqual([2, [0, 1].map(() => expect.stringMatching(/^쓸 수 있는 자리: 왼쪽 끝에서 0, 아래 끝에서 (0|40)부터 1900 × 660 mm$/)).concat(['쓸 수 있는 자리: 왼쪽 끝에서 0, 아래 끝에서 0부터 760 × 480 mm'] as never)]);
    // CSV의 비고와 이름표
    const from = (t.nest as unknown as { from(p: NestPlan): ReadonlyMap<never, string> }).from(plan);
    const csv = nestCsv(plan, t.b.list.rows, DEFAULT_UNITS, 'ko', 'mm', { from }).trim().split('\r\n').slice(1).map((x) => x.split(',')).filter((x) => x[1]);
    expect(csv.map((x) => x[11])).toEqual(names.map((x) => `"${x}"`));
    const of = t.nest.fromOf();
    const tags = labelTexts(t.b.list, DEFAULT_UNITS, () => false, new Set(), () => null, t.recut.picks(), null, of);
    expect(tags.map((x) => [x.name, x.nth, x.mats]).sort()).toEqual([['문', '1/2', expect.stringMatching(/^Oak · 남은 부품 \d번\(가구 [13]\)에서$/)], ['문', '2/2', expect.stringMatching(/^Oak · 남은 부품 \d번\(가구 [13]\)에서$/)], ['받침', '1/1', `Oak · ${names[2]}`]]);
    expect($('.label-show .label-mats')!.textContent).toMatch(/남은 부품/);
    // 이름표를 뽑아 번호를 다시 적어도 배치는 그대로다
    t.pin();
    expect([all('.nest-sheets .nest-head').length, all('.recut .prow')]).toEqual([3, ['달라졌거나 새로 생긴 부품3개']]);
    // 자른 뒤 옮겨 적으면 쓴 것은 다시 고를 수 없다
    $('.nest-keep')!.click();
    expect(all('.nest-spare .count')).toEqual(['모두 씀', '모두 씀']);
    // 모든 부품으로 바꾸면 남은 부품도 거둔다
    $('.recut .recut-all')!.click();
    expect([$('.nest-spares'), $('.nest-dead')]).toEqual([null, null]);
  });
  it('596차: 「이 배치로 켰습니다」를 누르면 배치는 그대로 두고 쓴 만큼 뺀다. 다음 배치는 남은 것 가운데 다음 가구의 것을 부르고, 번호마다 되돌릴 수 있다', async () => {
    const t = setup();
    const { $, all, no } = t;
    const heads = (): string[] => all('.nest-sheets .nest-head').map((x) => x.split(' · ')[1]!).filter((x) => x.startsWith('남은'));
    $('.recut-go')!.click();
    t.tick(`[data-spare="${no('문')}"]`);
    t.type(`[data-nest="spare-${no('문')}"]`, '1');
    await t.lay();
    expect([heads(), $('.nest-burnt')]).toEqual([[`남은 부품 ${no('문')}번(가구 1)에서`], null]);
    $('.nest-burn')!.click();
    // 저장하거나 인쇄하지 않았어도 배치도의 번호대로 잘랐으므로 번호를 뽑은 것으로 기억한다
    expect(t.went).toEqual(['배치', '번호']);
    expect([heads(), $('.nest-burn'), all('.nest-spare .count'), all('.nest-burnt li'), all('.nest-spare .name')[0]]).toEqual([[`남은 부품 ${no('문')}번(가구 1)에서`], null, ['1개', '1개'], [`남은 부품 ${no('문')}번 · 1개 되돌리기`], expect.stringContaining('· 가구 3')]);
    expect($('.nest-said')!.textContent).toBe('재료로 쓴 남은 부품 1장을 기억했습니다. 다음에 이 파일을 열어도 고르는 칸에 나오지 않습니다. 「남은 토막부터 쓰기」에서 되돌릴 수 있습니다.');
    t.tick(`[data-spare="${no('문')}"]`);
    (t.nest as unknown as { plan: null }).plan = null;
    await t.lay();
    expect(heads()).toEqual([`남은 부품 ${no('문')}번(가구 3)에서`]);
    // 토막을 옮겨 적은 뒤에 켰다고 해도 두 번 빼지 않는다
    $('.nest-keep')!.click();
    expect(all('.nest-spare .count')).toEqual(['모두 씀', '1개']);
    $('.nest-burn')!.click();
    expect([all('.nest-spare .count'), all('.nest-burnt li')]).toEqual([['모두 씀', '1개'], [`남은 부품 ${no('문')}번 · 2개 되돌리기`]]);
    $('.nest-unburn')!.click();
    expect([all('.nest-spare .count'), $('.nest-burnt'), !!$('.nest-burn')]).toEqual([['2개', '1개'], null, true]);
  });
  it('이미 자른 개수를 고치면 고르는 칸과 남은 부품이 따라 바뀐다. 잘못 친 칸은 알리고, 쓸 장수는 남은 만큼까지다', async () => {
    const t = setup();
    const { $, all, no } = t;
    $('.recut-labels')!.click();
    expect([t.went, $('.recut-made summary')!.textContent, $('.recut-made .nest-turn')!.textContent]).toEqual([['이름표'], '이미 자른 개수 고치기', '1 · 1900 × 700 × 18 mm']);
    t.type(`[data-made="${no('옆판')}"]`, '-1');
    expect([$('#recut-error')!.hidden, $(`[data-made="${no('옆판')}"]`)!.getAttribute('aria-invalid')]).toEqual([false, 'true']);
    t.type(`[data-made="${no('옆판')}"]`, '１');
    expect([$('#recut-error')!.hidden, $('.recut-made summary')!.textContent, all('.recut .prow'), t.went]).toEqual([true, '이미 자른 개수 고치기 · 1종 고침', ['달라졌거나 새로 생긴 부품3개', '개수가 늘어난 만큼1개'], ['이름표', '다시']]);
    t.type(`[data-made="${no('문')}"]`, '1');
    t.draw();
    expect(all('.nest-spare .count')).toEqual(['1개', '1개']);
    t.type(`[data-made="${no('문')}"]`, '4');
    t.draw();
    t.tick(`[data-spare="${no('문')}"]`);
    t.type(`[data-nest="spare-${no('문')}"]`, '5');
    $<HTMLFormElement>('.nest-form')!.requestSubmit();
    await vi.waitFor(() => expect($('#nest-error')!.textContent).toBe('1부터 남은 장수까지의 정수를 넣으세요.'), { timeout: 1000, interval: 5 });
    expect(document.activeElement).toBe($(`[data-nest="spare-${no('문')}"]`));
  });
  it('엣지로 고른 재질이 붙은 변에서는 테이프의 두께만 뺀다: 폭만 줄어든 문은 양 끝의 엣지를 둔 채 한 번 켜서 쓴다', async () => {
    saveThick(localStorage, 'Tape', 1);
    const t = setup();
    t.$('.recut-go')!.click();
    t.tick(`[data-spare="${t.no('문')}"]`);
    const plan = await t.lay();
    const sheets = plan.groups.flatMap((g) => g.sheets).filter((s) => s.scrap);
    // 재단 크기 1898 × 648이 테이프를 뺀 자리에 꼭 들고, 켜는 줄은 폭 쪽의 것뿐이다
    expect(sheets.map((s) => [s.scrap!.room!.slice(2), s.pieces.map((p) => [p.dx, p.dy]), s.cuts.every(([, y0, , y1]) => y0 === y1)])).toEqual([0, 1].map(() => [[1898, 659], [[1898, 648]], true]));
  });
  it.each(['en', 'de', 'ja', 'zh-CN'] as const)('%s: 고르는 칸과 배치, 이름표에 한국어가 남지 않는다', async (code) => {
    const back = location.pathname + location.search;
    let dispose: (() => void) | undefined;
    try {
      history.replaceState(null, '', `/opencad-skp/${code}/`);
      dispose = await installLocalization(document.body);
      const t = setup();
      t.$('.recut-go')!.click();
      t.$('.nest-spare-all')!.click();
      await t.lay();
      // 파일의 이름은 한국어 그대로다
      const own = /문|옆판|선반|받침|흰 판/g;
      await expect.poll(() => t.box.textContent!.replace(own, '').match(/[^.]{0,30}[가-힣]+/g), { interval: 5 }).toBe(null);
      expect([...t.box.querySelectorAll('[aria-label]')].map((x) => x.getAttribute('aria-label')!.replace(own, '')).filter((x) => /[가-힣]/.test(x))).toEqual([]);
      // 배치한 뒤에 화면 언어를 바꾸면 남은 부품의 이름도 그 언어다
      dispose();
      dispose = undefined;
      t.draw();
      expect(t.all('.nest-sheets .nest-head').every((x) => /남은 부품 \d번/.test(x))).toBe(true);
    } finally {
      dispose?.();
      history.replaceState(null, '', back);
    }
  });
});
