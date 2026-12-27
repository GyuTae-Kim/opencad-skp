// @vitest-environment jsdom
/**
 * 598차: 설계가 바뀌어 남은 각재를 새 각재의 원재로 쓴다(src/app/barview.ts · spares.ts · src/convert/lengths.ts). 단면이 통째로 성한 가장 긴 데는 src/convert/clear.ts barClearOf가 낸다.
 * 답은 지은 표에서 손으로 낸 것이다. 돌리고 뒤집고 면을 나눈 무작위 각재와 견준 것은 README가 말한다
 */
import { afterEach, describe, expect, it } from 'vitest';
import { barsCsv, BarView, resetBars } from '../../src/app/barview';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { installLocalization } from '../../src/app/i18n';
import { burn, type KeptParts, type Numbered, numbering, packParts, pinned, readParts, redoOf } from '../../src/app/partnos';
import type { PartPrints, PlateList } from '../../src/app/protocol';
import { RecutView } from '../../src/app/recut';
import { boardsFor, fitsOf } from '../../src/app/remakejob';
import { DEFAULT_UNITS } from '../../src/app/units';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { spin } from '../plateents';
import { run } from '../sizeents';
import { drilled, type Drill, type Ents, type Model, moved, painted, scene, type V } from '../versusents';
import { vffOf } from '../twowriters';

const MATS = { materials: [['Oak', 190], ['White', 240]].map(([name, v]) => ({ name: name as string, rgb: [v, v, v] as V })) };
type Line = readonly [name: string, ents: Ents, count: number];
const hole = (x: number, y = 22.5, depth = 30): Drill => ({ on: 'z+', at: [x, y], r: 5, depth });
const wood = (size: V, holes: Drill[] = [], mat = 0): Ents => painted(drilled(size, holes), mat);
const room = (l: readonly Line[], deg: number): Model => scene(l.map(([name, ents, n], i): [string, Ents, ...number[][]] => [name, ents, ...Array.from({ length: n }, (_, k) => [...spin(deg + 7 * i), 100 * i, 100 * k, 0, 1])]), MATS, 2);
const sheet = (m: Model): { list: PlateList; prints: PartPrints } => {
  const s = skpToScene(vffOf(m), { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true, placements: true });
  const r = sceneToPlates(s, 'a.skp', { ...openingScope(s), plates: { label: '{0}', guess: false } });
  return { list: r.plates as PlateList, prints: r.prints! };
};
const kept = (n: Numbered): KeptParts => readParts(JSON.parse(JSON.stringify(packParts(n.kept))))!;
const nameOf = (l: PlateList, row: number): string => l.rows[row]!.names[0]!;

