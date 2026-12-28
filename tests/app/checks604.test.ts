// @vitest-environment jsdom
/**
 * 604차: 만들기 전 점검(src/app/checkview.ts · checkjob.ts)의 화면 · 3D에서 두 부품만 보이기 · 기억하는 값 · CSV와 종이. 셈은 tests/clash604.test.ts
 */
import type { IndexRange } from 'opencad-viewer3d';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { BarView } from '../../src/app/barview';
import { CheckView, forgetChecks, loadChecks, readField } from '../../src/app/checkview';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { EdgeView } from '../../src/app/edgeview';
import { FurnView } from '../../src/app/furnview';
import { GoodsView } from '../../src/app/goodsview';
import { installLocalization } from '../../src/app/i18n';
import { Keep } from '../../src/app/keep';
import { NestView } from '../../src/app/nestview';
import type { PlateList } from '../../src/app/protocol';
import { keyOf, writeMarks } from '../../src/app/shopmarks';
import { mmPerSceneUnit } from '../../src/app/units';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { type Drill, drilled, scene as sceneOf } from '../mateents';
import { type Board, cabinet, drawer, type Group, suites } from '../suites';
import { vffOf } from '../twowriters';

type Made = { scene: ReturnType<typeof skpToScene>; out: ReturnType<typeof sceneToPlates> };
const read = (bytes: Uint8Array): Made => {
  const scene = skpToScene(bytes, { name: '장.skp', outline: true, extras: true, smooth: true, fine: true });
  return { scene, out: sceneToPlates(scene, '장.skp', { ...openingScope(scene), plates: { label: '{0}', bar: '{0}', guess: false } }) };
};
let made: Made;
let clean: Made;
let slid: Made;
let walled: Made;
/** 경첩을 그리지 않은 문 둘(하나는 GUID가 없음)과, 거기서 장을 옮기고 선반을 더한 다음 판 */
let hung: Made[];
beforeAll(() => {
  // 옆판에 3 mm씩 파고든 선반, 안으로 든 문 뒤 12 mm의 서랍, 어디에도 닿지 않은 조각
  const bad: Board[] = [...cabinet('장', 600), ['장-선반', [15, 100, 400], [570, 380, 18]], ['장-문', [20, 0, 20], [560, 18, 680]], ['장-조각', [200, 200, 300], [160, 60, 18]]];
  made = read(suites([[{ name: '장', boards: bad, kids: [[{ name: '서랍', boards: drawer('장', 538) }, [31, 48, 60]]] }, [0, 0, 0], undefined, 1], [{ name: '낮은장', boards: cabinet('낮은장', 800, 500) }, [5000, 0, 0], undefined, 2]]));
  clean = read(suites([[{ name: '장', boards: cabinet('장', 600) }]]));
  // 1,200 넓이의 장에 미닫이 두 짝과 온 폭의 서랍, 800 넓이의 장에 경첩을 그리지 않은 두 짝
  slid = read(suites([[{ name: '긴장', boards: [...cabinet('긴장', 1200), ['긴장-왼짝', [20, 2, 20], [600, 18, 680]], ['긴장-오른짝', [580, 24, 20], [601, 18, 680]]], kids: [[{ name: '서랍', boards: drawer('긴장', 1138) }, [31, 68, 60]]] }, [0, 0, 0], undefined, 1], [{ name: '짝장', boards: [...cabinet('짝장', 800), ['짝장-왼짝', [1.5, -20, 1.5], [397, 18, 717]], ['짝장-오른짝', [401.5, -20, 1.5], [397, 18, 717]]] }, [3000, 0, 0], undefined, 2]]));
  hung = [undefined, 300].map((shelf, k) => {
    const box = (name: string, guid?: number): Group => ({ name, boards: cabinet(name, 600, 720, shelf), kids: [[[`${name}-문`, [0, 0, 0], [598, 18, 718]], [1, -19, 1], undefined, guid]] });
    return read(suites([[box('왼장', 5), [400 * k, 0, 0], undefined, 1], [box('오른장'), [3000, 0, 0], undefined, 2]]));
  });
  // 바닥보다 50 mm 아래까지 그린 벽이 30 mm 곁에 혼자 서 있고, 그보다 100 mm 아래에 슬래브가 있다
  walled = read(suites([[{ name: '장', boards: [...cabinet('장', 600), ['장-조각', [200, 200, 300], [160, 60, 18]]] }], [{ name: '벽', boards: [['벽-판', [0, 0, 0], [100, 900, 2000]]] }, [630, -300, -50], undefined, 2], [{ name: '슬래브', boards: [['슬래브-판', [0, 0, 0], [3000, 2000, 50]]] }, [-500, -500, -200], undefined, 3]]));
});
let i18n: (() => void) | null = null;
afterEach(() => {
  i18n?.();
  i18n = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  localStorage.clear();
  forgetChecks();
});
let docs = 0;
const open = async ({ scene, out }: Made, print?: number) => {
  const list = out.plates as PlateList;
  const d: SkpDoc = Object.assign(createDoc('장.skp', 1, { scene } as never), { id: ++docs });
  const root = document.body.appendChild(document.createElement('div'));
  const stage = document.body.appendChild(document.createElement('div'));
  const edges = new EdgeView(d);
  for (const r of list.rows) delete r.no;
  const furn = new FurnView({ changed: () => view?.regroup(), show() {}, light() {} }, d, print ? new Keep(Promise.resolve(new Uint8Array(32).fill(print).buffer), d, localStorage) : undefined);
  const goods = new GoodsView({ track() {}, light() {}, picked() {} }, d, furn);
  const nest = new NestView({ show() {}, track() {} }, d, edges);
  const bars = new BarView({ show() {}, track() {}, light() {} } as never, d, { picks: () => null, notice: () => [] } as never);
  edges.set(list, out.shapes!);
  furn.set(list, out.prints ?? null);
  goods.set(list, out.goods);
  nest.set(list, out.shapes!, out.prints ?? null);
  bars.set(list, out.prints ?? null);
  const calls: string[] = [];
  const boxes: { min: readonly number[]; max: readonly number[] }[] = [];
  const view: CheckView = new CheckView({ goods: async () => goods, overlay: () => null, stage: () => stage, refresh: () => void calls.push('다시 맞춤'), fly: () => void calls.push('감'), camera: (b) => { boxes.push(b as never); return {} as never; }, reveal: () => void calls.push('3D로'), show: () => void calls.push('탭으로'), unlight: () => {}, track: (f) => void calls.push(f), out: () => void calls.push('번호'), rehung: () => void calls.push('다시 닮'), layAt: (row, nth) => out.lays?.[row]?.[nth] ?? null, widen: (no, mm, board) => void calls.push(board === undefined ? `폭 ${no} ${mm.toFixed(1)}` : `두께 ${no} ${mm} ${board}`), notify: (s) => void calls.push(`알림 ${s}`) }, d, furn, nest, bars);
  view.set(list, out.shapes!);
  view.render(root);
  view.open();
  const texts = (q: string, at: ParentNode = root): string[] => [...at.querySelectorAll(q)].map((x) => x.textContent!);
  const ready = (): Promise<void> => vi.waitFor(() => expect(texts('.check-said')[0]).toMatch(/살필 것/), { interval: 5, timeout: 5_000 });
  await ready();
  /** 「제목 | 잰 것」 */
  const rows = (): string[] => [...root.querySelectorAll('.check-row')].map((b) => `${b.querySelector('.cmp-name')!.textContent} | ${b.querySelector('small')!.textContent}`);
  const press = (label: string, at: ParentNode = root): void => [...at.querySelectorAll('button')].find((b) => b.textContent === label)!.click();
  const set = async (q: string, value: string | boolean): Promise<void> => {
    const el = root.querySelector<HTMLInputElement>(q)!;
    if (typeof value === 'boolean') el.checked = value;
    else el.value = value;
    el.dispatchEvent(new Event('change', { bubbles: true }));
    if (typeof value === 'string') await vi.waitFor(() => expect(texts('.check-said')[0]).not.toBe('점검하는 중…'), { interval: 5, timeout: 5_000 });
  };
  /** 이름 → 이름표의 번호 */
  const no = (name: string): number => list.rows.findIndex((r) => r.names.includes(name)) + 1;
  return { d, list, furn, view, root, stage, texts, rows, press, set, no, calls, boxes };
};

