// @vitest-environment jsdom
/**
 * 627차: 「상판을 나누고 잇기」의 화면(src/app/topview.ts · topstore.ts · toppaper.ts) — 원판보다 긴 상판을 넣은 한도로 나누고, 사람이 옮긴 이음을 다시 보고, 나눈 토막을 새 부품으로 연다. 셈은 tests/top627.test.ts
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MeshFile } from '../../src/convert/rules';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { FurnView } from '../../src/app/furnview';
import { installLocalization } from '../../src/app/i18n';
import { Keep } from '../../src/app/keep';
import type { FitAsk, PlateList } from '../../src/app/protocol';
import { resetTops } from '../../src/app/topstore';
import { TopView } from '../../src/app/topview';
import { fittedPlates, sceneToPlates } from '../../src/convert/platesjob';
import { painted, type Scene, scopeOf } from '../finishents';
import type { V } from '../twowriters';

type Part = readonly [name: string, at: V, size: V];
/** 폭 3600의 아일랜드: 선 판이 x = 0 · 1191 · 2391 · 3582에. 상판은 앞뒤로 20씩 나온다 */
const PARTS: Part[] = [...[0, 1191, 2391, 3582].map((x): Part => ['옆판', [x, 0, 0], [18, 560, 700]]), ['밑판', [18, 0, 0], [1173, 560, 18]], ['뒤판', [0, 560, 0], [3600, 18, 700]], ['상판', [0, -20, 700], [3600, 620, 30]]];
let shut: (() => void) | null = null;
let docs = 0;
afterEach(() => { shut?.(); shut = null; vi.restoreAllMocks(); document.body.replaceChildren(); localStorage.clear(); resetTops(); });
const open = async (id = ++docs) => {
  const scene: Scene = painted(() => 'White', PARTS);
  const list = sceneToPlates(scene, 'a.skp', scopeOf(scene)).plates as PlateList;
  const d: SkpDoc = Object.assign(createDoc('a.skp', 1, { scene } as never), { id: ++docs });
  const furn = new FurnView({ changed() {}, show() {}, light() {} }, d, new Keep(Promise.resolve(new Uint8Array(32).fill(id).buffer), d, localStorage));
  furn.set(list, null);
  await furn.ready();
  const asks: FitAsk[] = [];
  const [opened, made] = [vi.fn(), [] as Awaited<ReturnType<typeof fittedPlates>>[]];
  const make = async (ask: FitAsk): Promise<MeshFile> => { asks.push(ask); const scope = scopeOf(scene); const got = await fittedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, fit: ask } }); made.push(got); return { fitted: got.fitted, made: got.made } as unknown as MeshFile; };
  const view = new TopView({ goods: () => Promise.resolve(null), overlay: () => null, make, open: opened, gather: () => Promise.resolve(null), light() {}, track() {} }, d, furn);
  const root = document.body.appendChild(document.createElement('div'));
  view.set(list);
  view.open();
  view.render(root);
  shut = () => view.set(null);
  const settle = (): Promise<void> => vi.waitFor(() => { expect(root.querySelector('[data-top="open"]')).not.toBeNull(); expect(root.querySelector<HTMLElement>('.cmp-status')!.textContent).toBe(''); }, { interval: 5 });
  await settle();
  const $ = <E extends HTMLElement = HTMLInputElement>(key: string): E => { const x = root.querySelector<E>(`[data-top="${key}"]`); if (!x) throw new Error(`없음 ${key}`); return x; };
  const texts = (q: string): string[] => [...root.querySelectorAll(q)].map((x) => x.textContent!.replaceAll('\u00a0', ' ').replace(/[\u2066-\u2069]/g, ''));
  const set = async (key: string, v: string): Promise<void> => { const x = $(key); x.value = v; x.dispatchEvent(new Event('change')); await settle(); };
  return { view, root, $, texts, set, settle, asks, opened, made, furn, list };
};

