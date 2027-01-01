// @vitest-environment jsdom
/**
 * 626차: 「가구마다 확인」의 화면(src/app/surveyview.ts · surveypaper.ts) — 가구마다 한 줄에 저마다의 화면이 낸 답을 모으고, 누르면 그 화면의 그 줄이나 칸으로 간다. 값을 고치면 그 값을 쓰는 화면만 다시 셈한다. 모으는 셈은 tests/survey626.test.ts
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { forgetChecks } from '../../src/app/checkview';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { resetHinges } from '../../src/app/hingestore';
import { installLocalization } from '../../src/app/i18n';
import { resetHeavy } from '../../src/app/loadstore';
import { PlatesView } from '../../src/app/platesview';
import { resetRails } from '../../src/app/railstore';
import { sceneToPlates } from '../../src/convert/platesjob';
import type { MeshFile } from '../../src/convert/rules';
import { skpToScene } from '../../src/index';
import { type Scene, scopeOf } from '../finishents';
import { type Board, cabinet, suites } from '../suites';

let scene: Scene;
beforeAll(() => {
  // 문 하나와 선반이 있는 장, 뒤판에 딱 닿은 서랍이 있는 장, 아무것도 없는 장. 가운데 장의 옆판은 셋째 장에 4 mm 파고든다
  const tray: Board[] = [['둘-통옆', [28, 0, 60], [15, 494, 120]], ['둘-통옆', [557, 0, 60], [15, 494, 120]], ['둘-통앞', [43, 0, 60], [514, 15, 120]], ['둘-통뒤', [43, 479, 60], [514, 15, 120]], ['둘-통밑', [28, 0, 51], [544, 494, 9]], ['둘-앞판', [2, -20, 20], [596, 18, 200]]];
  const bytes = suites([[{ name: '하나', boards: [...cabinet('하나', 600, 720, 300), ['하나-문', [2, -20, 2], [596, 18, 716]]] }, [0, 0, 0], undefined, 1], [{ name: '둘', boards: [...cabinet('둘', 600), ...tray] }, [1500, 0, 0], undefined, 2], [{ name: '셋', boards: cabinet('셋', 500) }, [2096, 0, 0], undefined, 3]], 0, '나무');
  scene = skpToScene(bytes, { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true });
});
let view: PlatesView;
let i18n: (() => void) | null = null;
afterEach(() => { view.drop(); i18n?.(); i18n = null; document.documentElement.lang = ''; history.replaceState(null, '', '/'); vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear(); resetHinges(); resetRails(); resetHeavy(); forgetChecks(); document.body.replaceChildren(); });
const $ = <E extends HTMLElement = HTMLElement>(q: string): E => { const x = document.querySelector<E>(q); if (!x) throw new Error(`없음 ${q}`); return x; };
const clean = (s: string): string => s.replace(/[\u2066-\u2069]/g, '').replaceAll('\u00a0', ' ');
const texts = (q: string): string[] => [...document.querySelectorAll(q)].map((x) => clean(x.textContent!));
/** 줄마다: 이름과 여덟 답 */
const rows = (): string[][] => [...document.querySelectorAll('.survey-table tbody tr:not(.paint-open)')].map((r) => [clean(r.querySelector('th')!.textContent!), ...[...r.querySelectorAll('td span')].map((x) => clean(x.getAttribute('aria-label')!))]);
const inner = () => view as unknown as { checks: { report: unknown }; hinges: { got: unknown }; rails: { got: unknown }; survey: { ready(): Promise<boolean>; pack(alive: () => boolean): Promise<HTMLElement | null> }; goods: { host: { picked(first?: true): void } } };
let docs = 0;
const open = async (): Promise<void> => {
  document.body.replaceChildren();
  const d: SkpDoc = Object.assign(createDoc('a.skp', 1, { scene } as never), { id: ++docs });
  d.panelTab = 'plates';
  const root = document.body.appendChild(document.createElement('div'));
  const none = () => null;
  view = new PlatesView({ viewer: none, overlay: none, doc: () => d, select: (sel) => { d.selection = sel; view.paint(sel); }, show: () => { root.replaceChildren(); view.render(root); }, notify() {}, track() {}, refresh() {}, fly() {}, camera: none, theme() {}, measuring: () => false, print: () => Promise.resolve(new Uint8Array(32).fill(docs).buffer), loaded() {}, failed: (_, __, e) => { throw e; } }, d, { blob: new Blob([]), name: 'a.dxf', ...sceneToPlates(scene, 'a.skp', scopeOf(scene)) } as unknown as MeshFile);
  d.plates = view;
  await view.start();
  $('.plate-survey').click();
  await vi.waitFor(() => expect(texts('.survey-sum').length).toBe(1), { interval: 5, timeout: 5000 });
};
const type = (q: string, v: string): void => { const x = $<HTMLInputElement>(q); x.value = v; x.dispatchEvent(new Event('change')); };
/** 칸의 여덟째까지의 차례 */
const [CHECK, HINGE, STAY, RAIL, SAG, TIP, WALL, BLANK] = [1, 2, 3, 4, 5, 6, 7, 8] as const;