describe('604차: 만들기 전 점검', () => {
  it('파고든 선반과 서랍을 막는 문, 떠 있는 조각을 번호와 잰 값으로 적는다. 똑같은 자리는 한 줄이다', async () => {
    const a = await open(made);
    const [side, shelf, door, bit] = ['장-옆판', '장-선반', '장-문', '장-조각'].map(a.no);
    expect(a.texts('.check-finds h4')).toEqual(['서로 파고든 부품', '서랍을 뺄 때 걸리는 것', '떠 있는 부품']);
    const rows = a.rows();
    expect(rows.filter((s) => s.includes('파고듦'))).toEqual([expect.stringMatching(new RegExp(`^(${side}번 장-옆판 \\[1/2\\] ↔ ${shelf}번 장-선반|${shelf}번 장-선반 ↔ ${side}번 장-옆판 \\[1/2\\]) \\| 3 mm 파고듦$`))]);
    // 경첩이 없으니 옆판이 있는 두 쪽을 저마다: 문의 뒷면(18)에서 서랍의 앞(30)까지
    expect(rows.filter((s) => s.includes('나온 뒤')).map((s) => s.split(' ↔ ')[1])).toEqual(['왼쪽', '오른쪽'].map((w) => `${door}번 장-문 | 앞으로 12 mm 나온 뒤 걸림 · 문을 90° 열고 봄 · ${w} 경첩으로 여는 문`));
    expect(rows.at(-1)).toBe(`${bit}번 장-조각 ↔ ${shelf}번 장-선반 | 닿는 부품이 없음 · 가장 가까운 것까지 82 mm`);
    expect([a.texts('.check-said'), a.texts('.check-row .count')]).toEqual([['살필 것 4가지, 모두 5곳'], ['2곳']]);
    expect(a.texts('.check-doors summary')).toEqual(['문으로 본 것 1짝을 여는 법']);
  });
  it('627차: 상자로 그린 손잡이는 떠 있거나 문을 막는 것이 아니다. 문을 열어 그것이 곁의 장에 걸리면 문에 단 것이 걸린다고 적는다', async () => {
    const closet = (...more: Board[]): Board[] => [...cabinet('장', 600), ['장-문', [1, -20, 1], [598, 18, 718]], ['장-손잡이', [530, -60, 300], [12, 40, 160]], ...more];
    const a = await open(read(suites([[{ name: '장', boards: closet() }]])));
    expect(a.rows()).toEqual([]);
    // 옆 장은 20 mm 곁에서 앞으로 700 나온다. 90°로 연 문의 손잡이는 앞면에서 40 나온다
    const b = await open(read(suites([[{ name: '장', boards: closet() }], [{ name: '깊은장', boards: cabinet('깊은장', 500, 1200) }, [-520, -700, 0], undefined, 2]])));
    expect(b.rows().map((s) => s.replace(/^\S+번 |\d+번 /g, '').replace(/[\d.]+°/, '°'))).toEqual(['장-문 ↔ 깊은장-옆판 [2/2] | 왼쪽 경첩으로 여는 문 · ° 열렸을 때 걸림 · 문에 단 것이 걸림 · 경첩을 찾지 못해 그쪽으로도 열어 봄']);
  });
  it('605차: 문마다 고른 경첩의 쪽을 이 파일에 기억하고, 고친 파일의 같은 문에 잇고, 표시와 함께 다른 기기로 옮긴다', async () => {
    const ways = (x: Awaited<ReturnType<typeof open>>): string[] => [...x.root.querySelectorAll<HTMLElement>('.check-ways .nest-field')].map((l) => `${/[왼오]\S*장-문/.exec(l.textContent!)![0]} ${l.querySelector('select')!.value || '자동'}`).sort();
    const a = await open(hung[0]!, 1);
    expect(ways(a)).toEqual(['오른장-문 자동', '왼장-문 자동']);
    for (const [k, way] of [[0, 'right'], [1, 'still']] as const) {
      const el = a.root.querySelectorAll<HTMLSelectElement>('.check-ways select')[k]!;
      el.value = way;
      el.dispatchEvent(new Event('change'));
      await vi.waitFor(() => expect(a.furn.kept?.ways).toHaveLength(k + 1), { interval: 5, timeout: 5_000 });
    }
    const chosen = ['오른장-문 still', '왼장-문 right'];
    expect(ways(await open(hung[0]!, 1))).toEqual(chosen);
    // GUID로 알아보지 못하는 문은 고친 파일에서 다른 문일 수 있어 잇지 않는다
    expect(ways(await open(hung[1]!, 2))).toEqual(['오른장-문 자동', '왼장-문 right']);
    a.furn.tick({ list: writeMarks({ of: new Map([[keyOf(0, 0), 1]]), rest: [] }, a.furn.pieces()) });
    const text = a.furn.workText()!;
    localStorage.clear();
    const b = await open(hung[0]!, 1);
    expect([ways(b), await b.furn.takeWork(text)]).toEqual([['오른장-문 자동', '왼장-문 자동'], { read: 1, whole: true, other: false }]);
    await vi.waitFor(() => expect(ways(b)).toEqual(chosen), { interval: 5, timeout: 5_000 });
    // 「자동」으로 돌리면 지운다
    for (const el of [0, 1].map((k) => b.root.querySelectorAll<HTMLSelectElement>('.check-ways select')[k]!)) {
      el.value = '';
      el.dispatchEvent(new Event('change'));
    }
    await vi.waitFor(() => expect(b.furn.kept!.ways).toBeUndefined(), { interval: 5, timeout: 5_000 });
    expect(ways(await open(hung[0]!, 1))).toEqual(['오른장-문 자동', '왼장-문 자동']);
  });
  it('607차: 미닫이는 다 밀어도 막는 서랍과 잰 폭을 적고, 하한을 넣으면 모자란 것을 모은다. 두 짝을 이어 접는다고 고르면 접어 보고 기억한다. 네 언어에 한국어가 남지 않는다', async () => {
    const a = await open(slid, 7);
    const [left, right, one, two] = ['긴장-왼짝', '긴장-오른짝', '짝장-왼짝', '짝장-오른짝'].map(a.no) as [number, number, number, number];
    const fit = (): string[] => a.texts('.check-seen li').filter((s) => s.startsWith('미닫이와 접는 문의 폭과 틈'));
    const list = (l: number[]): string => [...new Set(l)].sort((p, q) => p - q).join(', ');
    // 옆판의 안쪽은 18 ~ 1182, 넓은 짝이 601. 서랍의 앞(68 − 18)까지 뒤 짝의 뒷면(42)에서 8
    expect(fit()).toEqual([`미닫이와 접는 문의 폭과 틈: 가구 1 · ${list([left, right])}번: 겹치는 폭 40 mm · 드나드는 폭 563 mm · 위쪽 레일과의 틈 2 mm · 아래쪽 레일과의 틈 2 mm`]);
    expect(a.rows().filter((s) => s.includes('미닫이'))).toEqual([expect.stringMatching(/앞으로 8 mm 나온 뒤 걸림 · 미닫이를 끝까지 밀고 봄 · 서랍의 폭 1138 mm · 열린 폭 563 mm$/)]);
    const how = (): string[] => a.texts('.check-ways .nest-field > span').map((s) => s.split(' · ').at(-1)!).sort();
    expect(how()).toEqual(['경첩을 찾지 못함', '경첩을 찾지 못함', '옆으로 미는 문으로 봄', '옆으로 미는 문으로 봄']);
    await a.set('[data-check-field="lap"]', '45');
    expect(a.rows().filter((s) => s.includes('하한')).map((s) => s.split(' | ')[1])).toEqual(['겹치는 폭 40 mm · 넣은 하한 45 mm']);
    const pick = [...a.root.querySelectorAll<HTMLElement>('.check-ways .nest-field')].find((x) => x.textContent!.includes('짝장-오른짝'))!.querySelector('select')!;
    pick.value = 'tie-left';
    pick.dispatchEvent(new Event('change'));
    // 90°: 두께 18의 두 겹이 1.5에서 37.5까지, 옆판의 안쪽은 782. 앞으로는 폭 397에서 두께를 뺀 만큼
    await vi.waitFor(() => expect(fit()[1]).toBe(`미닫이와 접는 문의 폭과 틈: 가구 2 · ${list([one, two])}번: 드나드는 폭 744.5 mm · 접었을 때 앞으로 나오는 깊이 379 mm`), { interval: 5, timeout: 5_000 });
    await vi.waitFor(() => expect(a.furn.kept?.ways).toEqual([[expect.any(String), 'tie-left']]), { interval: 5, timeout: 5_000 });
    expect(a.calls.at(-1)).toBe('다시 닮');
    for (const lang of ['en', 'de', 'ja', 'zh-CN']) {
      i18n?.();
      history.replaceState(null, '', `/?lang=${lang}`);
      i18n = await installLocalization(document.body);
      a.root.replaceChildren();
      a.view.render(a.root);
      a.view.regroup();
      await vi.waitFor(() => expect(a.root.querySelectorAll('.check-ways select')).toHaveLength(4), { interval: 5, timeout: 5_000 });
      await vi.waitFor(() => expect(a.root.querySelectorAll('.check-row').length).toBeGreaterThan(1), { interval: 5, timeout: 5_000 });
      const said = `${a.root.textContent}${a.view.csv(lang)}`.replaceAll(/(?:긴장|짝장)-[가-힣]+|장\.skp/g, '');
      expect([lang, /[가-힣][^\n]{0,30}/.exec(said)?.[0] ?? '']).toEqual([lang, '']);
    }
    history.replaceState(null, '', '/');
  });
  it('바닥 아래까지 그린 벽은 떠 있는 것이 아니다', async () => {
    const a = await open(walled);
    expect(a.rows().filter((x) => x.includes('닿는 부품')).map((x) => x.split(' ↔ ')[0])).toEqual([`${a.no('장-조각')}번 장-조각`]);
  });
  it('620차 검토: 바닥 아래까지 그린 벽에 붙인 장이 있어도 바닥은 장이 선 데다. 전에는 벽의 밑을 바닥으로 보고, 바닥에 선 곁의 장을 떠 있다고 했다', async () => {
    // 100 mm 다리(판) 위의 장이 50 mm 아래까지 그린 벽에 붙어 있다. 40 mm 곁에 판 셋을 묶지 않고 놓은 낮은 장은 밑판부터 시작한다
    const legs: Board[] = [0, 582].map((x): Board => ['높은장-다리', [x, 60, 0], [18, 480, 100]]);
    const high: Board[] = [...cabinet('높은장', 600).map(([n, [x, y, z], size]): Board => [n, [x, y, z + 100], size]), ...legs];
    const side: Board[] = [['곁장-밑판', [0, 0, 0], [500, 560, 18]], ['곁장-옆판', [0, 0, 18], [18, 560, 160]], ['곁장-옆판', [482, 0, 18], [18, 560, 160]]];
    const a = await open(read(suites([[{ name: '높은장', boards: high }, [0, 0, 0], undefined, 1], [['벽-판', [0, 0, 0], [100, 2000, 2400]], [-100, -300, -50]], ...side.map((b): [Board, [number, number, number]] => [b, [b[1][0] + 640, b[1][1], b[1][2]]])])));
    expect(a.rows().filter((x) => x.includes('닿는 부품'))).toEqual([]);
  });
  it('줄을 누르면 그 두 부품만 남기고 그 자리로 간다. 띠에서 다음 자리로 옮기고 모두 보이게 끝낸다', async () => {
    const a = await open(made);
    const left = (): number[] => {
      const hidden = new Map<number, IndexRange[]>();
      a.view.cover(hidden);
      const gone = (item: number, t: number): boolean => (hidden.get(item) ?? []).some((r) => t >= r.start && t < r.start + r.count);
      return a.furn.aparts.flatMap((x, i) => (x.from.some(({ item, tris }) => [...tris].some((t) => !gone(item, t))) ? [i] : []));
    };
    const rowOf = (i: number): string => a.list.rows[a.furn.aparts[i]!.row]!.names[0]!;
    expect([left().length, a.view.hiding]).toEqual([a.furn.aparts.length, false]);
    a.root.querySelector<HTMLElement>('.check-row')!.click();
    const first = left();
    expect([first.map(rowOf).sort(), a.view.hiding, a.calls.slice(-3)]).toEqual([['장-선반', '장-옆판'], true, ['다시 맞춤', '감', '3D로']]);
    // 파고든 데의 둘레 150 mm만 비춘다
    const mm = mmPerSceneUnit(a.d.scene.units);
    const { min, max } = a.boxes.at(-1)!;
    expect(max.map((v, c) => (v - min[c]!) * mm <= 300.1)).toEqual([true, true, true]);
    expect([a.root.querySelector('.check-row')!.getAttribute('aria-current'), a.texts('.check-now', a.stage)[0]]).toEqual(['true', expect.stringMatching(/^1\/5 · .* · 3 mm 파고듦$/)]);
    // 잰 것은 먼저 옮겨 끼운다(이은 글을 통째로 옮기면 중국어에서 「嵌入 1/5 · … 3 mm」로 앞뒤가 바뀐다)
    expect([...a.stage.querySelectorAll('.check-now [translate=no]')].at(-1)?.textContent).toBe('3 mm 파고듦');
    a.press('다음 것', a.stage);
    const second = left();
    expect([second.map(rowOf).sort(), second.join() === first.join(), a.texts('.check-now', a.stage)[0]!.slice(0, 3)]).toEqual([['장-선반', '장-옆판'], false, '2/5']);
    a.press('목록으로', a.stage);
    expect([a.calls.at(-1), (document.activeElement as HTMLElement).dataset.check]).toEqual(['탭으로', '0']);
    a.press('모두 보이기', a.stage);
    expect([left().length, a.view.hiding, a.stage.children.length]).toEqual([a.furn.aparts.length, false, 0]);
  });
  it('문의 경첩 쪽을 고르고, 볼 것을 끄고, 한계를 바꾼다. 잘못 친 칸은 그렇다고 말한다. 다음에도 기억한다', async () => {
    const a = await open(made);
    const pulls = (): string[] => a.rows().filter((s) => s.includes('나온 뒤')).map((s) => s.split(' | ')[1]!);
    await a.set('.check-ways select', 'right');
    expect(pulls()).toEqual(['앞으로 12 mm 나온 뒤 걸림 · 문을 90° 열고 봄']);
    await a.set('.check-ways select', 'still');
    expect(pulls()).toEqual(['앞으로 12 mm 나온 뒤 걸림']);
    await a.set('[data-check-on="pull"]', false);
    expect([pulls(), a.texts('.check-said')]).toEqual([[], ['살필 것 2가지, 모두 3곳']]);
    await a.set('[data-check-field="angle"]', '200');
    expect([a.rows(), a.texts('.nest-error'), a.root.querySelector('[data-check-field="angle"]')!.getAttribute('aria-invalid')]).toEqual([[], ['0보다 크고 180까지인 각을 넣으세요.'], 'true']);
    await a.set('[data-check-field="angle"]', '85');
    await a.set('[data-check-field="sizes"]', '6; 18, 12');
    // 서랍의 밑판과 옆은 6과 12, 나머지는 18
    expect(a.rows().filter((s) => s.includes('두께'))).toEqual([]);
    await a.set('[data-check-field="sizes"]', '18');
    expect(a.rows().filter((s) => s.includes('쓰는 두께 가운데 가장 가까운 것 18 mm')).length).toBe(a.list.rows.filter((r) => r.size[2] !== 18).length);
    forgetChecks();
    expect(loadChecks('mm', false)).toEqual({ typed: { thin: '2', edge: '3', loose: '3', angle: '85', sizes: '18', lap: '', pass: '', play: '', load: '', least: '600', creep: '', ends: '', pull: '', push: '', high: '', hook: '' }, off: ['pull'] });
    expect([readField('sizes', '18; 4,5', 'mm', true), readField('thin', '1/16', 'in', false), readField('sizes', '18, x', 'mm', false)]).toEqual([[18, 4.5], expect.closeTo(1.5875), null]);
  });
  it('원판에 들지 않는 판을 「원판에 앉히기」에 적은 크기로 본다', async () => {
    localStorage.setItem('opencad-skp.nest', JSON.stringify({ v: 1, mm: { f: ['700', '400', '4', '10'], t: false, c: false, l: [] } }));
    const a = await open(clean);
    const big = a.rows().filter((s) => s.includes('원판의 쓸 수 있는 자리 680 × 380 mm'));
    expect([big.length, big.some((s) => s.startsWith(`${a.no('장-옆판')}번 장-옆판 | 재단 크기 720 × 500 mm`))]).toEqual([a.list.rows.filter((r) => r.size[0] > 680 || r.size[1] > 380).length, true]);
  });
  it('하나도 없으면 무엇을 보았고 무엇을 보지 못했는지 적는다', async () => {
    const a = await open(clean);
    expect([a.texts('.check-said'), a.rows(), a.root.querySelector<HTMLDetailsElement>('.check-seen')!.open]).toEqual([['살필 것을 찾지 못했습니다.'], [], true]);
    const seen = a.texts('.check-seen li');
    // 613차: 철물 구멍의 틀 +1. 기억한 틀이 없으면 보지 않았다고 적는다. 616차: 선반 구멍 줄 +1. 618차: 처지는 판 +1과 넘어지는 가구 +2(셈하지 않은 까닭과, 홀로 선 것으로 본다는 말)
    expect(seen).toHaveLength(16);
    expect(seen).toEqual(expect.arrayContaining(['하중에 처지는 판: 하중을 넣지 않아 셈하지 않은 판 2개', '앞으로 넘어지는 가구: 밀도를 넣지 않은 재질이 있어 셈하지 않은 가구 1개', '서로 어긋난 선반 구멍 줄: 세운 판에 같은 간격으로 늘어선 구멍 줄이 없음', '철물 구멍의 틀과 다른 묶음: 「철물 구멍의 틀」에 기억한 틀이 없어 보지 않음', '문을 열 때 걸리는 것: 문으로 볼 것이 없음', '경첩에 걸리는 부품: 경첩도 컵 자리도 찾지 못해 보지 못함', '미닫이와 접는 문의 폭과 틈: 미닫이도 접는 문도 찾지 못함', '떠 있는 부품: 부품 5개를 봄 · 문과 서랍, 바닥에 놓인 것은 떠 있는 것으로 보지 않음']));
  });
  it('CSV와 종이: 줄마다 번호와 잰 값, 두 부품의 그림. 네 언어에 한국어가 남지 않는다', async () => {
    const a = await open(made);
    const lines = a.view.csv('ko').trim().split('\r\n');
    const shelf = a.no('장-선반');
    expect([lines.length, lines[1]!.split(',').slice(8, 11), lines[1]!.includes(`"${shelf}"`)]).toEqual([1 + a.rows().length, ['3', '"mm"', '2'], true]);
    let page = '';
    vi.spyOn(window, 'print').mockImplementation(() => { page = document.querySelector('.print-checks')!.outerHTML; });
    a.press('인쇄');
    await vi.waitFor(() => expect(page).not.toBe(''), { interval: 5, timeout: 5_000 });
    const doc = new DOMParser().parseFromString(page, 'text/html');
    expect([a.texts('h1', doc), a.texts('tbody tr', doc).length, doc.querySelectorAll('.step-cell .step-dark').length, a.calls.at(-1)]).toEqual([['만들기 전 점검'], 4, 4, '번호']);
    for (const lang of ['en', 'de', 'ja', 'zh-CN']) {
      i18n?.();
      history.replaceState(null, '', `/?lang=${lang}`);
      i18n = await installLocalization(document.body);
      // 언어를 바꾸면 앱이 탭을 다시 그린다
      a.root.replaceChildren();
      a.view.render(a.root);
      a.view.regroup();
      await vi.waitFor(() => expect(a.root.querySelectorAll('.check-row').length).toBe(4), { interval: 5, timeout: 5_000 });
      const el = (await a.view.page())!;
      // 번역층이 보지 않는 칸은 앱이 옮겨 넣은 것이다. 부품의 이름은 파일의 글이다
      const left = `${a.texts('[data-i18n-skip]').join('\n')}${el.textContent}${a.view.csv(lang)}`.replaceAll(/(?:낮은)?장-[가-힣]+|장\.skp/g, '');
      expect([lang, /[가-힣][^\n]{0,30}/.exec(left)?.[0] ?? '']).toEqual([lang, '']);
    }
    history.replaceState(null, '', '/');
  });
  it('616차: 오른쪽 옆판의 선반 구멍만 2 mm 높으면 앞뒤 두 줄을 한 가지로 적고 그 구멍으로 간다. 뒷줄의 구멍 하나가 더 빠진 것도 적는다', async () => {
    const pins = (on: Drill['on'], by: number, skip = -1): Drill[] => Array.from({ length: 8 }, (_, k) => [50, 350].flatMap((y): Drill[] => (k === skip && y === 350 ? [] : [{ on, at: [y, 300 + 32 * k + by], r: 2.5, depth: 11, n: 12 }]))).flat();
    const model = (by: number, skip = -1): Made => read(vffOf(sceneOf([['왼판', drilled([18, 400, 900], pins('x+', 0)), [0, 0, 0]], ['오른판', drilled([18, 400, 900], pins('x-', by, skip)), [582, 0, 0]], ['밑', drilled([564, 400, 18]), [18, 0, 0]], ['위', drilled([564, 400, 18]), [18, 0, 882]]])));
    const a = await open(model(2));
    expect(a.rows().filter((s) => s.includes('인 줄'))).toEqual([`${a.no('오른판')}번 오른판 ↔ ${a.no('왼판')}번 왼판 | 앞 변에서 350 mm인 줄 · 2 mm 높음 · 같은 만큼 어긋난 줄 2개`]);
    [...a.root.querySelectorAll<HTMLElement>('.check-row')].find((b) => b.textContent!.includes('인 줄'))!.click();
    const { min, max } = a.boxes.at(-1)!;
    // 오른판 안쪽 면(x 582)의 뒷줄(y 350)에서 가장 낮은 구멍(높이 302)의 둘레 150 mm. 판의 끝(600 · 400)에서 멈춘다
    expect([min, max].map((v) => v.map((x) => Math.round(x)))).toEqual([[432, 200, 152], [600, 400, 452]]);
    document.body.replaceChildren();
    const b = await open(model(0, 3));
    expect(b.rows().filter((s) => s.includes('인 줄')).map((s) => s.split(' | ')[1])).toEqual(['앞 변에서 350 mm인 줄 · 상대에 있는 구멍 1개가 없음']);
  });
  it('618차: 넣은 하중과 탄성 계수로 선반의 처짐과 바꿀 것을, 밀도와 누르는 힘으로 넘어지는 자세와 벽에 거는 힘을 적는다. 값은 기억하고, 셈한 값일 뿐이라고 종이에도 적는다. 네 언어에 한국어가 남지 않는다', async () => {
    const boards: Board[] = [...cabinet('장', 900, 1800, undefined, 400), ['장-선반', [18, 20, 600], [864, 360, 18]], ['장-문', [2, -20, 2], [896, 18, 1796]]];
    const model = read(suites([[{ name: '장', boards }, [0, 0, 0], undefined, 1]], 0, '파티클'));
    const a = await open(model, 5);
    const only = (kind: string): string[] => a.rows().filter((s) => s.includes(kind));
    await a.set('[data-check-field="load"]', '100');
    expect(a.texts('.check-seen li').find((s) => s.includes('탄성 계수'))).toBe('하중에 처지는 판: 탄성 계수를 넣지 않아 셈하지 않은 재질: 파티클');
    await a.set('[data-check-mat^="e-"]', '2500');
    // 양 끝이 옆판에 닿은 선반: 5qL⁴ ÷ 384EI. 두께는 세제곱으로, 폭은 처짐 ÷ 폭이 세제곱으로 준다
    const w = (5 * (100e-6 * 9.80665) * 360 * 864 ** 4) / 384 / 2500 / ((360 * 18 ** 3) / 12);
    const least = 864 / 600;
    const [thick, wide] = [Math.ceil(18 * Math.cbrt(w / least)), 10 * Math.floor((864 * Math.cbrt(least / w)) / 10)];
    const shelf = only('장-선반')[0]!;
    expect(shelf).toMatch(new RegExp(`폭 864 mm의 ${Math.round(864 / w)}분의 1 · 놓은 무게 31.1 kg · 받침 왼쪽, 오른쪽: 옆판에 닿음 · 끝이 완전히 물렸으면 .* · 밀도를 넣지 않아 제 무게는 빠짐 · 두께 18 → ${thick} mm일 때 .* · 폭 864 → ${wide} mm일 때 `));
    expect(Math.abs(Number(/\| ([\d.]+) mm 처짐/.exec(shelf)![1]) - w)).toBeLessThan(0.02 * w);
    [...a.root.querySelectorAll<HTMLElement>('.check-widen')].at(-1)!.click();
    expect(a.calls.at(-1)).toBe(`폭 0 ${(900 - 864 + wide).toFixed(1)}`);
    // 619차: 말한 두께로 바꿔 짓기
    [...a.root.querySelectorAll<HTMLElement>('.check-thick')].at(-1)!.click();
    expect(a.calls.at(-1)).toMatch(new RegExp(`^두께 0 ${thick} \\d+$`));
    // 판마다 넣은 무게는 이 파일에 기억한다
    const own = [...a.root.querySelectorAll('.check-shelves fieldset')].find((x) => x.querySelector('legend')!.textContent!.includes('장-선반'))!;
    const box = own.querySelector<HTMLInputElement>('[data-check-shelf]')!;
    box.value = '2';
    box.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(only('장-선반')).toEqual([]), { interval: 5, timeout: 5_000 });
    expect(a.furn.kept!.shelves).toEqual([[expect.any(String), 2]]);
    // 619차: 한 자리에 몰린 40 kg을 왼쪽 끝에서 폭의 4분의 1에. 두 하중의 처짐을 자리마다 더한 것 가운데 가장 큰 것이다
    const put_ = async (at: string, text: string): Promise<void> => { const el = [...a.root.querySelectorAll('.check-shelves fieldset')].find((x) => x.querySelector('legend')!.textContent!.includes('장-선반'))!.querySelector<HTMLInputElement>(`[data-check-${at}]`)!; el.value = text; el.dispatchEvent(new Event('change')); };
    await put_('heap', '40');
    await vi.waitFor(() => expect(only('장-선반')).toHaveLength(1), { interval: 5, timeout: 5_000 });
    await put_('spot', '216');
    await vi.waitFor(() => expect(only('장-선반')[0]).toContain('그 가운데 한 자리에 몰린 것 40 kg(왼쪽 끝에서 216 mm)'), { interval: 5, timeout: 5_000 });
    const [EI, L, g] = [2500 * ((360 * 18 ** 3) / 12), 864, 9.80665];
    const [q, b] = [(2 * g) / L, L - 216];
    const deep = Math.max(...Array.from({ length: L + 1 }, (_, x) => (q * x * (L ** 3 - 2 * L * x * x + x ** 3)) / 24 / EI + (x <= 216 ? (40 * g * b * x * (L * L - b * b - x * x)) / 6 / L / EI : (40 * g * 216 * (L - x) * (2 * L * x - x * x - 216 ** 2)) / 6 / L / EI)));
    expect(Math.abs(Number(/\| ([\d.]+) mm 처짐/.exec(only('장-선반')[0]!)![1]) - deep)).toBeLessThan(0.02 * deep);
    expect(a.furn.kept!.shelves).toEqual([[expect.any(String), 2, 40, 216]]);
    await put_('heap', '');
    // ── 넘어짐 ──
    await a.set('[data-check-mat^="d-"]', '700');
    await a.set('[data-check-field="push"]', '300');
    const kg = (x: Board): number => (x[2][0] * x[2][1] * x[2][2] * 700) / 1e9;
    /** 앞(y 0)에서 뒤로 잰 모멘트(N·mm). 문은 앞으로 제 폭만큼 나간다 */
    const moment = boards.reduce((m, x) => m + kg(x) * 9.80665 * (x[0] === '장-문' ? 2 + 448 : 0 - x[1][1] - x[2][1] / 2), 0);
    const net = moment + 300 * (2 + 896);
    const tip = a.rows().filter((s) => s.startsWith('가구 | '));
    // 문이 무거워 누르지 않아도 넘어간다
    expect([moment > 0, tip]).toEqual([true, [`가구 | 문을 모두 열었을 때 · 누르지 않아도 앞으로 넘어감 · 벽에 거는 힘 ${Math.round(moment / 1800)} N(바닥에서 1800 mm) · 끝을 300 N의 힘으로 누르면 벽에 거는 힘 ${Math.round(net / 1800)} N`]]);
    expect(a.view.csv('ko').split('\r\n').find((x) => x.includes('넘어감'))!.split(',').slice(8, 10)).toEqual([String(+(net / 1800).toFixed(1)), '"N"']);
    // 셈한 값일 뿐이다
    const page = (await a.view.page())!;
    expect([page.textContent!.includes('안전하다고 보증하지 않습니다.'), page.querySelectorAll('.step-cell').length > 0]).toEqual([true, true]);
    await a.set('[data-check-field="creep"]', '0.5');
    expect(a.texts('.nest-error')).toEqual(['1이거나 1보다 큰 수를 넣으세요.']);
    // 나라마다 소수점이 달라 정수로
    await a.set('[data-check-field="creep"]', '2');
    for (const lang of ['en', 'de', 'ja', 'zh-CN']) {
      i18n?.();
      history.replaceState(null, '', `/?lang=${lang}`);
      i18n = await installLocalization(document.body);
      a.root.replaceChildren();
      a.view.render(a.root);
      a.view.regroup();
      await vi.waitFor(() => expect(a.root.querySelectorAll('.check-row').length).toBeGreaterThan(1), { interval: 5, timeout: 5_000 });
      const left = `${a.root.textContent}${(await a.view.page())!.textContent}${a.view.csv(lang)}`.replaceAll(/장-[가-힣]+|장\.skp|파티클/g, '');
      expect([lang, /[가-힣][^\n]{0,30}/.exec(left)?.[0] ?? '']).toEqual([lang, '']);
    }
    await a.set('[data-check-mat^="e-"]', '');
    await vi.waitFor(() => expect(a.texts('.check-seen li').filter((s) => s.includes('파티클')).map((s) => s.replace('파티클', '')).join()).toMatch(/^[^가-힣]+$/), { interval: 5, timeout: 5_000 });
    history.replaceState(null, '', '/');
  });
  it('618차 검토: 값을 치고 바로 누른 「인쇄」와 「CSV 받기」는 다시 하는 점검을 기다려 새 값으로 낸다. 접거나 잘못 친 칸이 있으면 조용히 끝내지 않는다', async () => {
    const a = await open(made);
    const printed: string[] = [];
    vi.spyOn(window, 'print').mockImplementation(() => { printed.push(document.querySelector('.print-checks')!.textContent!); window.dispatchEvent(new Event('afterprint')); });
    const saved = vi.fn((_: Blob) => 'blob:x');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: saved, revokeObjectURL() {} }));
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const $ = <E extends HTMLElement = HTMLButtonElement>(q: string): E => a.root.querySelector<E>(q)!;
    /** 브라우저의 차례: 단추를 누르는 순간 칸이 초점을 잃어 change가 나고, 그 다음 click이 온다 */
    const type = (k: string, v: string): void => { const el = $<HTMLInputElement>(`[data-check-field="${k}"]`); el.value = v; el.dispatchEvent(new Event('change')); };
    type('load', '130');
    expect(a.texts('.check-said')).toEqual(['점검하는 중…']);
    $('.check-print').click();
    $('.check-print').click();
    $('.check-csv').click();
    // 작업 묶음이 같은 때에 쪽을 물어도 서로 다시 시작시키지 않는다
    const pack = a.view.pack('a4p', () => true);
    await vi.waitFor(() => expect([printed.length, saved.mock.calls.length]).toEqual([1, 1]), { interval: 5, timeout: 5_000 });
    expect([printed[0]!.includes('선반의 하중 130 kg/m²'), (await pack)!.textContent!.includes('선반의 하중 130 kg/m²')]).toEqual([true, true]);
    // 쪽을 만드는 사이 다시 고치면 그 답으로 만든다
    $('.check-print').click();
    type('load', '140');
    await vi.waitFor(() => expect(printed.length).toBe(2), { interval: 5, timeout: 5_000 });
    expect(printed[1]).toContain('선반의 하중 140 kg/m²');
    // 잘못 친 칸: 까닭이 보이고 그 칸으로 간다. 멈춘 점검이 도는 것처럼 보이지 않는다
    type('load', '150');
    type('angle', '없음');
    $('.check-print').click();
    await vi.waitFor(() => expect(document.activeElement).toBe($('[data-check-field="angle"]')), { interval: 5, timeout: 5_000 });
    expect([a.texts('.nest-error'), a.texts('.check-said')]).toEqual([['0보다 크고 180까지인 각을 넣으세요.'], ['']]);
    // 기다리는 사이에 접었다
    type('angle', '90');
    $('.check-print').click();
    a.view.close();
    const halted = '알림 만드는 동안 바뀐 것이 있어 인쇄하지 않았습니다. 다시 누르세요.';
    await vi.waitFor(() => expect(a.calls.filter((x) => x.startsWith('알림'))).toEqual([halted]), { interval: 5, timeout: 5_000 });
    // 가구를 나누지 못하면 점검하는 중에 멈추지 않는다
    const lost = Promise.resolve(false);
    vi.spyOn(a.furn, 'ready').mockImplementation(() => lost);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    a.view.open();
    $('.check-print').click();
    await vi.waitFor(() => expect([a.texts('.nest-error'), a.texts('.check-said'), printed.length]).toEqual([['점검하지 못했습니다.'], [''], 2]), { interval: 5, timeout: 5_000 });
  });
});
