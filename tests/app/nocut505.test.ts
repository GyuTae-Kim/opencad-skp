// @vitest-environment jsdom
/**
 * 505차 — 사용자 원칙(2026-11-02 「처리는 로컬이니 파일 크기로 거절하거나 자르지 말 것」)의 나머지 한도를 실제 앱(SkpViewerApp.mount, 합성 SKP)에서 셈:
 * (ㄱ) 선택 탭 속성 사전: 사전 하나의 열쇠 1,000·사전 200 밖은 「…개는 더 있어 줄였습니다」 글뿐이라 볼 길이 없었고, 요약의 열쇠 수도 자른 수였다 —
 *     처음 1,000·200만 그리고 「… n개 더 보기」(구성 나무와 같은 글)로 끝까지, 요약의 수는 전체. 키보드로 누르면 초점은 새로 보인 첫 것으로.
 * (ㄴ) 같은 정의 모두 고르기 → 맞춰 보기: 앞 5,000 인스턴스의 범위만 세어 그 밖의 인스턴스가 화면 밖이었다 — 모두 센다.
 * 재질 목록(2,000 밖)은 biglist352가 본다. 기다림은 조건과 마감 시간(공용 규칙 13번), 파일 끝에 가짜를 되돌린다(18·19번).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { SkpViewerApp } from '../../src/app/app';
import { createDoc, type Selection, type SkpDoc } from '../../src/app/doc';
import { ATTR_DICT_LIMIT, ATTR_KEY_LIMIT } from '../../src/app/entity';
import { skpToScene } from '../../src/index';
import { IDENTITY13, edge, entities, face, instance, modelDat, skpFile, val, vertex, type AttrDictsSpec } from '../build';
import { FakeGL, fake2d } from '../fakegl/fakegl';

const KEYS = 2_500;
const DICTS = 250;
/** 볼트 5,200개: 5,199개는 x 0~5,198인치에 하나씩, 끝 하나는 x 100,000인치 */
const BOLTS = 5_200;
const FAR = 100_000;

