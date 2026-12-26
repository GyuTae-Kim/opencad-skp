// @vitest-environment jsdom
/**
 * 612차: 원판을 켜는 차례의 화면과 종이(src/app/sawview.ts · nestview.ts · shopview.ts · labelview.ts)와 치수 도면에서 고른 앞(sizeview.ts). 셈은 tests/sequence612.test.ts
 * 여기서는 화면의 글만 읽어 작업자처럼 켠다: 「몇 번에서 나온 어느 조각을, 어느 변을 대고, 몇 mm로」만 보고 자른 네모가 배치도의 부품과 같은지 본다
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { EdgeView } from '../../src/app/edgeview';
import { FurnView } from '../../src/app/furnview';
import { installLocalization } from '../../src/app/i18n';
import { Keep } from '../../src/app/keep';
import { LabelView } from '../../src/app/labelview';
import { NestView } from '../../src/app/nestview';
import type { PlateList } from '../../src/app/protocol';
import { loadSaw, resetSaw, saveSaw } from '../../src/app/sawstore';
import { ShopView } from '../../src/app/shopview';
import { SizeView } from '../../src/app/sizeview';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { cabinet, type Placed, suites } from '../suites';

type Made = { scene: ReturnType<typeof skpToScene>; out: ReturnType<typeof sceneToPlates> };
const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const read = (...l: Placed[]): Made => {
  const scene = skpToScene(suites(l), { name: '장.skp', outline: true, extras: true, smooth: true, fine: true });
  return { scene, out: sceneToPlates(scene, '장.skp', { ...openingScope(scene), plates: { label: '{0}', bar: '{0}', guess: false } }) };
};
let two: Made;
beforeAll(() => { two = read([{ name: '가', boards: cabinet('가', 600, 720, 300) }, [0, 0, 0], I, 1], [{ name: '나', boards: cabinet('나', 800) }, [600, 0, 0], I, 2]); });
let off: (() => void)[] = [];
afterEach(() => {
  for (const f of off.splice(0)) f();
  vi.restoreAllMocks();
  document.body.replaceChildren();
  localStorage.clear();
  resetSaw();
});
let docs = 0;
const open = async ({ scene, out }: Made) => {
  const list = structuredClone(out.plates) as PlateList;
  const d: SkpDoc = Object.assign(createDoc('장.skp', 1, { scene } as never), { id: ++docs });
  const root = document.body.appendChild(document.createElement('div'));
  const edges = new EdgeView(d);
  const furn: FurnView = new FurnView({ changed() {}, show() {}, light() {} }, d, new Keep(Promise.resolve(new Uint8Array(32).fill(7).buffer), d, localStorage));
  const nest: NestView = new NestView({ show: () => { root.replaceChildren(); nest.render(root); }, track() {}, owners: () => furn }, d, edges);
  edges.set(list, out.shapes!);
  nest.set(list, out.shapes!, out.prints ?? null);
  furn.set(list, out.prints ?? null);
  await furn.ready();
  const shop = new ShopView({ show() {}, refresh() {}, light() {}, reveal() {}, stage: () => null, modal() {}, toNest() {} }, d, furn, nest, { works: () => false } as never, edges);
  shop.set(list);
  off.push(() => shop.end());
  nest.render(root);
  const texts = (q: string, at: ParentNode = root): string[] => [...at.querySelectorAll(q)].map((x) => x.textContent!);
  const seat = async (): Promise<void> => { root.querySelector<HTMLElement>('.nest-go')!.click(); await vi.waitFor(() => expect(root.querySelector('.nest-sheets')).not.toBeNull(), { interval: 5 }); };
  const f = (key: string): HTMLInputElement => root.querySelector<HTMLInputElement>(`[data-saw="${key}"]`)!;
  const type = (key: string, v: string): void => { f(key).value = v; f(key).dispatchEvent(new Event('change')); };
  /** 배치도 아래의 차례를 편다 */
  const unfold = (k: number): string[] => { const el = root.querySelectorAll<HTMLDetailsElement>('.saw-order')[k]!; el.open = true; el.dispatchEvent(new Event('toggle')); return texts('.saw-steps > li', el); };
  return { d, list, furn, nest, shop, edges, root, texts, seat, f, type, unfold };
};
type App = Awaited<ReturnType<typeof open>>;
type Rect = [number, number, number, number];
/** 글에 적힌 대로만 자른다. 나온 네모들과, 번호로 부른 부품의 자리 */
function work(steps: readonly string[], [L, W]: readonly [number, number], kerf: number): { got: string[]; moves: number } {
  const at = new Map<string, Rect>([['원판', [0, 0, L, W]]]);
  const got: string[] = [];
  let moves = 0;
  steps.forEach((s, k) => {
    const num = (re: RegExp): number => Number(re.exec(s)![1]!.replaceAll(',', ''));
    const [, from, side] = /(\d+)번에서 (조기대|반대)쪽?/.exec(s) ?? [];
    const key = from ? `${from} ${side}` : '원판';
    const p = at.get(key)!;
    at.delete(key);
    const fence = num(/조기대 ([\d,.]+) mm/);
    if (/mm 옮김/.test(s)) moves++;
    const [, edge] = /(왼쪽|오른쪽|아래쪽|위쪽) 변을 조기대에/.exec(s)!;
    const axis = edge === '왼쪽' || edge === '오른쪽' ? 0 : 1;
    expect(s.includes(axis ? '길이로 켬' : '폭으로 켬')).toBe(true);
    const [kept, left] = [[...p], [...p]] as [Rect, Rect];
    if (edge === '왼쪽' || edge === '아래쪽') [kept[axis + 2], left[axis]] = [p[axis]! + fence, p[axis]! + fence + kerf];
    else [kept[axis], left[axis + 2]] = [p[axis + 2]! - fence, p[axis + 2]! - fence - kerf];
    at.set(`${k + 1} 조기대`, kept);
    at.set(`${k + 1} 반대`, left);
    const no = /→ (\d+)번 /.exec(s);
    if (no) got.push(`${no[1]} @ ${kept.map((v) => Math.round(v)).join(' ')}`);
  });
  return { got: got.sort(), moves };
}
const placed = (a: App, k: number): string[] => a.nest.boardsOf()!.sheets[k]!.pieces.map((p) => `${p.row + 1} @ ${[p.x, p.y, p.x + p.dx, p.y + p.dy].map((v) => Math.round(v)).join(' ')}`).sort();

