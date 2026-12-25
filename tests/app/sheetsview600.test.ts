// @vitest-environment jsdom
/**
 * 600차: 「도면」 탭의 화면(src/app/sheetsview.ts)과 인쇄할 쪽(sheetlay.ts). 선의 셈은 tests/convert/sheet600.test.ts, 음영 그림은 GL이 있어야 해서 실제 크롬으로만 본다
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDoc } from '../../src/app/doc';
import { installLocalization } from '../../src/app/i18n';
import { SheetsView } from '../../src/app/sheetsview';
import { resetSheets, SHEETS_KEY } from '../../src/app/sheetstore';
import { skpToScene } from '../../src/index';
import { readZipDirectory, readZipItem } from '../../src/zip';
import { sheetFile, tiltedFile } from '../sheetents';

const SCENES = [true, false].map((pages) => skpToScene(sheetFile(pages), { name: 'a.skp', outline: true, extras: true, smooth: true }));
const printed: HTMLElement[] = [];
afterEach(() => {
  window.dispatchEvent(new Event('afterprint'));
  vi.restoreAllMocks();
  document.body.replaceChildren();
  localStorage.clear();
  resetSheets();
  printed.length = 0;
});
const open = async (pages = true, scene = SCENES[pages ? 0 : 1]!) => {
  const d = createDoc('집.skp', 1, { scene } as never);
  const calls: string[] = [];
  const viewer = { getCamera: () => ({ target: [0, 0, 0], distance: 1000, yaw: 0, pitch: 0, projection: 'perspective', fovY: 0.6 }), fitBounds: scene.bounds! };
  const view = new SheetsView({ viewer: () => viewer as never, cuts: () => [], restore: () => undefined, track: (k) => calls.push(k) }, d);
  const root = document.body.appendChild(document.createElement('div'));
  const show = (): void => { root.replaceChildren(); view.render(root); };
  show();
  vi.spyOn(window, 'print').mockImplementation(() => void printed.push(document.querySelector<HTMLElement>('.print-sheets')!));
  const $ = <E extends HTMLElement = HTMLInputElement>(id: string): E => root.querySelector<E>(`[data-sheet="${id}"]`)!;
  const set = (id: string, v: string | boolean): void => { const x = $(id); if (typeof v === 'string') x.value = v; else x.checked = v; x.dispatchEvent(new Event(x instanceof HTMLSelectElement || typeof v === 'boolean' ? 'change' : 'input')); };
  const all = (q: string, at: ParentNode = root): string[] => [...at.querySelectorAll(q)].map((x) => x.textContent!);
  /** 범위를 다 재어 축척이 나올 때까지 */
  const ready = (): Promise<void> => vi.waitFor(() => expect(all('.sheet-about').join()).not.toMatch(/셈하는 중/), { interval: 5 });
  await ready();
  return { view, d, root, show, $, set, all, calls, ready, viewer };
};
const bytes = (b: Blob): Promise<Uint8Array> => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(new Uint8Array(r.result as ArrayBuffer)); r.readAsArrayBuffer(b); });

