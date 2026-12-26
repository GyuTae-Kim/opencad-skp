// @vitest-environment jsdom
/**
 * 608차: 「설치도」의 화면과 종이(src/app/installview.ts · installlay.ts), 작업장의 「설치함」(shopview.ts), 기억과 고친 파일로 잇기. 셈은 tests/install608.test.ts
 * 뒤 벽(3,000)과 왼 벽, 왼 벽에 장 하나, 뒤 벽에 장 둘과 걸친 상판, 위장. 온 모형을 28° 돌려 놓았다. 치수는 놓은 자리에서 손셈한다
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { FurnView } from '../../src/app/furnview';
import { installLocalization } from '../../src/app/i18n';
import { InstallView } from '../../src/app/installview';
import { Keep } from '../../src/app/keep';
import type { PlateList } from '../../src/app/protocol';
import { ShopView } from '../../src/app/shopview';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { type Board, cabinet, type Placed, suites } from '../suites';

type Made = { scene: ReturnType<typeof skpToScene>; out: ReturnType<typeof sceneToPlates> };
const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
/** 앞(−y)을 +x로 */
const LEFT = [0, -1, 0, 1, 0, 0, 0, 0, 1];
const group = (name: string, W: number, H = 720, shelf?: number): Placed[0] => ({ name, boards: cabinet(name, W, H, shelf) });
const slab = (name: string, size: [number, number, number]): Board => [name, [0, 0, 0], size];
const room = (shelf?: number): Placed[] => [
  [group('귀장', 500), [500, 0, 0], LEFT, 1], [group('아래장', 600), [510, 0, 0], I, 2], [group('옆장', 800, 720, shelf), [1112, 0, 0], I, 3], [group('위장', 900, 700), [600, 0, 1450], I, 4],
  [slab('상판', [1402, 520, 30]), [510, -20, 720], I, 5], [slab('뒷벽', [2900, 100, 2400]), [0, 500, 0], I, 6], [slab('왼벽', [100, 2000, 2400]), [-100, -1400, 0], I, 7],
];
const read = (l: Placed[]): Made => {
  const scene = skpToScene(suites(l, 28, '참나무'), { name: '현장.skp', outline: true, extras: true, smooth: true, fine: true });
  return { scene, out: sceneToPlates(scene, '현장.skp', { ...openingScope(scene), plates: { label: '{0}', bar: '{0}', guess: false } }) };
};
let [made, changed] = [null as unknown as Made, null as unknown as Made];
beforeAll(() => { made = read(room()); changed = read(room(300)); });
let off: (() => void)[] = [];
afterEach(() => {
  for (const f of off) f();
  off = [];
  vi.restoreAllMocks();
  document.body.replaceChildren();
  localStorage.clear();
});
let docs = 0;
const open = async ({ scene, out }: Made, print = 1) => {
  const list = out.plates as PlateList;
  for (const r of list.rows) delete r.no;
  const d: SkpDoc = Object.assign(createDoc('현장.skp', 1, { scene } as never), { id: ++docs });
  const at: { view?: InstallView } = {};
  const furn = new FurnView({ changed: () => at.view?.regroup(), show() {}, light() {} }, d, new Keep(Promise.resolve(new Uint8Array(32).fill(print).buffer), d, localStorage));
  furn.set(list, out.prints ?? null);
  const view = (at.view = new InstallView({ changed: () => shop.reput(), out() {}, track() {} }, d, furn));
  const none = { boardsOf: () => null, round: 0, record: () => null, touch() {}, loosen() {}, follow: () => false, restore: () => false };
  const shop: ShopView = new ShopView({ show() {}, refresh() {}, light() {}, reveal() {}, stage: () => null, modal() {}, toNest() {}, installs: async () => view }, d, furn, none as never, { works: () => false } as never, { cut: () => null } as never);
  view.set(list);
  shop.set(list);
  off.push(() => shop.end());
  const root = document.body.appendChild(document.createElement('div'));
  view.open();
  view.render(root);
  const until = (q: string): Promise<void> => vi.waitFor(() => expect(root.querySelector(q)).not.toBeNull(), { interval: 5, timeout: 5_000 });
  await until('.put-pic');
  const texts = (q: string, from: ParentNode = root): string[] => [...from.querySelectorAll(q)].map((x) => x.textContent!.replaceAll('\u00a0', ' '));
  const f = (id: string): HTMLInputElement => root.querySelector<HTMLInputElement>(`[data-put="${id}"]`)!;
  const type = async (id: string, v: string): Promise<void> => { f(id).value = v; f(id).dispatchEvent(new Event('change')); await furn.ready(); await view.ready(); await until('.put-pic'); };
  const paper = async (): Promise<Document> => {
    let got: Document | null = null;
    vi.spyOn(window, 'print').mockImplementation(() => { got = new DOMParser().parseFromString(document.querySelector('.print-sheet')!.outerHTML, 'text/html'); });
    f('print').click();
    await vi.waitFor(() => expect(got).not.toBeNull(), { interval: 5, timeout: 5_000 });
    window.dispatchEvent(new Event('afterprint'));
    return got!;
  };
  /** 차례의 줄마다: 이름과 자리 */
  const order = (): string[] => texts('.put-lines .load-name');
  return { list, furn, view, shop, root, texts, f, type, paper, order };
};
const box = (): HTMLElement => document.querySelector<HTMLElement>('.shop')!;
const stage = (): HTMLElement => box().querySelector<HTMLElement>('[data-shop="stage-put"]')!;

