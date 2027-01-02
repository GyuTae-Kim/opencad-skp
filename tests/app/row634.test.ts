// @vitest-environment jsdom
/**
 * 634차: 「이어진 장의 폭 나누기」의 화면(src/app/rowview.ts · rowpaper.ts · rowstore.ts) — 줄을 읽고 새 폭을 넣으면 옆 장이 그만큼 줄고, 상판의 구멍과 벽장까지 따라간 가구를 연다. 안 되면 까닭을 말하고 열지 않는다. 셈은 tests/row634.test.ts. 답은 손으로 셈한 것이다
 */
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import type { FurnView } from '../../src/app/furnview';
import type { Kept } from '../../src/app/keep';
import * as partscsv from '../../src/app/partscsv';
import { PlatesView } from '../../src/app/platesview';
import type { FitAsk, PastAsk, PlateList, RowAsk, SizeAsk } from '../../src/app/protocol';
import { fittedPlates, sceneToPlates, sizedPlates } from '../../src/convert/platesjob';
import type { MeshFile } from '../../src/convert/rules';
import { cabinet, ell, type Group, kitchen, type Part } from '../deedents';
import { type Scene, scopeOf } from '../finishents';
import { rect, rowed, type Solid } from '../rowents';

/** 아래장 600 · 800 · 600(A · B · C)과 이어진 상판, B의 가운데에 구멍 400 × 400. 벽장 600(P, A 위)과 800(Q, B 위)은 아래와 선이 맞았다 */
const wall = (k: string, w: number): Part[] => [[`${k}옆판`, [0, 0, 0], [18, 330, 700]], [`${k}옆판`, [w - 18, 0, 0], [18, 330, 700]], [`${k}밑판`, [18, 0, 0], [w - 36, 330, 18]], [`${k}뒤판`, [18, 310, 18], [w - 36, 9, 682]]];
const GROUPS: Group[] = [['A장', [0, 0, 0], cabinet('A', 600)], ['B장', [600, 0, 0], cabinet('B', 800)], ['C장', [1400, 0, 0], cabinet('C', 600)], ['P장', [0, 230, 1400], wall('P', 600)], ['Q장', [600, 230, 1400], wall('Q', 800)]];
let scene: Scene;
beforeAll(() => { scene = kitchen(GROUPS, [['상판 앞', [0, -20, 720], [2000, 120, 30]], ['상판 뒤', [0, 500, 720], [2000, 80, 30]], ['상판 왼', [0, 100, 720], [800, 400, 30]], ['상판 오', [1200, 100, 720], [800, 400, 30]]]); });
let view: PlatesView;
afterEach(() => { view.drop(); vi.restoreAllMocks(); localStorage.clear(); document.body.replaceChildren(); });
const $ = <E extends HTMLElement = HTMLElement>(q: string): E => { const x = document.querySelector<E>(q); if (!x) throw new Error(`없음 ${q}`); return x; };
const at = <E extends HTMLElement = HTMLInputElement>(k: string): E => $<E>(`[data-lineup="${k}"]`);
const clean = (s: string): string => s.replace(/[\u2066-\u2069]/g, '').replaceAll('\u00a0', ' ');
const texts = (q: string): string[] => [...document.querySelectorAll(q)].map((x) => clean(x.textContent!));
const wait = (f: () => void): Promise<void> => vi.waitFor(f, { interval: 5, timeout: 8000 });
const type = (k: string, v: string): void => { const x = at(k); x.value = v; x.dispatchEvent(new Event('change')); };
const tick = (k: string): void => { const x = at(k); x.checked = !x.checked; x.dispatchEvent(new Event('change')); };
const kept = (): Kept => (view as unknown as { furn: { kept: Kept } }).furn.kept;
const press = async (k: string): Promise<void> => { await wait(() => expect(at<HTMLButtonElement>(k).disabled).toBe(false)); at<HTMLElement>(k).click(); };
const widths = (): string[] => [...document.querySelectorAll('.lineup .row-table tbody tr')].map((tr) => [...tr.children].map((td) => clean(td.textContent!)).join(' | '));
const state = (): string => clean($('.lineup .paint-live > p').textContent!);
let docs = 0;
const open = async (now = scene): Promise<void> => {
  const d: SkpDoc = Object.assign(createDoc('부엌.skp', 1, { scene: now } as never), { id: ++docs });
  d.panelTab = 'plates';
  const root = document.body.appendChild(document.createElement('div'));
  const none = () => null;
  const scope = scopeOf(now);
  view = new PlatesView({ viewer: none, overlay: none, doc: () => d, select: (sel) => { d.selection = sel; view.paint(sel); }, show: () => { root.replaceChildren(); view.render(root); }, notify() {}, track() {}, refresh() {}, fly() {}, camera: none, theme() {}, measuring: () => false, print: () => Promise.resolve(new Uint8Array(32).fill(7).buffer), loaded() {}, failed: (_, __, e) => { throw e; } }, d, { blob: new Blob([]), name: 'a.dxf', ...sceneToPlates(now, 'a.skp', scope) } as unknown as MeshFile);
  d.plates = view;
  Object.assign(view, { makeAs: async (ask: { size: SizeAsk } | { fit: FitAsk | { row: RowAsk }; past?: PastAsk[] }) => ({ blob: new Blob([]), name: 'a.dxf', triangles: 0, meshes: 0, ...((await ('size' in ask ? sizedPlates : fittedPlates)(now, 'a.skp', { ...scope, plates: { ...scope.plates, ...ask } })) as object) }) });
  await view.start();
  $('.plate-lineup').click();
  await wait(() => at('m0-to'));
};
const inner = (): PlateList => (view as unknown as { inner: { view: { list: PlateList } } }).inner.view.list;
const sizes = (names: RegExp): string[] => inner().rows.flatMap((r) => (r.names.some((n) => names.test(n)) ? [`${[...r.names].sort().join('+')} ×${r.count} ${r.size.map((v) => +v.toFixed(1)).join('×')}`] : [])).sort();

