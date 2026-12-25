// @vitest-environment jsdom
/**
 * 597차: 철물로 센 것의 조각을 부품 목록에서 빼기(src/app/aside.ts)와 세는 층 고르기(goods.ts · goodsview.ts). 자는 철물 없이 지은 같은 모형이다: 뺀 목록은 그 목록과 같아야 한다.
 * 「판 부품」 탭을 작은 틀에 세우고 해석 워커는 같은 스레드에서 돈다. 무작위 가구와 견준 것은 README가 말한다
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDoc, nodeSelection, type SkpDoc } from '../../src/app/doc';
import { installLocalization } from '../../src/app/i18n';
import { KEEP_KEY } from '../../src/app/keepkey';
import { nestLots } from '../../src/convert/nest';
import { type PlatesHost, PlatesView } from '../../src/app/platesview';
import type { PlateList } from '../../src/app/protocol';
import { skpToScene } from '../../src/index';
import { drilled, type Drill } from '../mateents';
import { I, T } from '../plateents';
import { type Ents, type Model, type V, vffOf } from '../twowriters';

type Inst = NonNullable<Ents['insts']>[number];
const box = (s: V, drills: Drill[] = []): Ents => drilled(s, drills);
/**
 * 장 하나: 옆판 둘, 밑판, 앞 끝에 구멍이 난 선반, 경첩 자리를 판 문, 팔과 같은 크기의 나무 「쪽」. 철물은 경첩 hinges개(컵 · 팔 · 받침), 선반의 구멍을 덮은 연결쇠, 레일 한 쌍을 묶은 것.
 * 곁에 큰 판 셋으로 그린 냉장고. iron이 없으면 철물과 냉장고를 빼고 짓는다. wide: 문을 넓힌 고친 판
 */
function kitchen({ iron = true, hinges = 2, wide = 0 } = {}): Uint8Array {
  const defs: NonNullable<Model['defs']> = [];
  const add = (name: string, ents: Ents, kind: 'component' | 'group' = 'component') => { const def = defs.push({ name, kind, ents }) - 1; return (at: V, m: readonly number[] = I): Inst => ({ kind, def, m: T([...m], ...at) }); };
  const group = (name: string, insts: Inst[]): ReturnType<typeof add> => add(name, { insts: insts.sort((a, b) => +(a.kind === 'component') - +(b.kind === 'component')) }, 'group');
  const [side, shelf, strip] = [add('옆판', box([18, 500, 720])), add('선반', box([564, 480, 18], [{ on: 'y-', at: [100, 9], r: 4, depth: 25 }])), add('쪽', box([62, 16, 6]))];
  const door = add('문', box([600 + wide, 18, 720], [100, 620].map((z) => ({ on: 'y+', at: [40, z], r: 17.5, depth: 12 }))));
  const wood = [side([0, 0, 0]), side([582, 0, 0]), add('밑판', box([564, 500, 18]))([18, 0, 0]), shelf([18, 10, 300]), door([0, -18, 0]), strip([700, 0, 0])];
  const hinge = add('경첩', { insts: [add('컵', box([35, 34, 12]))([0, 0, 0]), add('팔', box([62, 16, 6]))([0, 9, 12]), add('받침', box([14, 40, 9]))([48, -3, 18])] });
  const link = add('연결쇠', { insts: [add('쇠판', box([30, 2, 15]))([0, 0, 0]), add('쇠막대', box([8, 9, 8]))([10, -9, 4])] });
  const rail = add('레일', { insts: [add('바깥', box([450, 1.5, 45]))([0, 0, 0]), add('안', box([450, 1.2, 35]))([0, 1.5, 5])] });
  const irons = [...Array.from({ length: hinges }, (_, k) => hinge([20, 0, 100 + 300 * k])), link([105, 8, 303]), group('레일 한 쌍', [rail([60, 100, 60]), rail([60, 300, 60])])([0, 0, 0])];
  const fridge = group('냉장고', [add('냉장고 옆', box([20, 600, 1700]))([0, 0, 0]), add('냉장고 옆', box([20, 600, 1700.5]))([680, 0, 0]), add('냉장고 문', box([700, 40, 1700]))([0, -40, 0])]);
  const insts = [group('장', [...wood, ...(iron ? irons : [])])([0, 0, 0]), ...(iron ? [fridge([2000, 0, 0])] : [])];
  return vffOf({ defs, root: { insts }, options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]] });
}