describe('608차: 설치도', () => {
  it('벽마다 귀에서부터의 거리와 높이, 놓는 차례를 말하고, 그림의 이어진 치수를 더하면 벽의 길이다. 인쇄한 표와 그림이 같은 답이다', async () => {
    const a = await open(made);
    expect([a.texts('.put-sum'), a.texts('.put-notes li'), a.texts('figcaption')]).toEqual([['놓을 것 5개 · 가구를 댈 벽면 2곳'], ['바닥을 그리지 않아 가장 낮은 가구의 밑을 바닥으로 보았습니다.'], ['평면', '벽 A · 입면', '벽 B · 입면']]);
    const where = a.texts('.put-lines li > .hint');
    const names = a.order().map((s) => s.replace(/^\d+ /, ''));
    const of = (name: string): string => where[names.findIndex((x) => x.endsWith(name))]!;
    expect([names[0], names.at(-1)!.endsWith('상판'), of('아래장'), of('옆장'), of('위장'), of('귀장')]).toEqual([
      expect.stringMatching(/^가구 \d · 위장$/), true, '벽 B · 왼쪽 귀에서 510 mm · 벽에서 앞면까지 500 mm · 600 × 500 × 720 mm', '벽 B · 왼쪽 귀에서 1112 mm · 벽에서 앞면까지 500 mm · 800 × 500 × 720 mm',
      '벽 B · 왼쪽 귀에서 600 mm · 바닥에서 1450 ~ 2150 mm · 벽에서 앞면까지 500 mm · 900 × 500 × 700 mm', '벽 A · 벽의 왼쪽 끝에서 1400 mm · 벽에서 앞면까지 500 mm · 500 × 500 × 720 mm',
    ]);
    expect(a.texts('.put-lines .load-note')).toEqual([expect.stringMatching(/^가구 \d: 사이가 2 mm$/)]);
    const sums = (svg: Element): number[] => { const words = [...svg.querySelectorAll('.put-word')].map((x) => x.textContent!); const out: number[] = []; let row = 0; for (const w of words) { if (/^[\d,.]+$/.test(w)) row += Number(w.replaceAll(',', '')); else { out.push(row); row = 0; } } return out; };
    const wall = a.root.querySelectorAll('.put-pic svg')[2]!;
    // 바닥에 서는 줄(옆 벽의 장 500 · 10 · 600 · 2 · 800 · 988), 얹는 줄, 거는 줄
    expect(sums(wall)).toEqual([2900, 2900, 2900]);
    expect(wall.querySelectorAll('.step-on').length + wall.querySelectorAll('.step-off').length).toBe(5);
    const paper = await a.paper();
    expect(a.texts('tbody tr td:nth-child(2) b', paper)).toEqual(names);
    expect([paper.querySelectorAll('.sheet-page').length, paper.querySelector('.sheet-strip')!.textContent!.includes('평면'), a.texts('.put-said')]).toEqual([3, true, [expect.stringMatching(/^모두 \d쪽$/)]]);
    expect(sums(paper.querySelectorAll('.sheet-fig svg')[2]!)).toEqual([2900, 2900, 2900]);
  });
  it('609차: CSV의 칸마다 놓은 자리의 수이고, DXF는 실제 크기로 치수 도면과 같은 도면층에 둔다', async () => {
    const a = await open(made);
    const files = new Map<string, Blob>();
    vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => { files.set((b as Blob).type.split(';')[0]!, b as Blob); return 'blob:a'; });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    a.f('csv').click();
    a.f('dxf').click();
    await vi.waitFor(() => expect(files.size).toBe(2), { interval: 5, timeout: 5_000 });
    const read = (type: string): Promise<string> => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.readAsText(files.get(type)!); });
    const rows = (await read('text/csv')).trim().split('\r\n').map((l) => l.split(',').map((x) => x.replaceAll('"', '')));
    const row = (name: string): string[] => rows.find((x) => x[1]?.endsWith(name))!.slice(2, 13);
    expect([rows[0]!.slice(2, 13), row('옆장'), row('위장'), row('귀장'), row('상판')]).toEqual([
      ['벽', '놓는 법', '왼쪽 귀에서', '벽의 왼쪽 끝에서', '바닥에서 밑면까지', '바닥에서 윗면까지', '벽에서 앞면까지', '폭', '깊이', '높이', '단위'],
      ['B', '바닥에 섬', '1112', '', '0', '720', '500', '800', '500', '720', 'mm'], ['B', '벽에 걸림', '600', '', '1450', '2150', '500', '900', '500', '700', 'mm'],
      ['A', '바닥에 섬', '', '1400', '0', '720', '500', '500', '500', '720', 'mm'], ['B', '위에 얹음', '510', '', '720', '750', '520', '1402', '520', '30', 'mm'],
    ]);
    const l = (await read('image/vnd.dxf')).split('\r\n').map((x) => x.trim());
    const lines: [string, ...number[]][] = [];
    const words: string[] = [];
    for (let i = l.indexOf('ENTITIES') + 1, kind = '', at = new Map<string, string[]>(); i + 1 < l.length; i += 2) {
      if (l[i] !== '0') { at.set(l[i]!, [...(at.get(l[i]!) ?? []), l[i + 1]!]); continue; }
      if (kind === 'LWPOLYLINE') lines.push([at.get('8')![0]!, ...[0, 1].flatMap((k) => ['10', '20'].map((c) => Number(at.get(c)![k])))]);
      if (kind === 'TEXT') words.push(at.get('1')![0]!);
      if (l[i + 1] === 'ENDSEC') break;
      [kind, at] = [l[i + 1]!, new Map()];
    }
    const on = (layer: string): number => lines.filter((x) => x[0] === layer).length;
    // 바닥의 선(2,900)은 뒤 벽의 입면에 하나, 위장의 앞면 700은 세로로 선 보이는 선
    const long = (layer: string, mm: number, up: boolean): number => lines.filter(([k, x0, y0, x1, y1]) => k === layer && Math.abs((up ? y1! - y0! : x1! - x0!) ** 2 - mm ** 2) < 1 && Math.abs(up ? x1! - x0! : y1! - y0!) < 0.01).length;
    expect([[...new Set(lines.map((x) => x[0]))].sort(), on('HIDDEN') > 3, long('VISIBLE', 2900, false) > 0, long('VISIBLE', 700, true) > 1, long('HIDDEN', 900, false) > 0, ['988', '1112', '2900'].map((x) => words.includes(x))]).toEqual([['DIM', 'HIDDEN', 'VISIBLE'], true, true, true, true, [true, false, true]]);
    expect(a.texts('.put-said')).toEqual(['현장-install.dxf']);
  });
  it('고친 차례와 문의 크기, 무엇으로 볼지를 기억하고, 막힌 것과 들지 않는 것을 말한다. 처음 차례로 돌리면 기억도 지운다', async () => {
    const a = await open(made);
    const before = a.order();
    a.f(`up-${[...a.root.querySelectorAll<HTMLElement>('[data-put^="up-"]')].at(-1)!.dataset.put!.slice(3)}`).click();
    await vi.waitFor(() => expect(a.order()).not.toEqual(before), { interval: 5 });
    expect([a.texts('.put-lines .load-note').some((s) => /^먼저 놓을 것: 가구 \d$/.test(s)), a.texts('.put-said'), (document.activeElement as HTMLElement).dataset.put!.startsWith('up-p')]).toEqual([true, ['앞으로 옮겼습니다.'], true]);
    await a.type('w', '690');
    await a.type('h', '없음');
    expect([a.f('h').getAttribute('aria-invalid'), a.texts('#put-error')]).toEqual(['true', ['문의 크기는 0보다 큰 길이로 넣으세요.']]);
    await a.type('h', '2000');
    const says = (x: typeof a): string[] => x.texts('.put-lines .load-note').filter((s) => s.startsWith('드나드는'));
    expect(says(a)).toEqual([]);
    await a.type('w', '490');
    expect(says(a)).toEqual(Array(4).fill(expect.stringMatching(/^드나드는 문\(490 × 2000 mm\)에 들지 않음: 가장 짧은 두 변 500 × \d+ mm$/)));
    const b = await open(made);
    expect([b.order(), says(b).length, b.f('w').value]).toEqual([a.order(), 4, '490']);
    // 상판을 보지 않기로 하면 놓을 것에서 빠진다
    const plate = [...b.root.querySelectorAll<HTMLSelectElement>('[data-put^="as-"]')].find((x) => x.closest('label')!.textContent!.includes('상판'))!;
    await b.type(plate.dataset.put!, 'skip');
    expect(b.texts('.put-sum')).toEqual(['놓을 것 4개 · 가구를 댈 벽면 2곳']);
    b.f('auto').click();
    await vi.waitFor(() => expect((b.f('auto') as unknown as HTMLButtonElement).disabled).toBe(true), { interval: 5 });
    expect(b.furn.kept!.install!.order).toEqual([]);
  });
  it('작업장에서 놓은 것을 표시하고 되돌리고, 고친 파일에서도 이어지며 달라진 부품을 말한다', async () => {
    const a = await open(made);
    await a.shop.open();
    expect(stage().textContent).toBe('설치함차례대로');
    stage().click();
    await vi.waitFor(() => expect(stage().textContent).toBe('설치함5개 남음'), { interval: 5 });
    const row = (name: string): HTMLElement => [...box().querySelectorAll<HTMLElement>('.shop-loads .shop-piece')].find((x) => x.textContent!.includes(name))!;
    row('위장').click();
    row('옆장').click();
    expect([row('옆장').getAttribute('aria-pressed'), stage().textContent, box().querySelector('.shop-said')!.textContent]).toEqual(['true', '설치함3개 남음', expect.stringMatching(/옆장 · 설치함 · 차례에서 앞의 것 \d개가 남음$/)]);
    row('상판').click();
    box().querySelector<HTMLElement>('.shop-undo')!.click();
    expect([stage().textContent, a.texts('.put-sum')]).toEqual(['설치함3개 남음', ['놓을 것 5개 · 가구를 댈 벽면 2곳 · 설치할 것 3개 남음']]);
    const text = a.furn.workText()!;
    a.shop.end();
    // 옆장에 선반을 더한 파일
    const b = await open(changed, 2);
    expect(b.view.lines().filter((x) => x.on).map((x) => x.name.length > 0)).toEqual([true, true]);
    expect(b.texts('.put-sum')).toEqual(['놓을 것 5개 · 가구를 댈 벽면 2곳 · 설치할 것 3개 남음']);
    // 다른 기기로 옮긴 표시
    localStorage.clear();
    const c = await open(made, 3);
    await c.furn.takeWork(text);
    await c.view.ready();
    expect(c.view.lines().filter((x) => x.on).length).toBe(2);
  });
  it('네 언어의 화면과 종이, 작업장에 한국어가 남지 않는다', async () => {
    const bare = (x: string): string => x.replace(/귀장|아래장|옆장|위장|상판|뒷벽|왼벽|현장\.skp|한국어/g, '');
    const was = location.pathname + location.search;
    const korean: string[] = [];
    try {
      for (const lang of ['en', 'de', 'ja', 'zh-CN'] as const) {
        history.replaceState(null, '', `/opencad-skp/${lang}/`);
        const dispose = await installLocalization(document.body);
        const a = await open(made);
        await a.type('w', '490');
        await a.type('h', '2000');
        await a.shop.open();
        stage().click();
        await vi.waitFor(() => expect(/[가-힣]/.test(bare(a.root.textContent! + box().textContent!))).toBe(false), { interval: 5, timeout: 2_000 }).catch(() => korean.push(`${lang}: ${(bare(a.root.textContent! + box().textContent!).match(/[^.·:]*[가-힣][^.·:]*/g) ?? []).slice(0, 5).join(' | ')}`));
        a.shop.end();
        const page = bare((await a.paper()).body.textContent!);
        if (/[가-힣]/.test(page)) korean.push(`${lang} 종이: ${page.match(/[^.·:]*[가-힣][^.·:]*/g)!.slice(0, 5).join(' | ')}`);
        for (const x of off) x();
        off = [];
        dispose();
        document.body.replaceChildren();
        localStorage.clear();
      }
    } finally {
      history.replaceState(null, '', was);
    }
    expect(korean).toEqual([]);
  });
});