it('한 장을 넓히면 고른 옆 장이 그만큼 줄고, 선이 맞은 벽장과 이어진 상판까지 맞춘 가구를 연다', async () => {
  await open();
  // 바닥에 선 줄이 먼저다: A 600 · B 800 · C 600
  await wait(() => expect(widths()).toEqual(['1 | 가구 1 · A장 | 600 mm |  | ', '2 | 가구 3 · B장 | 800 mm |  | ', '3 | 가구 5 · C장 | 600 mm |  | ']));
  expect(state()).toBe('줄의 길이 2000 mm 아직 바꾼 것이 없음');
  type('m0-to', '700');
  await wait(() => expect(state()).toBe('줄의 길이 2000 mm 이대로는 나눌 수 없음'));
  expect(texts('.lineup .niche-bad li')).toEqual(['100 mm 모자랍니다. 「남는 것을 나눔」을 켠 장이 없습니다.']);
  tick('m1-share');
  type('m1-lo', '750');
  // 800에서 100을 빼면 750보다 50 좁다
  await wait(() => expect(texts('.lineup .niche-bad li')).toEqual(['고른 것을 모두 가장 좁게 해도 50 mm 모자람: 2. 가구 3 · B장']));
  expect(at<HTMLButtonElement>('open').disabled).toBe(true);
  type('m1-lo', '650');
  await wait(() => expect(widths()).toEqual(['1 | 가구 1 · A장 | 600 mm | 700 mm | ', '2 | 가구 3 · B장 | 800 mm | 700 mm | +100 mm', '3 | 가구 5 · C장 | 600 mm |  | ', ' | 가구 2 · P장 | 600 mm | 700 mm | ', ' | 가구 4 · Q장 | 800 mm | 700 mm | +100 mm']));
  // 넓어진 것의 가장 넓은 폭은 넣지 않았다
  expect(texts('.lineup .paint-live > ul li')).toEqual(['가장 좁은 폭을 넣지 않아 견주지 않음: 가구 4 · Q장', '가장 넓은 폭을 넣지 않아 견주지 않음: 1. 가구 1 · A장, 가구 2 · P장']);
  await press('open');
  await wait(() => expect(inner().rows.length).toBeGreaterThan(0));
  // 밑판은 폭 − 36. 상판 왼쪽 토막의 끝(800)은 B의 왼 옆판에서 182라 B와 함께 100 가고, 오른쪽 토막의 끝(1,200)은 오른 옆판에서 182라 그대로다
  expect([sizes(/밑판/), sizes(/상판/), kept().deeds, kept().row?.items.map((x) => [x.key, x.to, x.share, x.lo])]).toEqual([
    ['A밑판+B밑판 ×2 664×560×18', 'C밑판 ×1 564×560×18', 'P밑판+Q밑판 ×2 664×330×18'], ['상판 뒤 ×1 2000×80×30', '상판 앞 ×1 2000×120×30', '상판 오 ×1 800×400×30', '상판 왼 ×1 900×400×30'], ['row'], [['u1', 700, false, null], ['u3', null, true, 650]],
  ]);
});