describe('626차: 가구마다 확인', () => {
  it('값을 하나도 넣지 않은 파일에서 괜찮다고 하지 않는다. 볼 것이 없는 것과 두 가구에 걸친 것을 가른다', async () => {
    await open();
    const [one, two, three] = rows() as [string[], string[], string[]];
    expect([one[0], two[0], three[0]]).toEqual(['가구 1 · 하나', '가구 2 · 둘', '가구 3 · 셋']);
    // 서로 파고든 것은 두 줄에 모두
    expect([one, two, three].map((r) => r[CHECK])).toEqual(['살필 것 없음', '살필 것 1가지', '살필 것 1가지']);
    expect([one, two, three].map((r) => [r[HINGE], r[STAY], r[RAIL]])).toEqual([['보지 않은 것 1가지', '보지 않은 것 1가지', '해당 없음'], ['해당 없음', '해당 없음', expect.stringMatching(/^보지 않은 것/)], ['해당 없음', '해당 없음', '해당 없음']]);
    for (const r of [one, two, three]) expect([r[SAG], r[TIP], r[WALL]]).toEqual([expect.stringMatching(/^보지 않은 것/), '보지 않은 것 1가지', '보지 않은 것 1가지']);
    expect([one, two, three].map((r) => r[BLANK])).toEqual(['보지 않은 것 1가지', '보지 않은 것 1가지', '살필 것 없음']);
    expect(texts('.survey-sum')).toEqual(['가구 3개 · 살필 것이 있는 줄 2개 · 보지 않은 것이 있는 줄 3개 · 둘 다 없는 줄 0개']);
    // 줄을 펴면 낱낱이 나오고, 낱낱을 누르면 그 화면의 그 칸으로 간다
    $('[data-survey="row-1"]').click();
    const lack = [...document.querySelectorAll<HTMLElement>('.survey-card .paint-row')].find((x) => /레일의 표가 비어/.test(x.textContent!))!;
    lack.click();
    await vi.waitFor(() => expect((document.activeElement as HTMLElement).dataset.rail).toBe('fold-rails'), { interval: 5, timeout: 5000 });
    const bite = [...document.querySelectorAll<HTMLElement>('.survey-card .paint-row')].find((x) => /서로 파고든 부품/.test(x.textContent!))!;
    expect(clean(bite.textContent!)).toMatch(/↔.*: 서로 파고든 부품: 4 mm 파고듦$/);
    bite.click();
    await vi.waitFor(() => expect(document.activeElement?.classList.contains('check-row')).toBe(true), { interval: 5, timeout: 5000 });
    expect(clean(document.activeElement!.textContent!)).toMatch(/4 mm 파고듦/);
  });
  it('한 화면에서 고친 값은 그 값을 쓰는 화면에만 다시 셈하게 하고, 줄이 따라 바뀐다. 두 화면에 다르게 넣은 물건을 말한다', async () => {
    await open();
    const [{ report }, { got }] = [inner().checks, inner().hinges];
    $('.plate-rails').click();
    await vi.waitFor(() => void $('[data-rail="paste"]'), { interval: 5, timeout: 5000 });
    $<HTMLTextAreaElement>('[data-rail="paste"]').value = 'A\t450\t30\t450\t13\t45\t3';
    $('[data-rail="read"]').click();
    // 틈 10인 상자는 13인 레일에 6 넓고, 뒤가 3 모자란다
    await vi.waitFor(() => expect(rows()[1]![RAIL]).toMatch(/^살필 것 2가지/), { interval: 5, timeout: 5000 });
    expect([inner().checks.report === report, inner().hinges.got === got]).toEqual([true, true]);
    // 밀도는 세 화면이 함께 쓴다: 레일에서 고치면 점검의 넘어짐과 경첩의 무게도 새로 셈한다
    type('[data-rail^="d-"]', '700');
    await vi.waitFor(() => expect(rows()[2]![TIP]).toBe('살필 것 없음'), { interval: 5, timeout: 5000 });
    await vi.waitFor(() => expect(inner().hinges.got === got).toBe(false), { interval: 5, timeout: 5000 });
    type('[data-rail="dense"]', '0.5');
    $('.plate-checks').click();
    await vi.waitFor(() => void $('[data-check-field="pull"]'), { interval: 5, timeout: 5000 });
    type('[data-check-field="pull"]', '3');
    await vi.waitFor(() => expect(rows()[1]![RAIL]).toMatch(/^살필 것 3가지/), { interval: 5, timeout: 5000 });
    $('[data-survey="row-1"]').click();
    expect(texts('.survey-card li').join('\n')).toMatch(/실은 물건을 두 화면에 다르게 넣음: 「서랍과 레일」 \S+ kg, 「만들기 전 점검」 3 kg/);
    // 철물을 처음 센 것으로는 다시 찾지 않고, 세는 것을 고치면 문과 서랍도 다시 찾는다
    const { got: doors } = inner().hinges;
    inner().goods.host.picked(true);
    expect(inner().hinges.got === doors).toBe(true);
    inner().goods.host.picked();
    await vi.waitFor(() => expect(inner().hinges.got !== null && inner().hinges.got !== doors).toBe(true), { interval: 5, timeout: 5000 });
    // 끈 갈래는 살필 것이 없는 것이 아니다
    $('[data-check-on="bite"]').click();
    type('[data-check-field="pull"]', '4');
    await vi.waitFor(() => expect(rows().map((r) => r[CHECK])).toEqual(['보지 않은 것 1가지', '보지 않은 것 1가지', '보지 않은 것 1가지']), { interval: 5, timeout: 5000 });
  });
  it('벽을 재면 그 벽의 가구마다 들어가는지와 재지 않은 것을 말한다', async () => {
    await open();
    $('.plate-fit').click();
    await vi.waitFor(() => void $('[data-fit="widths-0-w"]'), { interval: 5, timeout: 5000 });
    // 세 장의 폭은 2596이다. 한 높이의 폭만 재면 들어가는지는 알지만 벽의 기움과 귀, 바닥은 모른다
    type('[data-fit="widths-0-w"]', '2500');
    await vi.waitFor(() => expect(rows().map((r) => r[WALL])).toEqual(Array.from({ length: 3 }, () => expect.stringMatching(/^살필 것 1가지 · 보지 않은 것 \d+가지$/))), { interval: 5, timeout: 5000 });
    $('[data-survey="row-0"]').click();
    expect(texts('.survey-card li').join('\n')).toMatch(/높이 100 mm에서 폭이 96 mm 모자람/);
    type('[data-fit="widths-0-w"]', '2700');
    await vi.waitFor(() => expect(rows().map((r) => r[WALL])).toEqual(Array.from({ length: 3 }, () => expect.stringMatching(/^보지 않은 것 \d+가지$/))), { interval: 5, timeout: 5000 });
  });
  it('종이와 CSV에 답과 넣은 값, 보지 않은 것이 함께 나온다. 다른 언어에는 파일의 이름 말고 한국어가 남지 않는다', async () => {
    let csv = '';
    vi.stubGlobal('print', () => {});
    vi.stubGlobal('Blob', class { constructor(l: string[]) { csv = l.join(''); } });
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:a.test/x');
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    for (const lang of ['ko', 'en', 'de', 'ja', 'zh-CN']) {
      history.replaceState(null, '', lang === 'ko' ? '/' : `/opencad-skp/${lang}/`);
      document.documentElement.lang = lang;
      i18n = lang === 'ko' ? null : await installLocalization(document.body);
      await open();
      await vi.waitFor(() => expect($<HTMLButtonElement>('[data-survey="print"]').disabled).toBe(false), { interval: 5, timeout: 5000 });
      $('[data-survey="row-0"]').click();
      $('[data-survey="csv"]').click();
      $('[data-survey="print"]').click();
      if (lang === 'ko') {
        expect([texts('.print-survey tbody tr').length, texts('.print-survey .survey-unit h2'), texts('.print-survey .survey-given dt').length, texts('.print-survey .survey-given dd')[16]]).toEqual([3, ['가구 1 · 하나', '가구 2 · 둘', '가구 3 · 셋'], 23, '밀도 값을 넣지 않음, 탄성 계수 값을 넣지 않음']);
        expect(csv).toMatch(/"가구 1 · 하나","경첩","보지 않은 것 1가지","보지 않은 것","\S+ 하나-문: 여는 쪽을 모름/);
        expect(csv).toMatch(/"가구 3 · 셋","레일","해당 없음","",""/);
        // 작업 묶음의 쪽도 같다. 낱낱을 빼면 뺐다고 적는다
        $<HTMLInputElement>('[data-survey-each]').click();
        const page = (await inner().survey.pack(() => true))!;
        expect([page.querySelectorAll('tbody tr').length, page.querySelectorAll('.survey-unit').length, page.querySelector('.step-doc > p:last-child')!.textContent]).toEqual([3, 0, '살필 것과 보지 않은 것의 낱낱은 이 종이에서 뺐습니다.']);
      } else {
        const own = /하나|둘|셋|옆판|밑판|윗판|뒤판|선반|통옆|통앞|통뒤|통밑|앞판|문|나무/g;
        const seen = (): string[] => [...document.querySelectorAll('.survey *, .print-survey *')].flatMap((x) => [...(x.children.length ? [] : [x.textContent!]), x.getAttribute('aria-label') ?? '', x.getAttribute('title') ?? '']).filter((x) => /[가-힣]/.test(x.replace(own, '')));
        await vi.waitFor(() => expect(seen()).toEqual([]), { interval: 5, timeout: 5000 });
        expect(csv.replace(own, '')).not.toMatch(/[가-힣]/);
      }
      view.drop();
      i18n?.();
      i18n = null;
      document.body.replaceChildren();
    }
  });
});