describe('598차: 남은 각재를 원재로', () => {
  afterEach(() => {
    document.body.replaceChildren();
    localStorage.clear();
    resetBars();
  });
  /** 45°로 자른 오른쪽 끝: 두께 쪽으로 기울어 45 mm만큼 짧아진다 */
  const mitred = moved(wood([700, 60, 45]), ([x, y, z]) => [x > 699 ? x - z : x, y, z]);
  /**
   * 다리 720 넷(왼쪽 끝에서 95~105에 구멍)이 600 넷으로, 보 1100 둘이 하나로, 빗장(한 끝 45°)과 흰 다리는 없어졌다. 쪽대 500 둘이 새로 생겼다.
   * 다리의 성한 데는 105부터 615, 빗장은 655. 흰 다리는 같은 재질의 새 각재가 없고, 홈대는 구멍이 줄지어 성한 데가 모두 짧다
   */
  const was: Line[] = [['다리', wood([720, 45, 45], [hole(100)]), 4], ['보', wood([1100, 60, 45]), 2], ['빗장', mitred, 1], ['흰 다리', wood([500, 45, 45], [], 1), 1]];
  const now: Line[] = [['다리', wood([600, 45, 45]), 4], ['보', wood([1100, 60, 45]), 1], ['쪽대', wood([500, 60, 45]), 2]];
  const setup = () => {
    const [a, b] = [sheet(room(was, 15)), sheet(room(now, 50))];
    const one = pinned(a.list.rows, a.prints, null, () => '', false, undefined, (row) => (nameOf(a.list, row) === '다리' ? [1, 1, 2, 2] : undefined), true);
    let n = run(numbering(b.list.rows, b.prints, [kept(one)], false))!;
    b.list.rows.forEach((r, i) => (r.no = n.nos[i]!));
    const d = Object.assign(createDoc('고침.skp', 1, { scene: { meshes: [], lines: [], points: [], units: 'in' } } as never), { units: { ...DEFAULT_UNITS } }) as SkpDoc;
    const box = document.body.appendChild(document.createElement('div'));
    const went: string[] = [];
    const draw = (): void => {
      box.replaceChildren();
      bars.render(box);
    };
    const recut: RecutView = new RecutView(draw, draw, draw, draw, d.units);
    const spent = ({ no }: { no: number }): number => n.kept.used?.find((x) => x[0] === no)?.[1] ?? 0;
    const spend = (l: readonly { no: number; n: number }[]): never[] => ((n = { ...n, kept: l.reduce((k, x) => burn(k, x.no, x.n), n.kept) }), []);
    const bars: BarView = new BarView({ overlay: () => null, show: draw, track: () => undefined, owners: () => ({ units: [], owner: () => null, spent, spend, pinParts: () => void went.push('번호') }) }, d, recut);
    recut.set([], []);
    recut.numbers({ ...redoOf(b.list.rows, b.prints, n), rows: b.list.rows, change: () => undefined });
    bars.set(b.list, b.prints);
    draw();
    const all = (q: string): string[] => [...box.querySelectorAll(q)].map((x) => x.textContent!);
    const $ = <E extends HTMLElement = HTMLElement>(q: string): E | null => box.querySelector<E>(q);
    const no = (name: string): number => one.kept.list[a.list.rows.findIndex((r) => r.names[0] === name)]!.no;
    const count = (name: string, v: string): void => { const x = $<HTMLInputElement>(`[data-bar="spare-${no(name)}"]`)!; x.value = v; x.dispatchEvent(new Event('input')); };
    const saw = (): void => $<HTMLFormElement>('.bar-form')!.requestSubmit();
    (recut as unknown as { on: boolean }).on = true;
    draw();
    return { b, box, $, all, no, count, saw, went, bars, recut, draw, d };
  };
  type Made = NonNullable<ReturnType<BarView['now']>>;

  it('단면과 재질이 같은 남은 각재만 고르고, 구멍과 비스듬한 끝을 뺀 가장 긴 데에서만 자른다. 어느 것을 켜는지와 쓰는 자리를 화면 · CSV · 이름표에 적는다', () => {
    const t = setup();
    const { $, all, no } = t;
    expect([...all('.nest-spare .prow')].sort()).toEqual([
      `남은 부품 ${no('다리')}번 · 가구 1, 2720 mm · 쓸 수 있는 길이 615 mm4개`, `남은 부품 ${no('보')}번1100 mm1개`, `남은 부품 ${no('빗장')}번700 mm · 쓸 수 있는 길이 655 mm1개`,
    ].sort());
    expect([all('.nest-scraps .nest-left li'), $<HTMLDetailsElement>('.nest-scraps')!.open]).toEqual([[`단면과 재질이 같은 새 각재가 없음: ${no('흰 다리')}`], true]);
    // 고르지 않으면 전과 같다: 3600 하나씩
    t.saw();
    expect([$('.bar-sum')!.textContent, $('.bar-burn'), $('.nest-dead')]).toEqual(['원재 2개에서 각재 6개', null, null]);
    $('.nest-spare-all')!.click();
    t.count('다리', '5');
    t.saw();
    expect([$('#bar-error')!.textContent, document.activeElement]).toEqual(['1부터 남은 개수까지의 정수를 넣으세요.', $(`[data-bar="spare-${no('다리')}"]`)]);
    t.count('다리', '4');
    t.saw();
    // 쪽대 500 둘은 1004라 보 1100 하나에서, 빗장은 쓰지 않는다
    expect(all('.nest-out > .hint')).toContain('남은 부품을 써서 새 원재가 2개 줄었습니다(2개 → 0개).');
    expect($('.bar-sum')!.textContent).toBe('남은 부품 5개와 새 원재 0개에서 각재 6개');
    const heads = all('.nest-sheets .nest-head');
    const legs = [1, 1, 2, 2].map((u) => `남은 부품 ${no('다리')}번(가구 ${u})에서`);
    expect(heads.filter((x) => x.includes('45 × 45')).map((x) => x.split(' · ')[1])).toEqual(legs);
    expect(heads.filter((x) => x.includes('60 × 45')).map((x) => x.split(' · ').slice(1))).toEqual([[`남은 부품 ${no('보')}번에서`, '단면 60 × 45 mm', '재질 Oak', '길이 1100 mm']]);
    const from = heads.map((x) => /왼쪽 끝에서 (\d+)~(\d+) mm만 씀$/.exec(x)?.slice(1).map(Number)).filter(Boolean);
    // 105~720이거나, 돌려 읽었으면 0~615
    expect(from.every((x) => `${x}` === '105,720' || `${x}` === '0,615') && from.length).toBe(4);
    expect(t.box.querySelectorAll('.nest-dead').length).toBe(4);
    const { lots, rows, stock } = t.bars.now() as Made;
    const names = (t.bars as unknown as { names(m: Made): ReadonlyMap<never, string> }).names(t.bars.now()!);
    const csv = barsCsv(lots, rows, DEFAULT_UNITS, 'ko', stock, names).trim().split('\r\n').slice(1).map((x) => x.split(','));
    expect(csv.map((x) => [x[11], x[12]])).toEqual([[`"${names.get(lots[0]!.stocks[0] as never)}"`, '1100'], ...legs.map((x) => [expect.stringMatching(new RegExp(`^"${x.replace(/[()]/g, '.')} · 왼쪽 끝에서 (105~720|0~615) mm만 씀"$`)), '720'])]);
    const of = t.bars.fromOf();
    const row = (name: string): number => t.b.list.rows.findIndex((r) => r.names[0] === name);
    expect([[0, 1, 2, 3].map((k) => of(row('다리'), k)).sort(), of(row('쪽대'), 1), of(row('보'), 0)]).toEqual([legs, `남은 부품 ${no('보')}번에서`, '']);
    // 인쇄할 쪽도 같은 이름과 자리
    expect([...t.bars.pack()!.querySelectorAll('h4')].map((x) => x.textContent)).toEqual(heads);
  });
  it('622차: 부품 하나만 다시 만들 때도 남은 각재를 권한다. 고른 부품만 쓰는 중이 아니어도 보이고, 쓸 수 있는 데의 길이로 고르며, 켰다고 기억한 것은 뺀다', () => {
    const t = setup();
    const { no, $ } = t;
    const row = (name: string): number => t.b.list.rows.findIndex((r) => r.names[0] === name);
    const offers = (name: string): unknown[] => { const x = t.bars.oneOf(row(name)); return 'why' in x ? [x.why] : fitsOf(boardsFor(x, null, 'mm').boards, x.size, x.turn, 'mm').map(({ board: b, seat }) => [b.from, b.part?.no ?? 0, b.n, b.length, seat.spare]); };
    const want = [['part', no('빗장'), 1, 655, 0], ['part', no('보'), 1, 1100, 596], ['new', 0, 1, 3600, 3096]];
    const near = (l: unknown[]): unknown[] => (l as (string | number)[][]).map((x) => x.map((v) => (typeof v === 'number' ? Math.round(v) : v)));
    expect([near(offers('쪽대')), near(offers('다리'))]).toEqual([want, [['part', no('다리'), 4, 615, 0], ['new', 0, 1, 3600, 2996]]]);
    (t.recut as unknown as { on: boolean }).on = false;
    expect(near(offers('쪽대'))).toEqual(want);
    (t.recut as unknown as { on: boolean }).on = true;
    t.draw();
    const box = $<HTMLInputElement>(`[data-spare="${no('다리')}"]`)!;
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    t.saw();
    // 넷을 모두 이 배치에 쓴다: 켰다고 하기 전이라도 쓰기로 한 것이다
    $('.bar-burn')!.click();
    expect(near(offers('다리'))).toEqual([['new', 0, 1, 3600, 2996]]);
  });
  it('켰다고 하면 쓴 만큼 기억해 다시 고를 수 없고, 되돌릴 수 있다. 토막을 함께 적으면 따로 센다', () => {
    const t = setup();
    const { $, all, no } = t;
    const box = $<HTMLInputElement>(`[data-spare="${no('다리')}"]`)!;
    const left = (): string => $(`[data-spare="${no('다리')}"]`)!.closest('label')!.querySelector('.count')!.textContent!;
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    t.count('다리', '1');
    // 같은 단면에 손으로 적은 토막 650 하나
    const lot = [...t.box.querySelectorAll<HTMLElement>('.nest-scraps .nest-lot')].find((x) => x.textContent!.includes('45 × 45'))!;
    lot.querySelector<HTMLButtonElement>('.nest-more')!.click();
    const typed = lot.querySelector<HTMLInputElement>('[data-bar^="scrap-length"]')!;
    typed.value = '650';
    typed.dispatchEvent(new Event('input'));
    t.saw();
    expect([$('.bar-sum')!.textContent, $('.nest-scraps summary')!.textContent]).toEqual(['남은 부품 1개, 남은 토막 1개, 새 원재 2개에서 각재 6개', '남은 토막부터 쓰기 · 2갈래']);
    $('.bar-burn')!.click();
    expect([t.went, $('.bar-burn'), left(), all('.nest-burnt li'), all('.nest-out .nest-head').length]).toEqual([['번호'], null, '3개', [`남은 부품 ${no('다리')}번 · 1개 되돌리기`], 4]);
    expect($('.nest-said')!.textContent).toBe('재료로 쓴 남은 부품 1개를 기억했습니다. 다음에 이 파일을 열어도 고르는 칸에 나오지 않습니다. 「남은 토막부터 쓰기」에서 되돌릴 수 있습니다.');
    $('.nest-unburn')!.click();
    expect([left(), $('.nest-burnt'), !!$('.bar-burn')]).toEqual(['4개', null, true]);
    // 모든 부품으로 바꾸면 남은 각재도 앞 셈도 거둔다
    $('.recut-all')!.click();
    expect([$('.nest-spares'), $('.nest-out')]).toEqual([null, null]);
  });
  it.each(['en', 'de', 'ja', 'zh-CN'] as const)('%s: 남은 각재의 칸과 셈에 한국어가 남지 않는다', async (code) => {
    const back = location.pathname + location.search;
    let dispose: (() => void) | undefined;
    try {
      history.replaceState(null, '', `/opencad-skp/${code}/`);
      dispose = await installLocalization(document.body);
      const t = setup();
      t.$('.nest-spare-all')!.click();
      t.saw();
      const own = /흰 다리|다리|보|쪽대|빗장/g;
      await expect.poll(() => t.box.textContent!.replace(own, '').match(/[^.]{0,30}[가-힣]+/g), { interval: 5 }).toBe(null);
      expect(t.all('.nest-dead').length).toBe(4);
    } finally {
      dispose?.();
      history.replaceState(null, '', back);
    }
  });
});