describe('600차: 도면 탭', () => {
  it('장면마다의 축척과 까닭을 적고, 고른 것을 기억한다', async () => {
    const { $, set, all, root } = await open();
    expect([all('.sheet-row .name'), all('.sheet-about'), all('.sheet-said p'), $('kind-2').value, $('scale-2')]).toEqual([['정면도', '=단면', '투시', '정면도'], ['축척 1:10', '축척 1:5 · 단면으로 자름 · 보는 방향으로 놓인 치수 1개는 적지 않음', '축척 없음: 원근으로 본 장면', '축척 1:2'], ['그림 4개, 모두 5쪽'], 'shade', null]);
    set('scale-0', '1:2');
    expect(all('.sheet-about')[0]).toBe('축척 1:2 · 종이를 넘어 가운데만 나옵니다. 1:10이면 다 들어갑니다');
    set('scale-0', 'own');
    set('own-0', '십오');
    expect([all('.sheet-about')[0], $('own-0').getAttribute('aria-invalid'), $<HTMLButtonElement>('print').disabled]).toEqual(['축척을 1:25처럼 적으세요.', 'true', true]);
    set('own-0', '1:15');
    expect([all('.sheet-about')[0], $<HTMLButtonElement>('print').disabled]).toEqual(['축척 1:15', false]);
    $('down-0').click();
    expect([all('.sheet-row .name'), document.activeElement]).toEqual([['=단면', '정면도', '투시', '정면도'], $('down-1')]);
    $('up-1').click();
    // 맨 위에서는 위로 단추를 누를 수 없다
    expect(document.activeElement).toBe($('down-0'));
    set('on-2', false);
    set('job', '101호');
    set('title-1', '주단면도');
    set('per', '2');
    set('index', false);
    expect(all('.sheet-said p')).toEqual(['그림 3개, 모두 2쪽']);
    expect([localStorage.getItem(SHEETS_KEY)!.includes('집.skp'), localStorage.getItem(SHEETS_KEY)!.includes('=단면')]).toEqual([false, false]);
    root.remove();
    const again = await open();
    expect([again.$('job').value, again.$('title-1').value, again.$('own-0').value, again.$('on-2').checked, again.all('.sheet-said p')]).toEqual(['101호', '주단면도', '1:15', false, ['그림 3개, 모두 2쪽']]);
    for (const k of [0, 1, 3]) again.set(`on-${k}`, false);
    expect([again.all('.nest-error'), again.$<HTMLButtonElement>('print').disabled]).toEqual([['넣을 장면을 하나 이상 고르세요.'], true]);
  });
  it('목록과 표제란, 그림 이름을 넣어 인쇄한다. 방향이 바뀌면 새 장이다', async () => {
    const { $, set, all, calls } = await open();
    // 음영은 GL이 있어야 찍는다
    set('kind-2', 'line');
    set('per', '2');
    set('job', '101호');
    set('who', '홍길동');
    set('turn-3', 'p');
    $('print').click();
    expect([$('print').textContent, $('job').disabled]).toEqual(['취소', true]);
    await vi.waitFor(() => expect(printed.length).toBe(1), { interval: 5 });
    const [sheet] = printed;
    expect([...sheet!.children].map((x) => x.className)).toEqual(['', 'sheet-list is-l', 'sheet-page is-l', 'sheet-page is-l', 'sheet-page is-p']);
    expect(all('tbody tr', sheet!)).toEqual(['1정면도1:10선2', '2=단면1:5선2', '3투시축척 없음선3', '4정면도1:2선4']);
    expect(all('.sheet-strip', sheet!).map((s) => s.replace(/날짜.*쪽/, '|'))).toEqual(['건명101호도면 이름그림 2개도면 번호1~2파일 이름집.skp축척그림 아래작성자홍길동|2 / 4', '건명101호도면 이름투시도면 번호3파일 이름집.skp축척축척 없음작성자홍길동|3 / 4', '건명101호도면 이름정면도도면 번호4파일 이름집.skp축척1:2작성자홍길동|4 / 4']);
    // 축척이 없는 그림에는 막대가 없다
    expect([all('.sheet-name > svg', sheet!).length, all('.sheet-fig text', sheet!).slice(0, 2), all('.sheet-said p'), calls]).toEqual([3, ['600 mm', '합판18T'], ['모두 4쪽'], ['print']]);
    expect(sheet!.querySelector('style')!.textContent).toContain('@page{size:297mm 210mm;margin:12mm}');
  });
  it('만드는 도중에 멈출 수 있고, 그사이 보이는 것이 바뀌었으면 인쇄하지 않는다', async () => {
    const { $, set, all, d } = await open();
    set('on-2', false);
    $('print').click();
    $('print').click();
    expect([$('print').textContent, all('.sheet-said p')]).toEqual(['인쇄', ['그림 3개, 모두 4쪽']]);
    $('print').click();
    d.hiddenTags.add('벽');
    await vi.waitFor(() => expect(all('.nest-error')).toEqual(['만드는 동안 바뀐 것이 있어 인쇄하지 않았습니다. 다시 누르세요.']), { interval: 5 });
    expect(printed).toEqual([]);
  });
  it('선으로 낸 장면을 저마다의 DXF로 저장한다. 하나면 그 파일을 바로', async () => {
    const { $, set, all, calls } = await open();
    const files: [string, Blob][] = [];
    vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => (files.push(['', b as Blob]), 'blob:a'));
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { files.at(-1)![0] = this.download; });
    $('dxf').click();
    await vi.waitFor(() => expect(files.length).toBe(1), { interval: 5 });
    const zip = await bytes(files[0]![1]);
    const items = readZipDirectory(zip)!;
    expect([files[0]![0], items.map((x) => x.name)]).toEqual(['집-drawings.zip', ['1 정면도.dxf', '2 =단면.dxf', '4 정면도.dxf']]);
    const text = new TextDecoder().decode(readZipItem(zip, items[1]!));
    expect(['VISIBLE', 'SECTION', 'DIM'].map((n) => text.includes(`  8\n${n}\n`) || text.includes(`  8\r\n${n}\r\n`))).toEqual([false, true, true]);
    // 보는 방향으로 놓인 600 치수는 DXF에도 없다
    expect([0, 1].map((k) => new TextDecoder().decode(readZipItem(zip, items[k]!)).includes('600 mm'))).toEqual([true, false]);
    set('on-1', false);
    set('on-3', false);
    $('dxf').click();
    await vi.waitFor(() => expect(files.length).toBe(2), { interval: 5 });
    await vi.waitFor(() => expect([files[1]![0], all('.sheet-said p'), calls]).toEqual(['집-1 정면도.dxf', ['집-1 정면도.dxf'], ['dxf', 'dxf']]), { interval: 5 });
  });
  it('장면이 없는 파일이면 앞 · 위 · 오른쪽 · 등각에서 시작한다', async () => {
    const { all, $, viewer, show, ready } = await open(false);
    expect([all('.sheet-row .name'), all('.sheet-about').map((s) => s.slice(0, 5)), $('kind-3').value]).toEqual([['앞', '위', '오른쪽', '남동 등각'], ['축척 1:', '축척 1:', '축척 1:', '축척 없음'], 'shade']);
    // 숨긴 것이 있어 보이는 범위가 달라지면 다시 잡는다
    const was = all('.sheet-about')[0];
    viewer.fitBounds = { min: [0, 0, 0], max: [20, 20, 20] };
    show();
    await ready();
    expect([was, all('.sheet-about')[0]]).toEqual(['축척 1:10', '축척 1:1']);
  });
  it('602차: 돌려 놓은 건물의 입면은 앞면에 똑바로 섰으므로 축척을 적고 선으로 낸다. 비켜 본 장면은 적지 않는다', async () => {
    const { $, set, all, view } = await open(true, skpToScene(tiltedFile(), { name: 'a.skp', outline: true, extras: true, smooth: true }));
    const field = (id: string): boolean => !!$(id).closest<HTMLElement>('.nest-field')!.hidden;
    expect([all('.sheet-about'), $('kind-0').value, $('kind-1').value, field('scale-0'), field('scale-1')]).toEqual([['축척 1:5', '축척 없음: 비스듬히 본 장면'], 'line', 'shade', false, true]);
    set('scale-0', '1:20');
    expect(all('.sheet-about')[0]).toBe('축척 1:20');
    // 사람이 고른 그림은 다시 재어도 그대로다
    set('kind-0', 'shade');
    view.changed();
    await vi.waitFor(() => expect(all('.sheet-about')[0]).toBe('축척 1:20'), { interval: 5 });
    expect([$('kind-0').value, $<HTMLButtonElement>('dxf').disabled]).toEqual(['shade', true]);
    set('kind-0', 'line');
    set('on-1', false);
    $('print').click();
    await vi.waitFor(() => expect(printed.length).toBe(1), { interval: 5 });
    // 앞면 600 × 700의 네 변이 1:20으로 30 × 35 mm
    const ends = [...printed[0]!.querySelector('.sheet-fig svg')!.querySelectorAll('path')].flatMap((p) => [...p.getAttribute('d')!.matchAll(/[ML](-?[\d.]+)[ ,](-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]));
    const span = (k: number): number => ends.reduce((m, p) => Math.max(m, p[k]!), -Infinity) - ends.reduce((m, p) => Math.min(m, p[k]!), Infinity);
    expect([span(0), span(1)]).toEqual([expect.closeTo(30, 1), expect.closeTo(35, 1)]);
  });
  it.each([['en', 'Drawing set'], ['de', 'Zeichnungssatz'], ['ja', '図面セット'], ['zh-CN', '成套图纸']])('%s 화면과 종이에 한국어가 남지 않는다', async (code, title) => {
    const back = location.pathname;
    let dispose: (() => void) | undefined;
    try {
      history.replaceState(null, '', `/opencad-skp/${code}/`);
      dispose = await installLocalization(document.body);
      const { $, set, root } = await open(false);
      set('scale-0', '1:1');
      set('kind-3', 'line');
      set('per', '2');
      const words = (x: HTMLElement): string => `${x.textContent} ${[...x.querySelectorAll('[aria-label], [placeholder]')].map((y) => `${y.getAttribute('aria-label')} ${y.getAttribute('placeholder')}`).join(' ')}`.replace(/집\.skp|합판/g, '');
      await vi.waitFor(() => expect(words(root).match(/[^.]{0,30}[가-힣]+/)?.[0]).toBe(undefined), { timeout: 1000, interval: 5 });
      expect(root.querySelector('h3')!.textContent).toContain(title);
      $('print').click();
      await vi.waitFor(() => expect(printed.length).toBe(1), { interval: 5 });
      expect(words(printed[0]!).match(/[^.]{0,30}[가-힣]+/)?.[0]).toBe(undefined);
    } finally {
      dispose?.();
      history.replaceState(null, '', back);
    }
  });
});
