// @vitest-environment jsdom
/**
 * 599차: 「판 부품」 탭의 재단 의뢰표의 화면(src/app/orderview.ts)과 서식을 기억하고 주고받는 곳(orderstore.ts). 셈과 엑셀 파일은 tests/convert/order599.test.ts, 앱에 이은 것은 tests/app/apart589.test.ts
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDoc } from '../../src/app/doc';
import { resetEdges, saveEdge, saveThick } from '../../src/app/edgestore';
import { EdgeView } from '../../src/app/edgeview';
import { installLocalization } from '../../src/app/i18n';
import { editOrders, loadOrders, ORDER_KEY, orderFile, readOrder, resetOrders } from '../../src/app/orderstore';
import { OrderView } from '../../src/app/orderview';
import type { PlateList } from '../../src/app/protocol';
import type { Picks } from '../../src/app/recut';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { readZipDirectory, readZipItem } from '../../src/zip';
import { rect, T, I, spin } from '../plateents';
import { panelEnts } from '../riments';
import { type Model, type V, vffOf } from '../twowriters';

/** 700 × 300 선반 셋: 아래쪽 변과 왼쪽 변에 띠, 위쪽 변은 반만. 이름은 수식으로 읽힐 글이다 */
const READ = ((): (() => { scene: ReturnType<typeof skpToScene>; out: ReturnType<typeof sceneToPlates> }) => {
  let got: { scene: ReturnType<typeof skpToScene>; out: ReturnType<typeof sceneToPlates> } | null = null;
  return () => {
    if (!got) {
      const outline = [...rect(700, 300)];
      outline.splice(3, 0, [350, 300]);
      const ents = panelEnts({ outline, levels: [{ z: 0 }, { z: 18 }], paint: [1, 0, 1, 0, 1].map((out) => [{ out }]), top: { out: 0 }, bottom: { out: 0 } });
      const file = vffOf({ materials: ['참나무', '띠'].map((name, i) => ({ name, rgb: [90 * i, 90, 90] as V })), defs: [{ name: '=선반', kind: 'component', ents }], root: { insts: [0, 1, 2].map((k) => ({ kind: 'component', def: 0, m: T(k ? I : spin(90), 0, 0, 400 * k) })) }, options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]] } as unknown as Model);
      const scene = skpToScene(file, { name: '의뢰.skp', outline: true, extras: true, smooth: true, fine: true, placements: true });
      got = { scene, out: sceneToPlates(scene, '의뢰.skp', { ...openingScope(scene), plates: { label: '{0}', guess: false } }) };
    }
    return got;
  };
})();
afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
  localStorage.clear();
  resetEdges();
  resetOrders();
});
const open = (picks: Picks | null = null, free = false) => {
  const { scene, out } = READ();
  const d = createDoc('의뢰.skp', 1, { scene } as never);
  const edges = new EdgeView(d);
  edges.set(out.plates as PlateList, out.shapes!);
  const calls: string[] = [];
  const turn = { free };
  const view = new OrderView({ nest: { free: () => turn.free }, out: () => calls.push('번호'), track: (f) => calls.push(f) }, d, edges, { picks: () => picks, notice: () => [] }, { units: [], owner: () => null, ready: () => Promise.resolve(false), pin: () => undefined });
  view.set(out.plates as PlateList, out.shapes!);
  const root = document.body.appendChild(document.createElement('div'));
  const show = (): void => { root.replaceChildren(); view.render(root); };
  show();
  const $ = <E extends HTMLElement = HTMLInputElement>(id: string): E => root.querySelector<E>(`[data-order="${id}"]`)!;
  const set = (id: string, v: string): void => { const x = $(id); x.value = v; x.dispatchEvent(new Event(x instanceof HTMLSelectElement ? 'change' : 'input')); };
  const table = (): string[] => [...root.querySelectorAll('.order-table tr')].map((r) => [...r.children].map((c) => c.textContent).join('|'));
  return { view, root, show, $, set, table, calls, turn, all: (q: string) => [...root.querySelectorAll(q)].map((x) => x.textContent!) };
};
/** jsdom의 Blob에는 arrayBuffer가 없다 */
const bytes = (b: Blob): Promise<Uint8Array> => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(new Uint8Array(r.result as ArrayBuffer)); r.readAsArrayBuffer(b); });
const tapes = (thick = 1): void => { saveEdge(localStorage, '띠', true); saveThick(localStorage, '띠', thick); };

