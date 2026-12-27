// @vitest-environment jsdom
/**
 * 625차: 「콘센트와 전선 구멍」의 화면(src/app/holeview.ts) — 판을 고르고 자리와 크기를 넣으면 걸리는 부품을 말하고, 다 넣기 전이나 뚫지 못할 때는 열지 않고 까닭을 말한다. 셈은 tests/hole625.test.ts
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MeshFile } from '../../src/convert/rules';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { FurnView } from '../../src/app/furnview';
import { HoleView } from '../../src/app/holeview';
import { installLocalization } from '../../src/app/i18n';
import { Keep } from '../../src/app/keep';
import type { FitAsk, PlateList } from '../../src/app/protocol';
import { sceneToPlates } from '../../src/convert/platesjob';
import { painted, type Scene, scopeOf } from '../finishents';
import type { V } from '../twowriters';

type Part = readonly [name: string, at: V, size: V];
/** 뒤판 앞에 선반이 닿은 장(폭 800 · 높이 700). 같은 칸막이 둘 */
const PARTS: Part[] = [['옆판', [0, 0, 0], [18, 400, 700]], ['옆판', [782, 0, 0], [18, 400, 700]], ['밑판', [18, 0, 0], [764, 400, 18]], ['윗판', [18, 0, 682], [764, 400, 18]], ['뒤판', [18, 394, 18], [764, 6, 664]], ['선반', [18, 20, 350], [764, 374, 18]], ['칸', [250, 20, 18], [18, 374, 332]], ['칸', [500, 20, 18], [18, 374, 332]]];
let shut: (() => void) | null = null;
let docs = 0;
afterEach(() => { shut?.(); shut = null; vi.restoreAllMocks(); document.body.replaceChildren(); localStorage.clear(); });
const open = async (made: Partial<MeshFile> = {}) => {
  const scene: Scene = painted(() => 'White', PARTS);
  const list = sceneToPlates(scene, 'a.skp', scopeOf(scene)).plates as PlateList;
  const d: SkpDoc = Object.assign(createDoc('a.skp', 1, { scene } as never), { id: ++docs });
  const furn = new FurnView({ changed() {}, show() {}, light() {} }, d, new Keep(Promise.resolve(new Uint8Array(32).fill(docs).buffer), d, localStorage));
  furn.set(list, null);
  await furn.ready();
  const asks: FitAsk[] = [];
  const [opened, lit] = [vi.fn(), [] as (readonly number[])[]];
  const file = {} as MeshFile;
  const view = new HoleView({ goods: () => Promise.resolve(null), make: (ask) => { asks.push(ask); return Promise.resolve({ ...file, ...made }); }, open: opened, gather: () => Promise.resolve(null), light: (l) => void lit.push(l) }, d, furn);
  const root = document.body.appendChild(document.createElement('div'));
  view.set(list);
  view.open();
  view.render(root);
  await vi.waitFor(() => expect(root.querySelector('[data-hole="add"]')).not.toBeNull(), { interval: 5 });
  shut = () => view.set(null);
  const $ = <E extends HTMLElement = HTMLInputElement>(id: string): E => { const x = root.querySelector<E>(`[data-hole="${id}"]`); if (!x) throw new Error(`없음 ${id}`); return x; };
  const texts = (q: string): string[] => [...root.querySelectorAll(q)].map((x) => x.textContent!.replaceAll('\u00a0', ' '));
  const set = (id: string, v: string): void => { const x = $(id); x.value = v; x.dispatchEvent(new Event('change')); };
  const pick = (id: string, text: RegExp): void => { const x = $<HTMLSelectElement>(id); x.selectedIndex = [...x.options].findIndex((o) => text.test(o.textContent!)); x.dispatchEvent(new Event('change')); };
  return { view, root, $, texts, set, pick, asks, opened, lit, furn };
};