/** 경첩을 하나씩 단 선반 아홉: 폭이 저마다 다르고, 둘은 이름이 「세트」로 같다 */
function shelves(): Uint8Array {
  const defs: NonNullable<Model['defs']> = [];
  const add = (name: string, ents: Ents, kind: 'component' | 'group' = 'component'): number => defs.push({ name, kind, ents }) - 1;
  const at = (def: number, x: number, name?: string): Inst => ({ kind: defs[def]!.kind as 'group', def, m: T([...I], x, 0, 0), ...(name ? { name } : {}) });
  const hinge = add('경첩', { insts: [at(add('팔', box([62, 16, 6])), 0), at(add('받침', box([14, 40, 9])), 60)] });
  const insts = [...'ㄱㄴㄷㄹㅁㅂㅅ', '세트', '세트'].map((name, i) => at(add(`Group#${i}`, { insts: [at(hinge, 0), at(add(`선반 ${i}`, box([400 + 20 * i, 300, 18])), 100)] }, 'group'), 1000 * (name === '세트' ? i - 9 : i), name));
  return vffOf({ defs, root: { insts }, options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]] });
}

const route = new Map<number, FakeWorker>();
const scope = {
  onmessage: null as ((ev: MessageEvent) => unknown) | null,
  onmessageerror: null as unknown,
  postMessage(data: unknown): void {
    const w = route.get((data as { id: number }).id);
    if (w) setTimeout(() => w.terminated || w.onmessage?.({ data } as MessageEvent), 0);
  },
  addEventListener: (): void => undefined,
};
class FakeWorker {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  onmessageerror: ((ev: Event) => void) | null = null;
  terminated = false;
  postMessage(data: { id?: number }): void {
    if (typeof data.id === 'number') route.set(data.id, this);
    setTimeout(() => void scope.onmessage?.({ data } as MessageEvent), 0);
  }
  terminate(): void {
    this.terminated = true;
  }
}

let d: SkpDoc;
let view: PlatesView;
let body: HTMLElement;
let id = 100;
const saved: [string, string][] = [];
let last: Blob | null = null;
const undo: (() => void)[] = [];
const until = (ok: () => boolean, what: string): Promise<void> => vi.waitFor(() => { if (!ok()) throw new Error(what); }, { timeout: 5_000, interval: 5 });
const $ = <E extends HTMLElement = HTMLElement>(q: string): E | null => body.querySelector<E>(q);
const texts = (q: string): string[] => [...body.querySelectorAll(q)].map((b) => [...b.children].map((c) => c.textContent).join(' | '));
const rows = (): string[] => texts('.plate-row');
/** 자를 부품의 줄만(뒤는 판이 아닌 것) */
const parts = (): string[] => rows().slice(0, list().rows.length);
const list = (): PlateList => (view as unknown as { list: PlateList }).list;
const status = (): string => $('.cmp-status')!.textContent!;
/** 파일을 열어 탭을 편다. print: 내용의 지문 */
async function open(bytes: Uint8Array, print: number, name = '부엌.skp'): Promise<void> {
  (view as PlatesView | undefined)?.stop();
  d = Object.assign(createDoc(name, bytes.length, { scene: skpToScene(bytes, { name, outline: true, extras: true, smooth: true, fine: true }) } as never), { id: ++id, source: new Blob([bytes as BlobPart]) }) as SkpDoc;
  const host: PlatesHost = {
    viewer: () => null, overlay: () => null, doc: () => d, select: (sel) => { d.selection = sel; view.paint(sel); }, notify: () => {}, track: () => {}, refresh: () => {}, fly: () => {}, camera: () => null, theme: () => {}, measuring: () => false, loaded: () => {},
    show: () => { body.replaceChildren(); if (d.plates) view.render(body); }, failed: (what, _again, e) => { throw new Error(`${what}: ${String(e)}`); }, print: () => Promise.resolve(new Uint8Array(32).fill(print).buffer),
  };
  d.panelTab = 'plates';
  view = d.plates = new PlatesView(host, d);
  await view.start();
  await until(() => !!$('.plate-again'), '찾는 중');
}
const lineOf = (name: string, q = '.goods-list > li'): HTMLElement => [...body.querySelectorAll<HTMLElement>(q)].find((x) => x.querySelector('.cmp-name')!.textContent === name)!;
/** 고른 것이 목록까지 갈 때까지 */
async function change(act: () => void): Promise<void> {
  const was = list();
  act();
  await until(() => list() !== was && !!$('.plate-again'), '다시 빼는 중');
}
const showGoods = async (): Promise<void> => {
  if (!$('.goods')) $('.plate-goods')!.click();
  await until(() => !!$('.goods-row'), '철물을 세는 중');
};
const levels = (name: string): HTMLElement[] => [...lineOf(name).querySelectorAll<HTMLElement>('.goods-level button')];
const choose = (name: string, label: string): void => levels(name).find((b) => b.textContent === label)!.click();
const csv = async (): Promise<string> => {
  $('.plate-csv')!.click();
  return new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result)); fr.readAsText(last!); });
};