describe('599차: 재단 의뢰표의 화면', () => {
  it('목록과 같은 재단 크기와 결, 변마다의 엣지를 적는다. 고른 부품만 쓰면 그것만이다', () => {
    expect(open().all('.order-warns li')).toContain('엣지로 고른 재질이 없어 엣지 칸이 비었습니다. 「옆면 재질과 엣지」에서 고르세요.');
    tapes();
    const { table, all, show, turn } = open();
    const [head, row] = table();
    // 재단 크기를 셈하지 못한 까닭(변의 일부)이 비고에 있고, 크기는 비운다
    expect([head, all('.order-sum')]).toEqual(['번호|이름|재질|두께|재단 길이|재단 폭|개수|결|위쪽 변 엣지|아래쪽 변 엣지|왼쪽 변 엣지|오른쪽 변 엣지|비고', ['줄 1개 · 부품 3개']]);
    const cells = row!.split('|');
    expect([cells.slice(0, 8), cells.slice(8, 10).sort(), cells.slice(10, 12).sort(), cells[12]]).toEqual([['1', '=선반', '참나무', '18', '', '', '3', '길이 방향'], ['띠', '띠(일부)'], ['', '띠'], '재단 크기를 셈하지 못함(변의 일부에만 엣지가 있음)']);
    turn.free = true;
    show();
    expect(table()[1]).toContain('|3|방향 상관없음|');
    expect(open(new Map([[0, [2]]])).all('.order-sum')).toEqual(['줄 1개 · 부품 1개']);
  });
  it('칸을 고르고 옮기고 지우고 머리 글과 재질의 이름을 고치면 앞줄이 따라 바뀌고, 다시 열어도 그대로다', () => {
    const { $, set, table, show, root } = open();
    for (let n = 13; n > 3; n--) $('del-3').click();
    expect([table(), document.activeElement]).toEqual([['번호|이름|재질', '1|=선반|참나무'], $('del-2')]);
    $('up-2').click();
    expect([table()[0], document.activeElement]).toEqual(['번호|재질|이름', $('up-1')]);
    $('up-1').click();
    // 맨 위에서는 위로 단추를 누를 수 없으므로 아래로 단추로
    expect([table()[0], document.activeElement, $<HTMLButtonElement>('up-0').disabled]).toEqual(['재질|번호|이름', $('down-0'), true]);
    $('col-add').click();
    expect(document.activeElement).toBe($('what-3'));
    set('what-3', 'text');
    set('text-3', '의뢰인');
    set('head-3', '주문한 사람');
    set('head-0', 'Material');
    set('mat-0', '업체 참나무');
    const now = ['Material|번호|이름|주문한 사람', '업체 참나무|1|=선반|의뢰인'];
    expect(table()).toEqual(now);
    // 파일의 재질 이름은 두지 않는다
    expect([localStorage.getItem(ORDER_KEY)!.includes('"참나무"'), localStorage.getItem(ORDER_KEY)!.includes('업체 참나무')]).toEqual([false, true]);
    // 처음에는 고치는 데를 펴서 보이고, 기억한 서식이 있으면 접어 둔다
    const folded = (x: HTMLElement): boolean => !x.querySelector<HTMLDetailsElement>('details.order-edit')!.open;
    expect(folded(root)).toBe(false);
    root.replaceChildren();
    show();
    const again = open();
    expect([table(), again.table(), folded(again.root)]).toEqual([now, now, true]);
    const bare = $('bare');
    bare.checked = false;
    bare.dispatchEvent(new Event('change'));
    expect(table()).toEqual(now.slice(1));
  });
  it('엑셀 파일과 CSV, 복사한 글이 같은 표다. CSV와 복사한 글에서만 수식으로 읽힐 글을 막는다', async () => {
    tapes();
    const { view, $, set, calls, turn, all } = open();
    for (let n = 13; n > 3; n--) $('del-3').click();
    set('what-2', 'grain');
    const files: [string, Blob][] = [];
    vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => (files.push(['', b as Blob]), 'blob:a'));
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { files.at(-1)![0] = this.download; });
    // 다른 묶음에서 결을 고쳐도 저장한 것은 지금의 것이다
    turn.free = true;
    $('csv').click();
    $('xlsx').click();
    await vi.waitFor(() => expect(files.length).toBe(2), { interval: 5 });
    expect([files.map((x) => x[0]), new TextDecoder('utf-8', { ignoreBOM: true }).decode(await bytes(files[0]![1])).slice(1), view.paste()]).toEqual([['의뢰-order.csv', '의뢰-order.xlsx'], '"번호","이름","결"\r\n1,"\'=선반","방향 상관없음"\r\n', "번호\t이름\t결\r\n1\t'=선반\t방향 상관없음"]);
    const b = await bytes(files[1]![1]);
    const sheet = new TextDecoder().decode(readZipItem(b, readZipDirectory(b)!.find((x) => x.name.endsWith('sheet1.xml'))!));
    expect([...new DOMParser().parseFromString(sheet, 'text/xml').getElementsByTagName('c')].map((c) => c.textContent)).toEqual(['번호', '이름', '결', '1', '=선반', '방향 상관없음']);
    // 번호를 적은 파일을 내보냈으니 번호를 기억하게 한다
    expect([calls, all('.order-said p')]).toEqual([['csv', '번호', 'csv', '번호'], ['의뢰-order.xlsx']]);
  });
  it('서식을 더하고 지우고 되돌리고 파일로 주고받는다', async () => {
    const { $, set, root, all } = open();
    set('name', 'A 재단');
    $('form-add').click();
    expect([[...$<HTMLSelectElement>('form').options].map((o) => o.text), $('name').value, document.activeElement]).toEqual([['A 재단', '서식 2'], '서식 2', $('name')]);
    $('form-del').click();
    expect([$('name').value, all('.order-said p'), document.activeElement]).toEqual(['A 재단', ['서식을 지웠습니다: 서식 2'], $('form-back')]);
    $('form-back').click();
    expect([$('name').value, $('form-back')]).toEqual(['서식 2', null]);
    // 하나뿐인 것을 지웠다 되돌리면 그사이 놓인 처음 서식은 남지 않는다
    $('form-del').click();
    $('form-del').click();
    expect(loadOrders(localStorage).forms.map((f) => [f.id, f.name])).toEqual([['first', '']]);
    $('form-back').click();
    expect(loadOrders(localStorage).forms.map((f) => f.name)).toEqual(['A 재단']);
    const kept = loadOrders(localStorage).forms[0]!;
    const got = readOrder(`\ufeff${orderFile(kept)}`)!;
    expect(got).toEqual(kept);
    const pick = async (s: string): Promise<void> => {
      let input: HTMLInputElement | null = null;
      const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (this: HTMLInputElement) { input = this; });
      $('form-in').click();
      click.mockRestore();
      Object.defineProperty(input!, 'files', { value: [Object.assign(new File([s], 'a.json'), { text: async () => s })] });
      input!.dispatchEvent(new Event('change'));
    };
    await pick(orderFile({ ...kept, name: '받은 서식' }));
    await vi.waitFor(() => expect($('name').value).toBe('받은 서식'), { interval: 5 });
    await pick('{}');
    await vi.waitFor(() => expect(root.querySelector('.order-said')!.textContent).toBe('이 앱에서 저장한 서식 파일이 아니거나 읽을 칸이 없습니다. 바뀐 것은 없습니다.'), { interval: 5 });
    expect(loadOrders(localStorage).forms.map((f) => f.name)).toEqual(['A 재단', '받은 서식']);
  });
  it('읽은 서식은 하나씩 확인한다. 새 판이 적은 것은 건드리지 않고, 저장이 막히면 이 창에서만 쓴다', () => {
    const made = readOrder(JSON.stringify({ app: 'opencad-skp', type: 'order', v: 1, form: { name: 3, cols: [['no', '번호'], ['toString', 'x'], ['text', 5, '글'], 'a'], lines: 'x', unit: 'cm', mats: [['zz', 'a'], ['0123abcd', '가'], ['0123abce', 1]] } }))!;
    expect([made.name, made.cols, made.lines, made.unit, [...made.mats]]).toEqual(['', [{ what: 'no', head: '번호' }, { what: 'text', head: '', text: '글' }], 'part', 'cm', [['0123abcd', '가']]]);
    expect(['', 'null', '[]', orderFile(made).replace('"order"', '"prices"'), orderFile(made).replace(/"cols": \[[^]*\],\n {2}"lines"/, '"cols": [],\n  "lines"')].map(readOrder)).toEqual([null, null, null, null, null]);
    const newer = JSON.stringify({ v: 2, l: [{ id: 'z' }] });
    localStorage.setItem(ORDER_KEY, newer);
    const { set, all, table } = open();
    set('head-0', 'No');
    expect([localStorage.getItem(ORDER_KEY), table()[0]!.slice(0, 5), all('.order-said p')]).toEqual([newer, 'No|이름', ['서식을 이 브라우저에 기억하지 못했습니다. 이 창에서만 씁니다.']]);
    resetOrders();
    localStorage.setItem(ORDER_KEY, JSON.stringify({ v: 1, later: 7 }));
    expect([editOrders(localStorage, (o) => { o.forms[0]!.name = '가'; }), JSON.parse(localStorage.getItem(ORDER_KEY)!).later]).toEqual([true, 7]);
  });
  it.each([['en', 'Cut-to-size order'], ['de', 'Zuschnittauftrag'], ['ja', 'カット依頼表'], ['zh-CN', '开料委托单']])('%s 화면과 CSV에 한국어가 남지 않는다', async (code, title) => {
    const back = location.pathname;
    let dispose: (() => void) | undefined;
    tapes();
    try {
      history.replaceState(null, '', `/opencad-skp/${code}/`);
      dispose = await installLocalization(document.body);
      const { root, set, view } = open();
      for (const [id, v] of [['what-0', 'furn'], ['edge', 'mark'], ['split', 'mat'], ['digits', '.0'], ['name', 'A']]) set(id!, v!);
      const left = (): string | undefined => `${root.textContent} ${[...root.querySelectorAll('[aria-label], [placeholder]')].map((x) => `${x.getAttribute('aria-label')} ${x.getAttribute('placeholder')}`).join(' ')} ${view.csv()}`.replace(/참나무|띠|=선반/g, '').match(/[^.]{0,30}[가-힣]+/)?.[0];
      await vi.waitFor(() => expect(left()).toBe(undefined), { timeout: 1000, interval: 5 });
      expect(root.querySelector('h3')!.textContent).toContain(title);
    } finally {
      dispose?.();
      history.replaceState(null, '', back);
    }
  });
});