describe('625차: 콘센트와 전선 구멍의 화면', () => {
  it('처음에는 뒤판이고, 다 넣기 전에는 뚫지 않는다. 뒤판 앞의 선반에 걸리는 자리를 말하고, 넣은 것은 이 파일에 남는다', async () => {
    const a = await open();
    a.$('add').click();
    expect([a.$<HTMLSelectElement>('0-plank').selectedOptions[0]!.textContent, a.texts('.hole-said li')]).toEqual([expect.stringMatching(/뒤판 · 앞을 보는 판$/), ['구멍 1: 구멍의 크기를 넣으세요']]);
    a.$('open').click();
    expect([a.texts('#hole-error'), a.asks.length]).toEqual([['구멍 1: 구멍의 크기를 넣으세요'], 0]);
    a.set('0-w', '60');
    a.set('0-x', '100');
    a.pick('0-fy', /^위/);
    // 뒤판의 위 끝은 682다: 위에서 330이면 선반(350 ~ 368)의 자리
    a.set('0-y', '330');
    expect(a.texts('.hole-said li')).toEqual([expect.stringMatching(/^구멍 1: 지름 60 mm · 왼쪽 끝에서 100 mm · 위 끝에서 330 mm · \d번 뒤판$/), expect.stringMatching(/^그 자리에 걸리는 것: \d번 선반\(앞쪽에 닿음\)$/)]);
    expect(a.root.querySelectorAll('.hole-pic svg path[stroke="#c2410c"]').length).toBe(1);
    a.set('0-y', '200');
    expect(a.texts('.hole-said li').length).toBe(1);
    await vi.waitFor(() => expect(a.furn.kept?.holes?.map((x) => [x.shape, x.x, x.y, x.w, x.far])).toEqual([['round', 100, 200, 60, [false, true]]]), { interval: 5 });
    a.set('0-w', '없음');
    expect([a.$('0-w').getAttribute('aria-invalid'), a.texts('#hole-error')]).toEqual(['true', ['길이를 읽지 못했습니다.']]);
    a.set('0-w', '60');
    a.$('open').click();
    await vi.waitFor(() => expect(a.opened).toHaveBeenCalledTimes(1), { interval: 5 });
    const [cut] = a.asks[0]!.cuts;
    const mid = [0, 1, 2].map((c) => cut!.ring.reduce((s, p) => s + p[c]!, 0) / cut!.ring.length);
    // 뒤판은 x 18, z 18 ~ 682: (118, ·, 482)
    expect([cut!.round, mid[0], mid[2]]).toEqual([true, expect.closeTo(118, 3), expect.closeTo(482, 3)]);
  });
  it('같은 판 모두에 내고, 뚫지 못한 것이 있으면 열지 않고 어느 구멍인지 말한다', async () => {
    const a = await open({ fitted: { stops: [{ cut: 1, why: 'edge' }] } } as Partial<MeshFile>);
    a.$('add').click();
    a.pick('0-plank', /칸.*옆을 보는 판/);
    a.pick('0-shape', /귀가 둥근/);
    for (const [id, v] of [['0-w', '80'], ['0-h', '30'], ['0-r', '20']] as const) a.set(id, v);
    expect(a.texts('.hole-said li')).toEqual(['구멍 1: 귀의 반지름을 넣으세요. 짧은 쪽의 절반까지입니다']);
    a.set('0-r', '15');
    a.set('0-x', '60');
    a.set('0-y', '100');
    a.$('0-all').click();
    expect(a.texts('.hole-said li')[0]).toMatch(/80 × 30 mm · 귀의 반지름 15 mm · 앞 끝에서 60 mm · 아래 끝에서 100 mm · 판 2장$/);
    a.$('open').click();
    await vi.waitFor(() => expect(a.texts('#hole-error')).toEqual(['뚫지 못한 구멍이 1개 있어 열지 않았습니다. 자리나 크기를 고치세요.']), { interval: 5 });
    expect([a.asks[0]!.cuts.length, a.opened.mock.calls.length, a.texts('.hole-said li').at(-1)]).toEqual([2, 0, expect.stringMatching(/^뚫지 못함: .*칸.* · 판의 끝에 걸침$/)]);
    a.$('0-see').click();
    expect(a.lit.at(-1)!.length).toBe(2);
    a.$('0-del').click();
    expect([a.texts('fieldset').length, document.activeElement]).toEqual([0, a.$('add')]);
  });
  it('다른 언어의 화면에는 부품의 이름 말고 한국어가 남지 않는다', async () => {
    const path = location.href;
    try {
      for (const lang of ['en', 'de', 'ja', 'zh-CN']) {
        history.replaceState(null, '', `/opencad-skp/${lang}/`);
        document.documentElement.lang = lang;
        const drop = await installLocalization(document.body);
        const a = await open({ fitted: { stops: [{ cut: 0, why: 'hit' }] } } as Partial<MeshFile>);
        a.$('add').click();
        a.$<HTMLSelectElement>('0-shape').selectedIndex = 2;
        a.$('0-shape').dispatchEvent(new Event('change'));
        for (const [id, v] of [['0-w', '80'], ['0-h', '60'], ['0-r', '10'], ['0-x', '200'], ['0-y', '340']] as const) a.set(id, v);
        a.$('open').click();
        const seen = (): string[] => [...a.root.querySelectorAll('*')].flatMap((x) => [...(x.children.length ? [] : [x.textContent!]), x.getAttribute('aria-label') ?? '']).filter((x) => /[가-힣]/.test(x.replace(/뒤판|옆판|밑판|윗판|선반|칸/g, '')));
        await vi.waitFor(() => expect([a.texts('.hole-said li').length, seen()]).toEqual([3, []]), { interval: 5 });
        shut!();
        shut = null;
        drop();
        document.body.replaceChildren();
        localStorage.clear();
      }
    } finally {
      history.replaceState(null, '', path);
      document.documentElement.lang = 'ko';
    }
  });
});