beforeAll(async () => {
  const desc = Object.getOwnPropertyDescriptor(globalThis, 'self');
  Object.defineProperty(globalThis, 'self', { value: scope, configurable: true, writable: true });
  try {
    await import('../../src/worker/parse.worker');
  } finally {
    if (desc) Object.defineProperty(globalThis, 'self', desc);
    else Reflect.deleteProperty(globalThis, 'self');
  }
  await Promise.all([import('../../src/app/furnview'), import('../../src/app/goodsview'), import('../../src/convert/versus')]);
  vi.stubGlobal('Worker', FakeWorker);
  const put = (o: object, k: string, value: unknown): void => { const was = Object.getOwnPropertyDescriptor(o, k); Object.defineProperty(o, k, { configurable: true, writable: true, value }); undo.push(() => (was ? Object.defineProperty(o, k, was) : Reflect.deleteProperty(o, k))); };
  put(HTMLAnchorElement.prototype, 'click', () => undefined);
  put(URL, 'createObjectURL', (b: Blob) => ((last = b), 'blob:a.test/1'));
  put(URL, 'revokeObjectURL', () => undefined);
  if (typeof Blob.prototype.arrayBuffer !== 'function')
    put(Blob.prototype, 'arrayBuffer', function (this: Blob): Promise<ArrayBuffer> {
      return new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(fr.result as ArrayBuffer); fr.readAsArrayBuffer(this); });
    });
  body = document.body.appendChild(document.createElement('div'));
}, 30_000);
beforeEach(() => localStorage.removeItem(KEEP_KEY));
afterAll(() => {
  view?.stop();
  document.body.innerHTML = '';
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
  saved.length = 0;
});

