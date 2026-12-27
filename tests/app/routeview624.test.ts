// @vitest-environment jsdom
/**
 * 624차: 「라우터 프로그램」의 화면(src/app/routeview.ts · routepaper.ts, nestview.ts의 routed) — 비어 있는 것을 말하고, 채우면 원판마다의 프로그램과 뒤집어 놓고 팔 부품의 것을 짓는다. 까닭이 있으면 짓지 않는다. 받은 글과 세팅 종이의 번호가 배치의 번호와 같다. 셈은 tests/route624.test.ts
 */
import { Blob as NodeBlob } from 'node:buffer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { installLocalization } from '../../src/app/i18n';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { EdgeView } from '../../src/app/edgeview';
import { NestView } from '../../src/app/nestview';
import type { PlateList } from '../../src/app/protocol';
import { resetRoute, ROUTE_KEY } from '../../src/app/routestore';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { type Bite, carved } from '../plateents';
import { type Model, vffOf } from '../twowriters';

const T = 18;
/** 옆판: 뒷면에 뒤판 홈, 앞면에 막힌 자리. 선반은 민 판 */
const boards: [name: string, size: [number, number, number], bites: Bite[]][] = [['옆판', [400, 250, T], [[-1, 220, 0, 401, 226, 8], [100, 60, 12, 160, 90, T + 1]]], ['선반', [300, 200, T], []]];
const defs = boards.map(([name, size, bites]) => ({ name, kind: 'component', ents: carved(size, bites) }));
const bytes = vffOf({ defs, root: { insts: defs.map((_, k) => ({ kind: 'component', def: k, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, 40 * k, 0, 0, 1] })) }, options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]] } as unknown as Model);
const scene = skpToScene(bytes, { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true });
const made = sceneToPlates(scene, 'a.skp', { ...openingScope(scene), plates: { label: '{0}', bar: '{0}', guess: false } });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); document.body.replaceChildren(); localStorage.clear(); resetRoute(); });

const open = async () => {
  const d: SkpDoc = Object.assign(createDoc('a.skp', 1, { scene } as never), { id: 1 });
  const root = document.body.appendChild(document.createElement('div'));
  const edges = new EdgeView(d);
  const nest: NestView = new NestView({ show: () => { root.replaceChildren(); nest.render(root); }, track() {} }, d, edges);
  edges.set(made.plates as PlateList, made.shapes!);
  nest.set(made.plates as PlateList, made.shapes!, null);
  nest.render(root);
  const type = (q: string, v: string): void => { const x = root.querySelector<HTMLInputElement>(q)!; x.value = v; x.dispatchEvent(new Event('input')); x.dispatchEvent(new Event('change')); };
  const set = (k: string, v: string): void => type(`[data-route="${k}"]`, v);
  type('[data-nest="kerf"]', '6');
  await nest.begin();
  const el = root.querySelector<HTMLDetailsElement>('.nest-route')!;
  el.open = true;
  el.dispatchEvent(new Event('toggle'));
  await vi.waitFor(() => expect(root.querySelector('.route-live')).not.toBeNull(), { interval: 5 });
  const texts = (q: string): string[] => [...root.querySelectorAll(q)].map((x) => x.textContent!.replaceAll('\u00a0', ' '));
  const ready = (): Promise<void> => vi.waitFor(() => expect(root.querySelector('.route-sheets')).not.toBeNull(), { interval: 5 });
  const fill = (): void => {
    root.querySelector<HTMLElement>('[data-route="add-mill"]')!.click();
    for (const [k, v] of Object.entries({ d: '6', flute: '25', rpm: '18000', feed: '6000', plunge: '2000', step: '6' })) set(`tool-0-${k}`, v);
    for (const [k, v] of Object.entries({ pocket: '1', cut: '1', aside: '3', 'thick-0': '17.8', safe: '15', through: '0.2', count: '2', width: '8', thick: '3' })) set(k, v);
  };
  return { nest, root, set, texts, ready, fill };
};