it('지어 보면 달라진 부품만 따로 보이고 CSV로 받는다. 벽장을 빼면 아래만 바뀐다. 고치면 지은 것은 낡는다', async () => {
  await open();
  type('m2-to', '500');
  await wait(() => at('m0-share'));
  tick('m0-share');
  tick('follow');
  await wait(() => expect(widths()).toEqual(['1 | 가구 1 · A장 | 600 mm | 700 mm | ', '2 | 가구 3 · B장 | 800 mm |  | +100 mm', '3 | 가구 5 · C장 | 600 mm | 500 mm | +100 mm']));
  await press('try');
  await wait(() => expect(texts('.lineup .row-cuts .cmp-name')).toContain('A밑판'));
  // A는 밑판 · 뒤판 · 가로대가 100 길어지고 C는 100 짧아진다. 상판 왼쪽 토막은 두 끝이 모두 B를 따라 … 왼쪽 끝은 줄의 끝이라 그대로다
  const rows = texts('.lineup .row-cuts li');
  expect(rows.filter((x) => /밑판/.test(x))).toEqual(['A밑판1개564 × 560 × 18 mm → 664 × 560 × 18 mm', 'C밑판1개564 × 560 × 18 mm → 464 × 560 × 18 mm']);
  const saved = vi.spyOn(partscsv, 'save').mockImplementation(() => {});
  at<HTMLElement>('csv').click();
  const csv = clean(saved.mock.calls[0]![0] as string).split('\r\n');
  const cells = (x: string): string => x.replace(/^\uFEFF/, '').replaceAll('"', '');
  expect([cells(csv[0]!), csv.filter((x) => /A장|A밑판/.test(x)).map(cells), saved.mock.calls[0]![1]]).toEqual(['갈래,이름,개수나 번호,처음,바꾼 뒤,옮긴 거리', ['줄의 폭,가구 1 · A장,1,600 mm,700 mm,', '크기가 달라진 부품,A밑판,1,564 × 560 × 18 mm,664 × 560 × 18 mm,'], '부엌-row-widths.csv']);
  type('m2-to', '520');
  await wait(() => expect(document.querySelectorAll('.lineup .row-cuts li')).toHaveLength(0));
  expect(document.querySelector('[data-lineup="csv"]')).toBeNull();
});

const cab = (k: string, x: number, w: number): Solid[] => [[`${k}왼`, [x, 0, 0], [18, 560, 720]], [`${k}오`, [x + w - 18, 0, 0], [18, 560, 720]], [`${k}밑`, [x + 18, 0, 100], [w - 36, 560, 18]], [`${k}뒤`, [x + 18, 540, 118], [w - 36, 9, 602]]];