describe('597차: 철물의 조각은 자를 부품이 아니다', () => {
  it('철물을 뺀 목록은 철물 없이 지은 목록과 줄도 번호도 CSV도 배치도 맞닿는 자리도 같고, 몇 개를 뺐는지 말한다', async () => {
    await open(kitchen({ iron: false }), 1);
    const [bare, table, joins, lone, lots] = [parts(), await csv(), list().joins, list().lone, nestLots(list().rows)];
    expect([status(), $('.plate-bare'), lone!.map((x) => x.holes.length)]).toEqual(['판 부품 5종, 모두 6개', null, [1]]);
    await open(kitchen(), 2);
    // 냉장고의 큰 판은 처음에는 자를 판으로 나온다. 「쪽」은 경첩의 팔과 크기가 같지만 낱개라 남는다
    const own = parts().filter((x) => !x.includes('냉장고'));
    const no = (l: readonly string[]): string[] => l.map((x) => x.replace(/^\d+/, ''));
    expect([no(own), status()]).toEqual([no(bare), '판 부품 8종, 모두 9개 · 철물로 세어 뺀 부품 6종, 11개']);
    expect([rows().slice(list().rows.length), $('.plate-bare')!.textContent]).toEqual([['철물이나 소품이라 뺀 것 | 11개', '덩어리나 네모나지 않은 막대 | 1개'], '부품 목록에 다시 넣기']);
    // 냉장고를 골라 하나로 세면 그 판도 빠진다
    await showGoods();
    $('.goods-one')!.click();
    expect($('.goods-said')!.textContent).toBe('3D 보기나 구성 탭에서 그룹이나 구성 요소를 하나 고른 뒤 누르세요.');
    d.selection = nodeSelection(d, d.tree!.names.findIndex((x, i) => (x || d.tree!.definitionNames[d.tree!.definition[i]!]) === '냉장고'));
    await change(() => $('.goods-one')!.click());
    await until(() => $('.goods-said')?.textContent === '하나로 셈: 냉장고 1개', '묶는 중');
    expect([parts(), await csv(), nestLots(list().rows), status()]).toEqual([bare, table, lots, '판 부품 5종, 모두 6개 · 철물로 세어 뺀 부품 9종, 14개']);
    // 선반의 구멍은 덮은 연결쇠를 빼면 붙은 판이 없는 구멍이다
    const round = (x: unknown): unknown => JSON.parse(JSON.stringify(x, (_, v: unknown) => (typeof v === 'number' ? +v.toFixed(3) + 0 : v)));
    expect([round(list().joins), round(list().lone)]).toEqual([round(joins), round(lone)]);
    // 가전은 소품이라 세지 않아도 부품 목록에서는 뺀다
    const line = lineOf('냉장고');
    expect(line.querySelector<HTMLElement>('.goods-prop')!.hidden).toBe(true);
    await change(() => line.querySelector<HTMLInputElement>('.goods-pick > input')!.click());
    expect(status()).toBe('판 부품 8종, 모두 9개 · 철물로 세어 뺀 부품 6종, 11개');
    await change(() => lineOf('냉장고').querySelector<HTMLInputElement>('.goods-prop > input')!.click());
    expect([parts(), status(), (document.activeElement as HTMLElement).dataset.what]).toEqual([bare, '판 부품 5종, 모두 6개 · 철물로 세어 뺀 부품 6종, 11개 · 소품이라 뺀 부품 3종, 3개', 'prop']);
  });

  it('이미 뽑은 번호는 철물을 빼고 넣어도, 고친 파일에서도 그대로이고, 뺀 철물을 없어졌거나 새로 자를 것이라고 하지 않는다', async () => {
    await open(kitchen(), 3);
    const wood = (): string[] => parts().filter((x) => /\| (?:옆판|선반|밑판|문|쪽) \|/.test(x));
    // 철물까지 넣고 뽑은 파일(전의 앱이 뽑은 것과 같다)
    await change(() => $('.plate-bare')!.click());
    expect([status(), $('.plate-bare')!.textContent]).toEqual(['판 부품 13종, 모두 20개', '부품 목록에서 빼기']);
    const nos = (): Record<string, string> => Object.fromEntries(parts().map((x) => x.split(' | ')).map(([no, name]) => [name!, no!]));
    const all = nos();
    await csv();
    await until(() => !!localStorage.getItem(KEEP_KEY)?.includes('"q"'), '번호를 적는 중');
    await change(() => $('.plate-bare')!.click());
    const kept = nos();
    expect([Object.entries(kept).filter(([k, v]) => k !== '쪽' && all[k] !== v), wood().length, body.textContent!.includes('새로 자를 부품'), body.textContent!.includes('지금 목록에 없는 부품 번호')]).toEqual([[], 5, false, false]);
    // 문을 넓히고 경첩을 더한 판: 새 번호는 문 하나뿐이고, 새로 자를 것도 그것뿐이다
    await open(kitchen({ hinges: 3, wide: 20 }), 4);
    await until(() => !!$('.recut'), '견주는 중');
    const now = nos();
    expect(Object.entries(now).filter(([k, v]) => kept[k] !== v)).toEqual([['문', String(1 + Math.max(...Object.values(all).map(Number)))]]);
    expect(texts('.recut label.opt').filter((x) => !x.includes('이미'))).toEqual([' | 달라졌거나 새로 생긴 부품 | 1개']);
    expect($('.keep-missed')!.textContent).toBe(`달라졌거나 새로 생겨 새 번호를 붙인 부품: ${now['문']}지금 목록에 없는 부품 번호: ${all['문']}`);
  });

  it('줄마다 세는 층을 고르고, 다시 열어도 그대로다. 끈 것의 조각은 부품 목록으로 돌아온다', async () => {
    await open(kitchen(), 5);
    await showGoods();
    const kinds = (): string[] => texts('.goods > .goods-list .goods-row').map((x) => x.split(' | ').slice(0, 2).join(' '));
    const [first, count] = [kinds(), parts().length];
    expect(first).toEqual(['경첩 2개', '레일 2개', '연결쇠 1개']);
    expect(levels('레일').map((b) => b.textContent)).toEqual(['안의 것마다 세기', '바깥 묶음 「레일 한 쌍」 하나로 세기', '바깥 묶음 「장」 하나로 세기']);
    // 세트로 사는 레일. 빼는 조각은 그대로라 목록은 다시 그리지 않는다
    choose('레일', '바깥 묶음 「레일 한 쌍」 하나로 세기');
    expect([kinds(), document.activeElement === lineOf('레일 한 쌍').querySelector('summary'), parts().length]).toEqual([['경첩 2개', '레일 한 쌍 1개', '연결쇠 1개'], true, count]);
    choose('레일 한 쌍', '안의 것마다 세기');
    expect(kinds()).toEqual(first);
    // 경첩을 안의 것마다: 조각마다는 나무 조각일 수도 있어 접어 두고, 부품 목록으로 돌아온다
    await change(() => choose('경첩', '안의 것마다 세기'));
    expect([kinds(), texts('.goods-maybe .goods-row').map((x) => x.split(' | ')[0]).sort(), list().rows.find((r) => r.names.includes('쪽'))!.count]).toEqual([['레일 2개', '연결쇠 1개'], ['받침', '쪽', '컵', '팔'], 3]);
    await open(kitchen({ hinges: 3 }), 6);
    await showGoods();
    expect([kinds(), list().rows.find((r) => r.names.includes('쪽'))!.count]).toEqual([['레일 2개', '연결쇠 1개'], 4]);
    // 앞 판에서 고른 것을 처음대로 되돌리면 다시 열어도 처음대로다
    await change(() => choose('팔', '바깥 묶음 「경첩」 하나로 세기'));
    await open(kitchen({ hinges: 3 }), 6);
    await showGoods();
    expect([kinds(), $('.keep')]).toEqual([['경첩 3개', '레일 2개', '연결쇠 1개'], null]);
    await change(() => choose('경첩', '안의 것마다 세기'));
    // 지우면 처음대로이고 되돌리면 고른 대로다
    await change(() => $('.keep-drop')!.click());
    expect([kinds(), parts().length]).toEqual([['경첩 3개', '레일 2개', '연결쇠 1개'], count]);
    await change(() => $('.keep-undo')!.click());
    expect(kinds()).toEqual(['레일 2개', '연결쇠 1개']);
    // 연결쇠는 나무라고 끄면 돌아오고, 뺀 것은 레일뿐이다
    await change(() => lineOf('연결쇠').querySelector<HTMLInputElement>('.goods-pick > input')!.click());
    expect(status()).toMatch(/철물로 세어 뺀 부품 2종, 4개$/);
  });

  it('바깥 묶음이 여럿이면 이름이 같은 것은 한 단추로 모으고, 여섯이 넘으면 더 보기로 끝까지 볼 수 있다', async () => {
    await open(shelves(), 8);
    await showGoods();
    const line = lineOf('경첩');
    const named = (): string[] => levels('경첩').map((b) => /「(.+)」/.exec(b.textContent!)?.[1] ?? b.textContent!);
    expect(named()).toEqual(['안의 것마다 세기', 'ㄱ', 'ㄴ', 'ㄷ', 'ㄹ', 'ㅁ', 'ㅂ', '… 2개 더 보기']);
    line.querySelector<HTMLElement>('.more-btn')!.click();
    expect(named().slice(6)).toEqual(['ㅂ', 'ㅅ', '세트']);
    // 폭이 달라 종류가 갈린 두 세트를 함께 묶는다
    await change(() => choose('경첩', '바깥 묶음 「세트」 하나로 세기'));
    expect([texts('.goods > .goods-list .goods-row').map((x) => x.split(' | ').slice(0, 2).join(' ')), parts().length]).toEqual([['경첩 7개', '세트 1개', '세트 1개'], 7]);
  });

  it('두 판을 견줄 때 철물은 두 판에서 모두 빠지고, 다시 넣으면 다시 견준다. 네 언어에 한국어가 남지 않는다', async () => {
    await open(kitchen({ hinges: 3, wide: 20 }), 7);
    const { versus } = view as unknown as { versus: { start(f: File, s: unknown, g: boolean): Promise<void> } };
    await versus.start(new File([kitchen() as BlobPart], '앞.skp'), (view as unknown as { scope: unknown }).scope, false);
    const items = (): string[] => texts('.ver-row').map((x) => x.split(' | ').slice(0, 3).join(' '));
    expect(items().filter((x) => /경첩|컵|팔|받침|쇠|레일|바깥|안 /.test(x))).toEqual([]);
    expect([items().filter((x) => x.includes('문')).length, body.textContent!.includes('뺀 부품은 견주지 않았습니다(앞 판 11개, 지금 14개).')]).toEqual([2, true]);
    await change(() => $('.plate-bare')!.click());
    await until(() => items().some((x) => x.includes('받침')), '다시 견주는 중');
    expect(body.textContent).not.toContain('뺀 부품은 견주지 않았습니다');
    await change(() => $('.plate-bare')!.click());
    await until(() => items().length > 0 && !items().some((x) => x.includes('받침')), '다시 견주는 중');
    await showGoods();
    const back = location.pathname + location.search;
    /** 파일의 이름은 옮기지 않는다 */
    const plain = (s: string): string => s.replace(/냉장고 옆|냉장고 문|냉장고|옆판|밑판|선반|경첩|연결쇠|쇠판|쇠막대|레일 한 쌍|레일|바깥|받침|부엌|앞\.skp|[문쪽컵팔안장]/g, '');
    let dispose: (() => void) | undefined;
    try {
      for (const lang of ['en', 'de', 'ja', 'zh-CN'] as const) {
        history.replaceState(null, '', `/opencad-skp/${lang}/`);
        dispose = await installLocalization(document.body);
        d.selection = null;
        body.replaceChildren();
        view.render(body);
        await until(() => !!$('.goods-row') && !/[가-힣]/.test(plain(body.textContent!)), `${lang}에 남은 한국어: ${plain(body.textContent!).match(/.{0,30}[가-힣]+/)?.[0]}`);
        expect([...body.querySelectorAll('[aria-label]')].map((x) => x.getAttribute('aria-label')!).filter((x) => /[가-힣]/.test(x))).toEqual([]);
        dispose();
      }
    } finally {
      dispose?.();
      history.replaceState(null, '', back);
      await installLocalization(document.body).then((f) => f());
    }
  });
});