describe('624차: 라우터 프로그램', () => {
  it('비어 있는 것을 말하고, 귀를 고르지 않은 원판은 까닭과 함께 짓지 않는다. 고르면 원판과 뒤집은 부품의 프로그램을 짓고 같은 번호로 낸다', async () => {
    const a = await open();
    expect(a.texts('.route-lacks li')).toEqual(['공구를 넣으세요.', '받침판에 들어가는 깊이를 넣으세요. 들어가지 않으면 0입니다.', '안전 높이를 넣으세요.', '부품이 움직이지 않게 남길 것의 크기를 넣으세요.', '두께 18 mm: 원판을 잰 두께를 넣으세요']);
    a.fill();
    await a.ready();
    // 막힌 자리의 뾰족한 귀가 어느 면에 있든 그 프로그램만 짓지 않는다
    expect([a.texts('.route-stops li').every((t) => /뾰족한 안쪽 귀에 살이 남습니다/.test(t)), a.texts('.route-stops li').length]).toEqual([true, 1]);
    a.set('sharp', 'leave');
    await vi.waitFor(() => expect(a.texts('.route-stops')).toEqual([]), { interval: 5 });
    await a.ready();
    const row = (made.plates as PlateList).rows.findIndex((r) => r.names[0] === '옆판');
    expect(a.texts('.route-sheets h4')).toEqual(['1번 원판 · 두께 18 mm', `${row + 1}번 부품을 뒤집어 놓고 · 1개 · 두께 18 mm`]);
    expect(a.texts('.route-sheets li li').some((t) => t === `${row + 1}번 · 아래를 보는 면의 구멍과 홈 × 1`)).toBe(true);
    // 받은 글
    // jsdom의 Blob은 글을 도로 읽지 못한다
    vi.stubGlobal('Blob', NodeBlob);
    const saved: [string, Blob][] = [];
    const blobs = new Map<string, Blob>();
    vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL: (b: Blob) => { const u = `blob:${blobs.size}`; blobs.set(u, b); return u; }, revokeObjectURL() {} }));
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { saved.push([this.download, blobs.get(this.getAttribute('href')!)!]); });
    a.root.querySelector<HTMLElement>('[data-route="save-0"]')!.click();
    a.root.querySelector<HTMLElement>('[data-route="save-1"]')!.click();
    expect(saved.map(([n]) => n)).toEqual(['a-sheet-1.nc', `a-part-${row + 1}-back.nc`]);
    const [sheet, back] = await Promise.all(saved.map(([, b]) => b.text())) as [string, string];
    expect([sheet.includes('(SHEET 1)'), sheet.includes(`(PART ${row + 1} POCKET)`), sheet.match(/OUTLINE\)/g)!.length, back.includes(`(PART ${row + 1} TURNED OVER LEFT TO RIGHT, QTY 1)`), /OUTLINE|CUTOUT/.test(back)]).toEqual([true, true, 2, true, false]);
    // 두 면을 더하면 홈(8)과 막힌 자리(6)가 하나씩
    expect([sheet, back].map((t) => Math.max(...[...t.split('OUTLINE')[0]!.matchAll(/G1 Z-([\d.]+)/g)].map((m) => +m[1]!))).sort()).toEqual([6, 8]);
    // 세팅 종이
    const print = vi.fn();
    vi.stubGlobal('print', print);
    a.root.querySelector<HTMLElement>('[data-route="print"]')!.click();
    const page = document.querySelector('.print-route')!;
    expect([print.mock.calls.length, [...page.querySelectorAll('h1')].map((x) => x.textContent), page.querySelectorAll('.route-pic svg').length, page.textContent!.includes('허공에서 움직여 보세요')]).toEqual([1, a.texts('.route-sheets h4'), 2, true]);
    expect(JSON.parse(localStorage.getItem(ROUTE_KEY)!)).toMatchObject({ v: 1, sharp: 'leave', cut: 1, safe: 15 });
    expect(localStorage.getItem(ROUTE_KEY)).not.toContain('17.8');
  });
  it('잘못 친 값은 까닭을 말하고 넣지 않는다. 공구를 지우면 고른 일이 비고, 톱날 폭이 공구보다 좁으면 짓지 않는다', async () => {
    const a = await open();
    a.fill();
    a.set('sharp', 'leave');
    a.set('safe', '0');
    const box = a.root.querySelector<HTMLInputElement>('[data-route="safe"]')!;
    expect([box.getAttribute('aria-invalid'), a.root.querySelector('#route-error')!.textContent]).toEqual(['true', '값을 읽지 못했습니다. 0보다 큰 수를 넣으세요.']);
    a.set('safe', '12');
    expect([box.hasAttribute('aria-invalid'), a.root.querySelector<HTMLElement>('#route-error')!.hidden]).toEqual([false, true]);
    a.set('tool-0-d', '8');
    await vi.waitFor(() => expect(a.texts('.route-stops li').join()).toContain('부품 사이가 공구보다 좁습니다'), { interval: 5 });
    expect([a.texts('.route-live > .cmp-status')[0], a.root.querySelector('[data-route="save-0"]')]).toEqual(['지은 프로그램 1개 · 짓지 않은 것 1개', null]);
    a.root.querySelector<HTMLElement>('[data-route="tool-0-del"]')!.click();
    expect([a.texts('.route-lacks li'), a.root.querySelector<HTMLSelectElement>('[data-route="cut"]')!.value]).toEqual([['공구를 넣으세요.'], '']);
  });
  it('다른 언어의 화면과 종이에 한국어가 남지 않는다', async () => {
    const path = location.href;
    vi.stubGlobal('print', () => {});
    try {
      for (const lang of ['en', 'ja']) {
        history.replaceState(null, '', `/opencad-skp/${lang}/`);
        document.documentElement.lang = lang;
        const drop = await installLocalization(document.body);
        const a = await open();
        a.root.querySelector<HTMLElement>('[data-route="add-drill"]')!.click();
        a.root.querySelector<HTMLElement>('[data-route="tool-0-del"]')!.click();
        a.fill();
        await a.ready();
        const seen = (): string[] => [...document.body.querySelectorAll('.route *, .print-route *')].flatMap((x) => [...[...x.childNodes].flatMap((n) => (n.nodeType === Node.TEXT_NODE ? [n.textContent!] : [])), x.getAttribute('aria-label') ?? '']).filter((x) => /[가-힣]/.test(x));
        // 까닭이 있는 원판과, 지은 것의 종이까지
        await vi.waitFor(() => expect(seen()).toEqual([]), { interval: 5 });
        a.set('sharp', 'leave');
        await vi.waitFor(() => expect(a.texts('.route-stops')).toEqual([]), { interval: 5 });
        a.root.querySelector<HTMLElement>('[data-route="print"]')!.click();
        await vi.waitFor(() => expect([seen(), document.querySelectorAll('.print-route h1').length]).toEqual([[], 2]), { interval: 5 });
        drop();
        document.body.replaceChildren();
        localStorage.clear();
        resetRoute();
      }
    } finally {
      history.replaceState(null, '', path);
      document.documentElement.lang = '';
    }
  });
});