it('그 자리에 두기로 한 구멍 밑으로 옆판이 들어오면 까닭을 말하고 열지 않는다. 구멍을 따라가게 하면 연다', async () => {
  // 두 장의 뒤를 덮은 한 장은 A장의 묶음에 들어 있다: 줄의 길이를 따라가야 한다(A장과 함께 늘어나면 1,500이 된다)
  await open(rowed([['A장', [...cab('A', 0, 600), ['덮은 판', [0, 560, 0], [1400, 9, 720]]]], ['B장', cab('B', 600, 800)]], [['상판', [0, -20, 720], [1400, 600, 30], { holes: [rect(700, 100, 1300, 500)] }]]));
  type('m0-to', '700');
  tick('m1-share');
  await press('try');
  // B의 속은 718 ~ 1,382가 되고, 구멍은 가운데를 따라 50 간다
  await wait(() => expect(texts('.lineup .row-holes li > div > span')).toEqual(['상판 · 구멍 600 × 400 mm, 판의 왼쪽 끝에서 가운데까지 1000 mm · 옮김 +50 mm']));
  const stay = (): HTMLInputElement => $<HTMLInputElement>('.lineup .row-holes input');
  stay().click();
  await wait(() => expect(state()).toBe('줄의 길이 1400 mm 이대로는 지을 수 없음'));
  expect([texts('.lineup .niche-bad li'), at<HTMLButtonElement>('open').disabled, stay().checked, kept().row?.flip.length]).toEqual([['상판: 구멍의 밑에 새로 걸림: B왼, 18 mm'], true, true, 1]);
  stay().click();
  await press('open');
  await wait(() => $('.plate-back'));
  expect([sizes(/상판/), sizes(/덮은/)]).toEqual([['상판 ×1 1400×600×30'], ['덮은 판 ×1 1400×720×9']]);
});

it('크기를 바꾼 가구에 이어서 한다', async () => {
  await open();
  // 높이를 760으로 바꾼 C에서 이어 한다: 폭은 그대로라 줄이 깨지지 않는다
  $('.plate-resize').click();
  await wait(() => $('[data-size="unit"]'));
  const unit = $<HTMLSelectElement>('[data-size="unit"]');
  unit.selectedIndex = [...unit.options].findIndex((o) => o.textContent!.includes('C장'));
  unit.dispatchEvent(new Event('change'));
  await wait(() => $('[data-size="to-1"]'));
  const deep = $<HTMLInputElement>('[data-size="to-1"]');
  deep.value = '540';
  deep.dispatchEvent(new Event('change'));
  $('[data-size="go"]').click();
  await wait(() => $('[data-size="all"]'));
  $('[data-size="all"]').click();
  await wait(() => $('.plate-back'));
  await wait(() => $('.plate-lineup'));
  $('.plate-lineup').click();
  await wait(() => at('m0-to'));
  type('m0-to', '660');
  tick('m2-share');
  await press('open');
  await wait(() => expect(texts('.deeds li small').filter(Boolean)).toEqual(['완료', '완료']));
  // C의 밑판: 폭 564 − 60, 깊이 540
  expect([sizes(/C밑판/), sizes(/A밑판/), kept().deeds]).toEqual([['C밑판 ×1 540×504×18'], ['A밑판 ×1 624×560×18'], ['size', 'row']]);
});