describe('627차: 상판을 나누고 잇는 화면', () => {
  it('3600 상판을 한 번 끊고, 이음마다 받침까지의 거리와 토막의 크기, 원판의 수를 말한다. 넣지 않은 한도와 앱이 정한 처음 값도 말한다', async () => {
    const a = await open();
    // 원판 2440: 이음은 1160 ~ 2440. 600폭 둘을 나란히 앉히지 못해(620 × 2 + 4 > 1220) 두 장이다. 선 판의 한가운데가 가장 가깝다
    const [seam] = a.texts('.top-said li');
    expect(a.texts('.nest-lots:not(.top-said) li').slice(0, 2)).toEqual([expect.stringMatching(/^이음 1개: 넣은 한도를 지키는 나눔 가운데 가장 적음/), expect.stringMatching(/^원판 2장: /)]);
    const s = Number($1(seam!, /왼쪽 끝에서 ([\d,]+)/));
    expect([[1191, 1209].some((x) => Math.abs(s - x) <= 18) || Math.abs(s - 2400) <= 18, /아래의 선 판까지 0 mm/.test(seam!)]).toEqual([true, true]);
    expect(a.texts('.top-said li').slice(1).map((x) => x.replace(/[\d,]+ × /, '')).every((x) => /^620 mm · 무게를 모름/.test(x))).toBe(true);
    expect(a.texts('.hint').filter((x) => /보지 않은 것|처음 값/.test(x)).map((x) => x.split(': ')[1])).toEqual(['원판, 결의 쪽, 귀를 맞대는 법, 원판의 네 변에서 다듬을 폭, 톱날의 폭, 이음마다 더할 여유, 이음에서 구멍 · 따낸 자리까지 적어도, 이음에서 끝 · 귀 · 다른 이음까지 적어도', '받침이 있어야 할 거리, 받침에서 떨어질 거리, 한 토막의 길이, 한 토막의 무게']);
  });
  it('사람이 옮긴 이음은 그 자리로 다시 보고 어긴 한도를 말한다. 이 파일에 남고, 앱이 찾은 자리로 되돌린다', async () => {
    const id = 900;
    const a = await open(id);
    await a.set('0-s-0', '700');
    // 뒤판은 이음의 한 끝에만 닿아, 20% 되는 점(y = 104)에서 잰 456이다. 옆판은 491
    expect([a.texts('.top-said li')[0], a.texts('.top-said li')[2], a.texts('.nest-lots:not(.top-said) li')[0]]).toEqual([expect.stringMatching(/왼쪽 끝에서 700 mm · 아래가 비어 있음: 가장 가까운 선 판까지 456 mm · 이음 아래를 받칠 것을 따로 두세요$/), expect.stringMatching(/^2900 × 620 mm .*넣은 원판에 들지 않음$/), '사람이 정한 이음 1개']);
    a.$('0-add').click();
    await a.settle();
    expect(a.texts('.top-said li').slice(0, 2).map((x) => $1(x, /끝에서 ([\d,]+)/))).toEqual(['700', '2150']);
    await a.furn.ready();
    const b = await open(id);
    expect(b.texts('.nest-lots:not(.top-said) li')[0]).toBe('사람이 정한 이음 2개');
    b.$('0-auto').click();
    await b.settle();
    expect(b.texts('.nest-lots:not(.top-said) li')[0]).toMatch(/^이음 1개: 넣은 한도를/);
  });
  it('한도를 지키는 나눔이 없으면 어느 한도 때문인지 말하고 열지 않는다. 고친 한도는 다른 파일에도 이어진다', async () => {
    const a = await open();
    await a.set('long', '1000');
    await a.set('end', '1100');
    expect(a.texts('.nest-lot .nest-error')).toEqual(['넣은 한도를 모두 지키는 나눔이 없습니다. 이것 하나만 풀면 나눌 수 있습니다: 끝 · 귀 · 다른 이음까지의 거리, 한 토막의 길이']);
    a.$('open').click();
    expect([a.texts('#top-error'), a.asks.length]).toEqual([[expect.stringMatching(/^상판: 나눌 자리를 정하지 못했습니다/)], 0]);
    await a.set('kerf', 'x');
    expect(a.$('kerf').getAttribute('aria-invalid')).toBe('true');
    const b = await open();
    expect([b.$('long').value, b.$('end').value, b.$('kerf').value]).toEqual(['1000', '1100', '4']);
  });
  it('장 속의 밑판은 저절로 나누지 않고, 고르면 보인다. 고친 파일에서 벗어난 이음은 그렇다고 말한다', async () => {
    const a = await open();
    const more = a.$<HTMLSelectElement>('other');
    expect([a.texts('.nest-lot legend'), [...more.options].map((o) => o.textContent)]).toEqual([['상판'], ['고르세요', '밑판 · 1173 × 560 × 18 mm']]);
    more.selectedIndex = 1;
    more.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(a.texts('.nest-lot legend')).toEqual(['상판', '밑판']), { interval: 5 });
    await a.settle();
    expect(a.texts('.nest-lot:nth-of-type(2) .nest-lots li')[0]).toBe('나누지 않아도 원판에 듦');
    const { tops } = a.furn.kept!;
    await a.furn.remember(() => ({ tops: [...tops!, { id: a.view['boards' as never][0]['id' as never] as string, seams: [{ leg: 0, s: 9000 }], off: false }] }));
    a.view.regroup();
    await a.settle();
    expect(a.texts('.nest-lot .nest-error')).toEqual([expect.stringMatching(/^적어 둔 이음이 지금의 상판을 벗어납니다/)]);
  });
  it('나눈 토막이 새 부품이 되고 처음 상판은 없다. CSV에 이음과 토막, 원판이 있다', async () => {
    const a = await open();
    await a.set('0-s-0', '1500');
    a.$('open').click();
    await vi.waitFor(() => expect(a.opened).toHaveBeenCalledTimes(1), { interval: 5 });
    const rows = (l: PlateList): string[] => l.rows.flatMap((r) => (r.names.some((n) => /상판/.test(n)) ? [`${r.names.join()} ×${r.count} ${r.size.map((v) => Math.round(v)).join('×')}`] : [])).sort();
    expect([rows(a.list), rows(a.made[0]!.plates as PlateList), (a.made[0]!.plates as PlateList).rows.reduce((n, r) => n + r.count, 0)]).toEqual([['상판 ×1 3600×620×30'], ['상판 1/2 ×1 1500×620×30', '상판 2/2 ×1 2100×620×30'], PARTS.length + 1]);
    let csv = '';
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL() {} }));
    vi.stubGlobal('Blob', class { constructor(l: string[]) { csv = l.join('').replaceAll('"', ''); } });
    a.$('csv').click();
    vi.unstubAllGlobals();
    expect([csv.includes('이음,1,앞 변의 왼쪽 끝에서 1500 mm') || csv.includes('이음,1,앞 변의 왼쪽 끝에서 1,500 mm'), /원판,2,2,?440 × 1,?220 mm: 나눈 토막 2/.test(csv)]).toEqual([true, true]);
  });
  it('네 언어의 화면과 종이에 부품의 이름 말고 한국어가 남지 않는다', async () => {
    const path = location.href;
    vi.stubGlobal('print', () => {});
    try {
      for (const lang of ['en', 'de', 'ja', 'zh-CN']) {
        history.replaceState(null, '', `/opencad-skp/${lang}/`);
        document.documentElement.lang = lang;
        const drop = await installLocalization(document.body);
        const a = await open();
        const korean = (at: ParentNode): string[] => [...at.querySelectorAll('*')].flatMap((x) => [...(x.children.length ? [] : [x.textContent!]), x.getAttribute('aria-label') ?? '']).filter((x) => /[가-힣]/.test(x.replace(/상판|옆판|밑판|뒤판/g, '')));
        await a.set('0-s-0', '700');
        await a.set('long', '3000');
        await vi.waitFor(() => expect(korean(a.root)).toEqual([]), { interval: 5 });
        a.$('print').click();
        expect([document.querySelectorAll('.print-tops ol li').length, korean(document.querySelector('.print-tops')!)]).toEqual([3, []]);
        shut!();
        shut = null;
        drop();
        document.body.replaceChildren();
        localStorage.clear();
        resetTops();
      }
    } finally {
      history.replaceState(null, '', path);
      document.documentElement.lang = 'ko';
      vi.unstubAllGlobals();
    }
  });
});
const $1 = (s: string, re: RegExp): string => re.exec(s)?.[1]?.replaceAll(',', '') ?? '없음';