interface Inner {
  doc: SkpDoc | null;
  viewer: { getCamera(): { target: number[] }; dispose(): void } | null;
  measureTool: { dispose(): void } | null;
  panel: { el: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  applySelection(sel: Selection | null, reveal: boolean): void;
  showEntityTab(): void;
  zoomToSelection(): void;
}

const tri = {
  vertices: [vertex(1, 0, 0, 0), vertex(2, 1, 0, 0), vertex(3, 0, 1, 0)],
  edges: [edge(4, 1, 2), edge(5, 2, 3), edge(6, 3, 1)],
  faces: [face(7, [0, 0, 1, 0], [[[4, false], [5, false], [6, false]]])],
};
const at = (x: number): number[] => [...IDENTITY13.slice(0, 9), x, 0, 0, 1];
const pad = (n: number): string => String(n).padStart(4, '0');

/** 모형 ⊃ 부품 Keys(사전 하나에 열쇠 2,500)·Dicts(사전 250)·그룹 Row(볼트 5,200) */
function doc(): SkpDoc {
  const keys: AttrDictsSpec = [['Params', Array.from({ length: KEYS }, (_, i) => [`k${pad(i)}`, val.i32(i)] as [string, Uint8Array])]];
  const dicts: AttrDictsSpec = Array.from({ length: DICTS }, (_, i) => [`D${pad(i)}`, [['v', val.i32(i)]]] as AttrDictsSpec[number]);
  const bytes = skpFile(
    modelDat({
      definitions: [
        { name: 'Part', entities: entities(50, tri) },
        { name: 'Bolt', entities: entities(60, tri) },
        { name: 'Row', entities: entities(70, { components: Array.from({ length: BOLTS }, (_, i) => instance(1000 + i, 60, at(i === BOLTS - 1 ? FAR : i))) }) },
      ],
      root: entities(undefined, {
        components: [instance(10, 50, IDENTITY13, { name: 'Keys', attrs: keys }), instance(11, 50, IDENTITY13, { name: 'Dicts', attrs: dicts }), instance(12, 70, IDENTITY13, { name: 'Row' })],
      }),
    }),
  );
  return createDoc('nocut.skp', bytes.length, { scene: skpToScene(bytes, { name: 'nocut.skp', outline: true }), ms: 1 });
}

describe('505차 실제 앱 — 크기로 자르던 나머지 한도', () => {
  const undo: (() => void)[] = [];
  const ko = (n: number): string => n.toLocaleString('ko-KR');
  let a: Inner;
  let d: SkpDoc;

  beforeAll(async () => {
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview')]) await m;
    vi.stubGlobal('ResizeObserver', class { observe(): void {} unobserve(): void {} disconnect(): void {} });
    // 움직임 줄이기만 맞음(코어가 카메라를 바로 옮김)
    vi.stubGlobal('matchMedia', (q: string) => ({ media: q, matches: q === '(prefers-reduced-motion: reduce)', onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const gls = new WeakMap<HTMLCanvasElement, unknown>();
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string) {
      if (type !== 'webgl2') return type === '2d' ? fake2d() : null;
      if (!gls.has(this)) gls.set(this, new FakeGL(this));
      return gls.get(this);
    } as typeof getContext;
    undo.push(() => (HTMLCanvasElement.prototype.getContext = getContext));
    if (typeof Element.prototype.scrollIntoView !== 'function') {
      Element.prototype.scrollIntoView = () => {};
      undo.push(() => Reflect.deleteProperty(Element.prototype, 'scrollIntoView'));
    }
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    a = app as unknown as Inner;
    expect(await a.ensureViewer()).toBe(true);
    await vi.waitFor(() => expect(a.measureTool).toBeTruthy(), { timeout: 5_000, interval: 10 });
    d = doc();
    await a.setDoc(d);
  });
  afterAll(() => {
    a?.measureTool?.dispose();
    a?.viewer?.dispose();
    document.body.innerHTML = '';
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
  });

  /** 그 이름의 윗단계 항목을 골라 선택 탭을 보이고 속성 사전 칸(처음에는 조각을 받은 뒤 — 조건 기다림)을 돌려준다 */
  async function attrsOf(name: string): Promise<HTMLElement> {
    const i = d.tree!.names.indexOf(name);
    expect(i, name).toBeGreaterThanOrEqual(0);
    a.applySelection({ kind: 'node', index: i }, false);
    a.showEntityTab();
    return vi.waitFor(
      () => {
        const box = [...a.panel.el.querySelectorAll<HTMLElement>('section')].find((s) => s.querySelector('h3')?.textContent === '속성 사전');
        if (!box) throw new Error(`${name} 속성 사전 칸`);
        return box;
      },
      { timeout: 5_000, interval: 5 },
    );
  }
  const more = (box: HTMLElement): HTMLButtonElement | null => [...box.querySelectorAll<HTMLButtonElement>('button')].find((b) => /더 보기$/.test(b.textContent ?? '')) ?? null;

  it(`(ㄱ) 사전 하나의 열쇠 ${KEYS}개: 요약은 전체 수, 처음 ${ATTR_KEY_LIMIT}줄 뒤 「… n개 더 보기」로 끝까지 — 초점은 새로 보인 첫 줄`, async () => {
    const box = await attrsOf('Keys');
    const rows = (): HTMLElement[] => [...box.querySelectorAll<HTMLElement>('.prop-row')];
    expect([box.querySelector('summary .count')?.textContent, rows().length, more(box)?.textContent]).toEqual([`${ko(KEYS)}개`, ATTR_KEY_LIMIT, `… ${ko(KEYS - ATTR_KEY_LIMIT)}개 더 보기`]);
    more(box)!.focus();
    more(box)!.click();
    expect([rows().length, more(box)?.textContent, document.activeElement === rows()[ATTR_KEY_LIMIT]]).toEqual([2 * ATTR_KEY_LIMIT, `… ${ko(KEYS - 2 * ATTR_KEY_LIMIT)}개 더 보기`, true]);
    more(box)!.focus();
    more(box)!.click();
    expect([rows().length, more(box)]).toEqual([KEYS, null]);
    expect(document.activeElement, '새로 보인 첫 줄').toBe(rows()[2 * ATTR_KEY_LIMIT]);
    expect([rows().at(-1)!.querySelector('dt')?.textContent, rows().at(-1)!.querySelector('dd')?.textContent]).toEqual([`k${pad(KEYS - 1)}`, String(KEYS - 1)]);
    // 줄은 모두 그 사전의 dl 안(171차 꼴)
    expect(new Set(rows().map((r) => r.parentElement!.tagName))).toEqual(new Set(['DL']));
  });

  it(`(ㄱ) 사전 ${DICTS}개: 처음 ${ATTR_DICT_LIMIT}개 뒤 「… n개 더 보기」로 끝까지 — 새로 보인 첫 사전의 요약으로`, async () => {
    const box = await attrsOf('Dicts');
    const dicts = (): HTMLElement[] => [...box.querySelectorAll<HTMLElement>('details.attr-dict')];
    expect([dicts().length, more(box)?.textContent]).toEqual([ATTR_DICT_LIMIT, `… ${ko(DICTS - ATTR_DICT_LIMIT)}개 더 보기`]);
    more(box)!.focus();
    more(box)!.click();
    expect([dicts().length, more(box), dicts().at(-1)!.querySelector('summary')?.firstElementChild?.textContent]).toEqual([DICTS, null, `D${pad(DICTS - 1)}`]);
    expect(document.activeElement).toBe(dicts()[ATTR_DICT_LIMIT]!.querySelector('summary'));
  });

  it(`(ㄴ) 같은 정의 인스턴스 ${BOLTS}개 맞춰 보기: 끝 인스턴스(x ${FAR}인치)까지 든 범위의 가운데를 본다`, () => {
    expect(d.tree!.count).toBe(3 + BOLTS);
    a.applySelection({ kind: 'definition', name: 'Bolt' }, false);
    a.zoomToSelection();
    const b = d.scene.bounds!;
    const want = (b.min[0] + b.max[0]) / 2;
    const got = a.viewer!.getCamera().target[0]!;
    expect(Math.abs(got - want) / (b.max[0] - b.min[0]), `카메라 초점 x ${got} / 모두의 가운데 ${want}`).toBeLessThan(0.01);
  });
});