it('636차: 귀에서 만나는 옆 벽의 줄도 한 번에 바꾼다. ㄱ자로 이은 상판은 두 벽의 끝까지 가고, 옆 벽이 안 되면 그 줄의 이름으로 말한다', async () => {
  await open(ell());
  expect(at<HTMLSelectElement>('side').options.length).toBe(2);
  at<HTMLSelectElement>('side').selectedIndex = 1;
  at('side').dispatchEvent(new Event('change'));
  await wait(() => at('s0-to'));
  // 귀 쪽 끝은 저절로 그대로라 고를 것이 없다
  expect(document.querySelector('[data-lineup="hold"]')).toBe(null);
  type('m1-to', '900');
  type('long', '1800');
  type('s0-to', '1060');
  await wait(() => expect(texts('.lineup .niche-bad li')).toEqual(['60 mm 모자랍니다. 「남는 것을 나눔」을 켠 장이 없습니다.']));
  type('side-long', '1060');
  await press('open');
  await wait(() => $('.plate-back'));
  // 상판 1,700 × 1,640 → 1,800 × 1,700. 귀의 A장은 그대로다
  expect([sizes(/상판/), sizes(/A밑판/), sizes(/B밑판/), sizes(/C밑판/), kept().row?.side]).toEqual([['상판 ×1 1800×1700×30'], ['A밑판+B밑판 ×2 864×560×18'], ['A밑판+B밑판 ×2 864×560×18'], ['C밑판 ×1 1024×560×18'], { at: kept().row!.side!.at, long: 1060, flip: [] }]);
});
it('639차: 귀의 ㄱ자 장은 귀 쪽 끝을 그대로 두고 폭을 바꾼다. 옆 벽을 따라간 쪽은 그대로다. 그 끝을 옮기게 하면 안 된다고 한다', async () => {
  // 귀의 장: 이 벽을 따라 900, 옆 벽을 따라 900. 깊이 560
  const Z: Parameters<typeof rowed>[1] = [['Z먼', [-18, 0, 0], [18, 560, 720]], ['Z옆', [-900, -340, 0], [560, 18, 720]], ['Z밑', [-900, -322, 100], [882, 882, 18], { ring: [[0, 0], [560, 0], [560, 322], [882, 322], [882, 882], [0, 882]] }], ['Z뒤', [-900, 551, 118], [882, 9, 584]]];
  await open(rowed([['귀의 장', Z], ['A장', cab('A', 0, 600)], ['B장', cab('B', 600, 800)]], []));
  // ㄱ자 장의 앞은 모형으로 알 수 없어 옆 벽 쪽으로 짚었다: 「치수 도면」에서 이 벽 쪽으로 고친다
  expect(texts('.lineup .row-lot .hint')).toEqual([]);
  const { furn } = view as unknown as { furn: FurnView };
  furn.face(furn.units.find((u) => u.no === 1)!, 0);
  await wait(() => expect(texts('.lineup .row-lot .hint')).toEqual(['옆 벽까지 간 귀의 장입니다. 귀 쪽 끝과 옆 벽을 따라간 쪽은 그대로 두고, 이 벽을 따라간 쪽만 늘거나 줄입니다. 옆 벽 쪽을 바꾸려면 「치수 도면」에서 이 장의 앞을 그 벽의 장들과 같은 쪽으로 고르세요.']));
  type('m0-to', '1000');
  type('long', '2400');
  at<HTMLSelectElement>('hold').value = 'right';
  at('hold').dispatchEvent(new Event('change'));
  await wait(() => expect(texts('.lineup .niche-bad li')).toEqual(['1. 가구 1 · 귀의 장: 옆 벽까지 간 귀의 장이라 옮기지 않음. 줄에서 그대로 둘 끝을 귀 쪽으로 고르세요']));
  at<HTMLSelectElement>('hold').value = 'left';
  at('hold').dispatchEvent(new Event('change'));
  await press('open');
  await wait(() => $('.plate-back'));
  expect([sizes(/Z밑/), sizes(/Z옆/), sizes(/A밑$/)]).toEqual([['Z밑 ×1 982×882×18'], ['A오+A왼+B오+B왼+Z먼+Z옆 ×6 720×560×18'], ['A밑 ×1 564×560×18']]);
});