describe('612차: 켜는 차례의 화면', () => {
  it('글만 보고 켜면 배치도의 부품이 그 자리 그대로 나오고, 조기대를 옮긴 수도 적힌 것과 같다. 고른 것을 기억하고 잘못 친 칸을 말한다', async () => {
    const a = await open(two);
    await a.seat();
    const sheets = a.nest.boardsOf()!.sheets;
    const all = sheets.map((_, k) => work(a.unfold(k), sheets[k]!.size, 4));
    expect(all.map((x) => x.got)).toEqual(sheets.map((_, k) => placed(a, k)));
    expect(all.map((x) => x.moves)).toEqual(a.texts('.saw-order > summary').map((s) => Number(/옮기는 수 (\d+)번/.exec(s)![1])));
    // 톱의 한계
    a.type('far', '500');
    expect([a.unfold(0).filter((s) => s.includes('맞출 수 없습니다')).length > 0, a.unfold(0)[0]]).toEqual([true, expect.stringContaining('곧은 자로')]);
    expect([document.activeElement === a.f('far'), loadSaw(localStorage, 'mm', false).limit.far]).toEqual([true, '500']);
    a.type('far', '멀리');
    expect([a.f('far').getAttribute('aria-invalid'), a.texts('#saw-error'), loadSaw(localStorage, 'mm', false).limit.far]).toEqual(['true', ['0보다 큰 길이를 넣으세요. 비우면 한계가 없습니다.'], '500']);
    a.type('far', '');
    expect(a.f('far').hasAttribute('aria-invalid')).toBe(false);
    a.type('stack', '21');
    expect(a.f('stack').getAttribute('aria-invalid')).toBe('true');
    // 소수점을 쓰는 법이 다른 언어에서도 같은 길이다
    saveSaw(localStorage, 'mm', false, { first: 'rip', limit: { far: '1300.5', long: '' }, tidy: true, print: true, stack: 3 });
    expect([loadSaw(localStorage, 'mm', true), loadSaw(localStorage, 'in', false).limit.far]).toEqual([{ first: 'rip', limit: { far: '1300,5', long: '' }, tidy: true, print: true, stack: 3 }, '']);
  });
  it('작업장 화면에서 걸음을 넘기면 다 나온 부품만 「잘랐음」이 되고, 되돌리면 그 걸음으로 돌아온다. 자르기 시작한 원판은 고른 것을 바꿔도 본 차례 그대로이고 종이와 이름표에도 그 번호다', async () => {
    const a = await open(two);
    await a.seat();
    const before = a.unfold(0);
    await a.shop.open();
    const box = document.querySelector<HTMLElement>('.shop')!;
    const press = (q: string): void => box.querySelector<HTMLElement>(q)!.click();
    const cut = (): number => a.furn.marked()?.list.length ?? 0;
    press('.shop-saw');
    const seen: [string, number][] = [];
    for (let k = 0; k < 40 && !cut(); k++) { seen.push([a.texts('.shop-saw-fence strong', box)[0]!, cut()]); press('.saw-go'); }
    // 부품이 처음 나오는 걸음까지 온 것이다: 그 앞의 걸음에서는 표시하지 않았다
    const first = before.findIndex((s) => /→ \d+번 |\| \d+번 /.test(s));
    expect([seen.length, seen.map((x) => x[1])]).toEqual([first + 1, seen.map(() => 0)]);
    expect(seen.every(([s], k) => before[k]!.includes(s))).toBe(true);
    const at = a.texts('.shop-saw-no', box)[0];
    expect(at).toBe(`${first + 2}번 걸음 / ${before.length}`);
    press('.shop-undo');
    expect([cut(), a.texts('.shop-saw-no', box)[0]]).toEqual([0, `${first + 1}번 걸음 / ${before.length}`]);
    press('.saw-go');
    // 다른 쪽부터로 고쳐도 굳은 원판은 그대로다
    a.type('first', 'cross');
    a.type('long', '1300');
    const strip = (l: readonly string[]): string[] => l.map((s) => /^\d+ 조기대 [\d,.]+ mm/.exec(s)?.[0] ?? s);
    expect(strip(a.unfold(0))).toEqual(strip(before));
    a.f('print').click();
    const steps = a.nest.pack();
    let r = steps.next();
    while (!r.done) r = steps.next();
    const li = r.value!.querySelectorAll('.nest-sheets > li')[0]!;
    expect([li.querySelectorAll('.saw-no').length, strip(a.texts('.saw-steps > li', li))]).toEqual([before.length, strip(before)]);
    // 614차: 배치 CSV와 DXF에도 같은 번호다. 켜는 줄마다 하나씩
    const blobs: Blob[] = [];
    const url = URL as { createObjectURL?: unknown; revokeObjectURL?: unknown };
    Object.assign(url, { createObjectURL: (x: Blob) => (blobs.push(x), 'blob:a.test/1'), revokeObjectURL() {} });
    off.push(() => { delete url.createObjectURL; delete url.revokeObjectURL; });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const text = (x: Blob): Promise<string> => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.readAsText(x); });
    a.root.querySelector<HTMLElement>('.nest-csv')!.click();
    a.root.querySelector<HTMLElement>('.nest-dxf')!.click();
    await vi.waitFor(() => expect(blobs.length).toBe(2), { interval: 5 });
    const [head, ...lines] = (await text(blobs[0]!)).trim().split('\r\n').map((x) => x.replaceAll('"', '').split(','));
    const of = a.nest.matchOf();
    const told = a.nest.boardsOf()!.sheets.flatMap((s) => s.pieces.map((p) => /걸음 (\d+)/.exec(of(p.row, p.nth))?.[1] ?? '')).sort();
    expect([head!.at(-1), lines.filter((x) => x[1]).map((x) => x.at(-1)).sort(), lines.filter((x) => !x[1]).every((x) => Number(x.at(-1)) > 0)]).toEqual(['켜는 걸음', told, true]);
    const dxf = (await text(blobs[1]!)).split('\n').map((x) => x.trim());
    expect(dxf.filter((x, k) => x === 'SAW' && dxf[k - 1] === '8').length).toBe(a.nest.boardsOf()!.sheets.reduce((n, _, k) => n + a.unfold(k).length, 0));
    const labels = new LabelView(a.d, () => false, a.edges, undefined, () => a.furn, undefined, undefined, undefined, () => a.nest.matchOf());
    labels.set(a.list, []);
    const form = document.body.appendChild(document.createElement('div'));
    labels.render(form);
    expect(a.texts('.label-unit', form)[0]).toMatch(/^원판 \d+ 걸음 \d+/);
  });
  it('613차: 굳은 원판의 남는 토막부터 쓰면 앞의 부품과 걸음은 그대로이고 새 부품이 그 토막 안에 놓여 걸음이 이어진다. 표시를 푼 토막은 쓰지 않는다', async () => {
    const a = await open(two);
    expect(a.root.querySelector('.nest-spare')).toBeNull();
    await a.seat();
    // 가장 덜 찬 원판을 자르기 시작한다
    const sheets = a.nest.boardsOf()!.sheets;
    const area = (k: number): number => sheets[k]!.pieces.reduce((s, p) => s + p.dx * p.dy, 0);
    const k = sheets.reduce((m, _, i) => (area(i) < area(m) ? i : m), 0);
    const { no, pieces } = sheets[k]!;
    const steps = a.unfold(k);
    const strip = (l: readonly string[]): string[] => l.map((s) => /^\d+ 조기대 [\d,.]+ mm/.exec(s)?.[0] ?? s);
    const { row, nth } = pieces[0]!;
    a.furn.tick({ list: [{ ...a.furn.pieces().id(row, nth), no: a.furn.pieces().rows[row]!.no, unit: 0, mask: 1 }], laid: a.nest.record()! });
    const rest = a.nest.record()!.sheets.find((x) => x.no === no)!.rest;
    const draw = (): void => { a.root.replaceChildren(); a.nest.render(a.root); };
    const tick = (q: string): void => a.root.querySelector<HTMLInputElement>(q)!.click();
    const now = (): typeof pieces => a.nest.boardsOf()!.sheets.find((x) => x.no === no)!.pieces;
    draw();
    expect(a.texts('.nest-rest-list label')[0]).toMatch(new RegExp(`^${no}번 원판에서 남는 토막 [\\d,.]+ × [\\d,.]+ mm$`));
    // 모두 쓰지 않기로 하면 전과 같다
    tick('.nest-spare');
    for (const x of a.root.querySelectorAll<HTMLElement>('.nest-rest-on')) x.click();
    await a.seat();
    expect(now().length).toBe(pieces.length);
    for (const x of a.root.querySelectorAll<HTMLElement>('.nest-rest-on')) x.click();
    await a.seat();
    const more = now().slice(pieces.length);
    expect([now().slice(0, pieces.length).map((p) => [p.row, p.nth, p.x, p.y]), more.length > 0]).toEqual([pieces.map((p) => [p.row, p.nth, p.x, p.y]), true]);
    expect(more.every((p) => rest.some(([x, y, w, h]) => p.x >= x - 0.01 && p.y >= y - 0.01 && p.x + p.dx <= x + w + 0.03 && p.y + p.dy <= y + h + 0.03))).toBe(true);
    const at = a.nest.boardsOf()!.sheets.findIndex((x) => x.no === no);
    const next = a.unfold(at);
    expect([strip(next.slice(0, steps.length)), next.length > steps.length]).toEqual([strip(steps), true]);
    expect(work(next, sheets[k]!.size, 4).got).toEqual(placed(a, at));
    expect(a.nest.boardsOf()!.sheets.reduce((n, s) => n + s.pieces.length, 0)).toBe(sheets.reduce((n, s) => n + s.pieces.length, 0));
  });
  it('부품과 자리가 모두 같은 원판만 겹쳐 켜고, 한 번에 두 장의 부품을 표시한다', async () => {
    const a = await open(two);
    // 원판 하나에 옆판이 둘만 들게 좁혀 같은 원판을 만든다
    const put = (q: string, v: string): void => { const x = a.root.querySelector<HTMLInputElement>(q)!; x.value = v; x.dispatchEvent(new Event('input')); };
    put('[data-nest="length"]', '740');
    put('[data-nest="width"]', '1220');
    await a.seat();
    a.type('stack', '2');
    const sheets = a.nest.boardsOf()!.sheets;
    const key = (k: number): string => JSON.stringify(sheets[k]!.pieces.map((p) => [p.row, p.x, p.y, p.dx, p.dy]));
    const pair = sheets.findIndex((_, k) => k > 0 && key(k) === key(k - 1));
    expect(pair).toBeGreaterThan(0);
    const saw = sheets.map((s) => s.saw!());
    // 짝이 없는 원판은 혼자다
    expect(saw.map((s, k) => s.nos.length === 2 === sheets.some((_, j) => j !== k && key(j) === key(k)))).toEqual(sheets.map(() => true));
    const own = saw[pair]!.pieces.flat();
    expect([own.length, new Set(own.map(String)).size]).toEqual([2 * sheets[pair]!.pieces.length, 2 * sheets[pair]!.pieces.length]);
    // 하나만 자르기 시작했으면 함께 켤 수 없다
    const { row, nth } = sheets[pair]!.pieces[0]!;
    a.furn.tick({ list: [{ ...a.furn.pieces().id(row, nth), no: a.furn.pieces().rows[row]!.no, unit: 0, mask: 1 }], laid: a.nest.record()! });
    const now = a.nest.boardsOf()!.sheets.map((s) => s.saw!().nos.length);
    expect([now[pair], now.reduce((n, x) => n + x, 0) < saw.reduce((n, s) => n + s.nos.length, 0)]).toEqual([1, true]);
    // 한 번에 두 장까지다
    a.type('stack', '1');
    expect(a.nest.boardsOf()!.sheets.every((s) => s.saw!().nos.length === 1)).toBe(true);
    a.furn.tick({ list: [] });
    a.type('stack', '20');
    const every = a.nest.boardsOf()!.sheets.map((_, k) => sheets.filter((_, j) => key(j) === key(k)).length);
    expect(a.nest.boardsOf()!.sheets.map((s) => s.saw!().nos.length)).toEqual(every);
    a.type('stack', '2');
    expect(a.nest.boardsOf()!.sheets.every((s) => s.saw!().nos.length <= 2)).toBe(true);
    expect(a.texts('.saw-twin')[0]).toBe(`${sheets[pair - 1]!.no}번 원판과 겹쳐 켭니다. 차례는 ${sheets[pair - 1]!.no}번 원판에 있습니다.`);
  });
  it.each(['en', 'de', 'ja', 'zh-CN'])('%s: 걸음과 작업장, 종이에 한국어가 남지 않는다', async (code) => {
    const back = location.pathname;
    let dispose: (() => void) | undefined;
    try {
      history.replaceState(null, '', `/opencad-skp/${code}/`);
      dispose = await installLocalization(document.body);
      const a = await open(two);
      await a.seat();
      a.f('print').click();
      a.type('far', '500');
      a.type('stack', '없음');
      a.unfold(0);
      a.f('fold').click();
      await a.shop.open();
      const box = document.querySelector<HTMLElement>('.shop')!;
      const steps = a.nest.pack();
      let r = steps.next();
      while (!r.done) r = steps.next();
      // 부품의 이름은 파일의 것이다
      const words = (x: HTMLElement): string | undefined => x.textContent!.replace(/[가나]-[옆밑윗뒤선][판반]/g, '').match(/[^.]{0,30}[가-힣]+[^.]{0,20}/)?.[0];
      const clean = async (x: () => HTMLElement): Promise<void> => vi.waitFor(() => expect(words(x())).toBe(undefined), { interval: 5 });
      await clean(() => a.root.querySelector<HTMLElement>('.nest-out')!);
      expect([...r.value!.querySelectorAll<HTMLElement>('.saw-steps, .saw-sum, .nest-sheets .hint[data-i18n-skip]')].flatMap((x) => words(x) ?? [])).toEqual([]);
      box.querySelector<HTMLElement>('.shop-saw')!.click();
      for (const k of [0, 1, 2]) {
        if (k) box.querySelector<HTMLElement>('.saw-go')!.click();
        await clean(() => box);
      }
    } finally {
      dispose?.();
      history.replaceState(null, '', back);
    }
  });
});
describe('612차: 가구가 하나뿐인 모형의 치수 도면', () => {
  it('앱이 찾은 앞에서 그리고, 고친 앞은 다시 열어도 그대로다', async () => {
    // 뒤가 3D 보기의 앞을 보는 장: 앱은 트인 쪽을 앞으로 본다
    const back = read([{ name: '가', boards: cabinet('가', 600, 720, 300) }, [0, 0, 0], [-1, 0, 0, 0, -1, 0, 0, 0, 1], 1]);
    const draw = async () => {
      const a = await open(back);
      const view = new SizeView(a.d, () => {}, a.furn);
      view.set(a.list);
      view.open();
      const root = document.body.appendChild(document.createElement('div'));
      view.render(root);
      const front = (): HTMLSelectElement => root.querySelector<HTMLSelectElement>('[data-size="front"]')!;
      const drawn = (): Promise<void> => vi.waitFor(() => expect(root.querySelector<HTMLElement>('.size-show')!.hidden).toBe(false), { interval: 5 });
      await drawn();
      return { a, front, drawn };
    };
    const x = await draw();
    expect([x.a.furn.units.length, x.front().value]).toEqual([0, '2']);
    x.front().value = '1';
    x.front().dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(x.a.furn.sideOf(x.a.furn.whole)).toBe(1), { interval: 5 });
    await x.drawn();
    expect((await draw()).front().value).toBe('1');
  });
});
