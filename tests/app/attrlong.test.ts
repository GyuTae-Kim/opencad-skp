// @vitest-environment jsdom
/**
 * 아주 긴 속성 글 값 늦게 넘기기(47차): 해석 워커가 앞부분만 장면 정보에 남기고 원래 글을 Blob으로 넘기며(worker/attrlong.ts),
 * 선택 탭의 속성 사전 칸(app/attrview.ts)은 "전체 값 보기"를 누르면 그 자리만 읽어 원래 글을 보인다.
 */
import { describe, expect, it } from 'vitest';
import { splitLongAttrs } from '../../src/worker/attrlong';
import { attrSection, longRefs } from '../../src/app/attrview';
import { ATTR_KEY_LIMIT, ATTR_VALUE_CHARS, attributeDicts, attributeText } from '../../src/app/entity';
import { ATTR_HEAD_CHARS, ATTR_LONG_CHARS, type AttrLong, type AttrLongRef } from '../../src/app/protocol';
import type { SkpAttrDictsMeta } from '../../src/meta';
import type { SkpDoc } from '../../src/app/doc';
import { skpToScene } from '../../src/index';
import { mfcOf, vffOf, type Attr, type Model } from '../twowriters';

/** Blob 바이트(jsdom Blob에는 arrayBuffer·text가 없어 FileReader로 읽는다) */
async function blobBytes(b: Blob): Promise<Uint8Array> {
  if (typeof b.arrayBuffer === 'function') return new Uint8Array(await b.arrayBuffer());
  return new Promise((ok, fail) => {
    const fr = new FileReader();
    fr.onload = () => ok(new Uint8Array(fr.result as ArrayBuffer));
    fr.onerror = () => fail(fr.error);
    fr.readAsArrayBuffer(b);
  });
}
async function sliceText(long: AttrLong, r: AttrLongRef): Promise<string> {
  const all = await blobBytes(long.blob);
  return new TextDecoder().decode(all.subarray(r.at, r.at + r.bytes));
}

const big = (n: number, s = 'ab가') => s.repeat(Math.ceil(n / s.length)).slice(0, n);

describe('해석 워커: 긴 글 값을 앞부분으로 바꾸고 원래 글은 Blob으로', () => {
  it('문턱보다 긴 글만 앞부분(화면이 자르는 글자 + 1)으로, 짧은 글·수·목록은 그대로', async () => {
    const long1 = big(ATTR_LONG_CHARS + 1);
    const long2 = big(250_000, '값😀z');
    const attrs: SkpAttrDictsMeta[] = [{ r: { a: long1, b: 'short', n: 3 } }, { s: { c: big(ATTR_LONG_CHARS), d: long2, e: [1, 2] as never } }];
    const res = splitLongAttrs(attrs)!;
    expect(ATTR_HEAD_CHARS).toBe(ATTR_VALUE_CHARS + 1);
    expect(res.refs.map((r) => [r.i, r.d, r.k, r.chars])).toEqual([
      [0, 'r', 'a', long1.length],
      [1, 's', 'd', long2.length],
    ]);
    expect(attrs[0]!.r!.a).toBe(long1.slice(0, ATTR_HEAD_CHARS));
    expect(attrs[0]!.r!.b).toBe('short');
    expect(attrs[1]!.s!.c).toHaveLength(ATTR_LONG_CHARS);
    expect(attrs[1]!.s!.e).toEqual([1, 2]);
    // 원래 글은 Blob의 그 자리(UTF-8 — 한글·서로게이트 짝 포함)
    expect(await sliceText(res, res.refs[0]!)).toBe(long1);
    expect(await sliceText(res, res.refs[1]!)).toBe(long2);
    // 화면 글은 예전과 같다(2,000자 + …)
    expect(attributeText(attrs[0]!.r!.a)).toBe(attributeText(long1));
  });

  it('같은 사전 객체를 여러 자리가 가리키면 같은 Blob 자리를 함께 쓴다, 긴 값이 없으면 null', async () => {
    const shared = { k: big(10_000) };
    const attrs: SkpAttrDictsMeta[] = [{ a: shared }, { b: shared }];
    const res = splitLongAttrs(attrs)!;
    expect(res.refs.map((r) => [r.i, r.d, r.k, r.at])).toEqual([
      [0, 'a', 'k', 0],
      [1, 'b', 'k', 0],
    ]);
    expect(await sliceText(res, res.refs[1]!)).toBe(big(10_000));
    expect(splitLongAttrs([{ a: { k: 'x' } }])).toBeNull();
    expect(splitLongAttrs(undefined)).toBeNull();
  });
});

describe('속성 사전 칸: 전체 값 보기', () => {
  it('긴 값 줄에만 단추, 누르면 원래 글을 읽기 전용 글 칸에', async () => {
    const original = big(50_000, '렌더 설정;');
    const attrs: SkpAttrDictsMeta[] = [{ Render: { conf: original, mode: 'fast' } }];
    const long = splitLongAttrs(attrs)!;
    // 화면 쪽 Blob(jsdom)에는 text()가 없을 수 있어 같은 바이트로 감싼다
    const bytes = await blobBytes(long.blob);
    long.blob = { slice: (a: number, b: number) => ({ text: async () => new TextDecoder().decode(bytes.subarray(a, b)) }) } as unknown as Blob;
    const doc = { attrLong: long, scene: { meta: { attributes: attrs } } } as unknown as SkpDoc;
    const dicts = attributeDicts(attrs[0]);
    expect(longRefs(long, attrs).get(dicts[0]!.src!)?.get('conf')?.chars).toBe(original.length);
    const el = attrSection(doc, { title: '', rows: [], dicts, moreDicts: [] });
    document.body.append(el);
    const btns = el.querySelectorAll<HTMLButtonElement>('button.attr-more');
    expect(btns).toHaveLength(1);
    expect(btns[0]!.textContent).toBe(`전체 값 보기(${original.length.toLocaleString('ko-KR')}자)`);
    expect(btns[0]!.type).toBe('button');
    // 줄 글은 예전처럼 2,000자 + …
    // 값(파일 글)은 번역층에서 뺀 묶음 안에(52차), 단추는 그 밖이라 옮겨진다
    expect(el.querySelector('.prop-row .v [translate="no"]')!.getAttribute('title')).toBe(attributeText(original));
    expect(btns[0]!.closest('[translate="no"]')).toBeNull();
    btns[0]!.click();
    await new Promise((r) => setTimeout(r, 0));
    const box = el.querySelector<HTMLTextAreaElement>('textarea.attr-full')!;
    expect(box.value).toBe(original);
    expect(box.readOnly).toBe(true);
    // 누른 단추가 사라져도 키보드 초점은 글 칸으로
    expect(document.activeElement).toBe(box);
    expect(box.getAttribute('aria-label')).toBe('conf 전체 값');
    expect(el.querySelector('button.attr-more')).toBeNull();
    el.remove();
  });

  it('146차: 2,000자에서 자른 글 값 가운데 워커가 떼지 않은 것(4,000자 이하 — 장면 정보에 통째로)도 같은 단추로 원래 글을', async () => {
    const mid = big(ATTR_LONG_CHARS, 'XML;');
    const edge = big(ATTR_VALUE_CHARS + 1);
    const attrs: SkpAttrDictsMeta[] = [{ V: { conf: mid, edge, full: big(ATTR_VALUE_CHARS), list: [big(ATTR_VALUE_CHARS)] as never } }];
    // 워커는 4,000자 이하 글을 떼지 않는다 — Blob 자리 없음
    expect(splitLongAttrs(attrs)).toBeNull();
    const doc = { scene: { meta: { attributes: attrs } } } as unknown as SkpDoc;
    const el = attrSection(doc, { title: '', rows: [], dicts: attributeDicts(attrs[0]), moreDicts: [] });
    document.body.append(el);
    // 자른 글 줄(conf·edge)에만 — 자르지 않은 2,000자 글·글이 아닌 목록(화면 글은 잘려도)은 그대로
    const btns = [...el.querySelectorAll<HTMLButtonElement>('button.attr-more')];
    expect(btns.map((b) => [b.closest('.prop-row')!.querySelector('.k')!.textContent, b.textContent])).toEqual([
      ['conf', `전체 값 보기(${ATTR_LONG_CHARS.toLocaleString('ko-KR')}자)`],
      ['edge', `전체 값 보기(${(ATTR_VALUE_CHARS + 1).toLocaleString('ko-KR')}자)`],
    ]);
    // 줄 글·도움말은 예전처럼 2,000자 + …
    expect(btns[0]!.closest('.prop-row')!.querySelector('.v [translate="no"]')!.getAttribute('title')).toBe(attributeText(mid));
    btns[0]!.click();
    await new Promise((r) => setTimeout(r, 0));
    const box = el.querySelector<HTMLTextAreaElement>('textarea.attr-full')!;
    expect(box.value).toBe(mid);
    expect(box.readOnly).toBe(true);
    expect(document.activeElement).toBe(box);
    expect(box.getAttribute('aria-label')).toBe('conf 전체 값');
    expect(el.querySelectorAll('button.attr-more')).toHaveLength(1);
    el.remove();
  });

  it('긴 값이 없는 문서는 예전 칸 그대로(전체 값 단추 없음 — 나머지 사전은 「… n개 더 보기」, 505차)', () => {
    const attrs: SkpAttrDictsMeta[] = [{ A: { k: 'v' } }];
    const doc = { scene: { meta: { attributes: attrs } } } as unknown as SkpDoc;
    const el = attrSection(doc, { title: '', rows: [], dicts: attributeDicts(attrs[0], 'definition'), moreDicts: attributeDicts({ B: { k: 1 }, C: { k: 2 } }) });
    expect(el.querySelector('h3')!.textContent).toBe('속성 사전');
    expect(el.querySelector('summary')!.textContent).toBe('A정의1개');
    expect([...el.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['… 2개 더 보기']);
    expect(el.querySelector('.hint')).toBeNull();
  });

  it('152차: 전체 값을 읽지 못해 버튼 자리에 새로 붙는 글은 role=alert(화면 읽기 프로그램이 읽게 — NC 135·STEP 143차 꼴), 처음 그린 「더 보기」는 알림 아님', async () => {
    const attrs: SkpAttrDictsMeta[] = [{ Render: { conf: big(50_000, '렌더 설정;') } }];
    const long = splitLongAttrs(attrs)!;
    // Blob을 읽지 못함(디스크로 내린 Blob이 사라짐 등)
    long.blob = { slice: () => ({ text: () => Promise.reject(new Error('NotReadableError')) }) } as unknown as Blob;
    const doc = { attrLong: long, scene: { meta: { attributes: attrs } } } as unknown as SkpDoc;
    const el = attrSection(doc, { title: '', rows: [], dicts: attributeDicts(attrs[0]), moreDicts: attributeDicts({ B: { k: 1 } }) });
    document.body.append(el);
    el.querySelector<HTMLButtonElement>('button.attr-more')!.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(el.querySelector('button.attr-more')).toBeNull();
    const note = el.querySelector<HTMLElement>('.prop-row .hint')!;
    expect(note.textContent).toBe('전체 값을 읽지 못했습니다.');
    // aria-live 없이 role=alert(새로 붙어도 읽힘 — 알림 상자 오류와 같은 꼴)
    expect(note.getAttribute('role')).toBe('alert');
    expect(note.hasAttribute('aria-live')).toBe(false);
    // 처음 그린 칸의 나머지 사전 버튼(505차 — 전에는 줄인 사전 수 글)은 알림이 아니다(패널이 선택 탭을 다시 그릴 때마다 읽히지 않게)
    const more = el.querySelector<HTMLElement>(':scope > .more-btn')!;
    expect(more.textContent).toBe('… 1개 더 보기');
    expect(more.hasAttribute('role')).toBe(false);
    el.remove();
  });
});

describe('속성 사전 줄을 설명 목록으로(171차 — WCAG 1.3.1 정보와 관계, 패널 이름·값 줄과 같은 꼴)', () => {
  it('사전마다 요약 뒤 열쇠·값 줄을 dl 하나로 묶고(줄 칸 div > dt.k + dd.v — 클래스·글 그대로), 나머지 열쇠 「더 보기」는 dl 밖, 전체 값 보기 버튼은 값 칸 dd 안', () => {
    const many: Record<string, string> = {};
    for (let i = 0; i <= ATTR_KEY_LIMIT; i++) many[`k${String(i).padStart(4, '0')}`] = `v${i}`;
    const attrs: SkpAttrDictsMeta[] = [{ A: { conf: big(ATTR_VALUE_CHARS + 1), mode: 'fast' }, B: many }];
    const doc = { scene: { meta: { attributes: attrs } } } as unknown as SkpDoc;
    const el = attrSection(doc, { title: '', rows: [], dicts: attributeDicts(attrs[0]), moreDicts: [] });
    const dicts = [...el.querySelectorAll('details.attr-dict')];
    // 고치기 전: 요약 뒤 줄 칸(DIV)이 사전 칸에 바로 — 열쇠와 값이 짝 없는 두 글
    expect(dicts.map((x) => [...x.children].map((c) => c.tagName))).toEqual([
      ['SUMMARY', 'DL'],
      ['SUMMARY', 'DL', 'BUTTON'],
    ]);
    const rows = [...el.querySelectorAll('.prop-row')];
    expect(rows).toHaveLength(2 + ATTR_KEY_LIMIT);
    expect(new Set(rows.map((r) => [r.parentElement!.tagName, r.tagName, ...[...r.children].map((c) => `${c.tagName}.${c.className}`)].join(' ')))).toEqual(
      new Set(['DL DIV DT.k DD.v']),
    );
    expect([...dicts[0]!.querySelectorAll('dt')].map((t) => [t.textContent, t.getAttribute('translate')])).toEqual([
      ['conf', 'no'],
      ['mode', 'no'],
    ]);
    expect(el.querySelector('button.attr-more')!.closest('dd')!.className).toBe('v');
    expect(dicts[1]!.querySelector(':scope > button.more-btn')!.textContent).toBe('… 1개 더 보기');
  });
});

// 512차: 목록 속성 값은 해석기가 화면용 글로 바꿀 때(src/scene-meta.ts attrValueMeta) 256개에서 「, …」로, 9겹부터 「[…]」로 잘라,
// 선택 탭 줄 글에도 「전체 값 보기」에도 257째 원소부터·9겹 안쪽은 볼 길이 없었다(사용자 원칙 — 크기로 자르지 말 것, 끝까지 볼 길이 있어야 한다).
// 이제 해석기가 읽은 만큼(목록 깊이 32겹 — 해석기 한도) 모두 글로 바꾸고, 긴 글은 47·146차 길(해석 워커가 떼어 「전체 값 보기」)로 끝까지 보인다.
describe('512차: 목록 속성 값을 자르지 않음', () => {
  const ints = (n: number): Attr[] => Array.from({ length: n }, (_, i) => ({ i32: i }));
  const listText = (n: number): string => `[${Array.from({ length: n }, (_, i) => i).join(', ')}]`;
  let deep: Attr = [{ i32: 7 }];
  for (let i = 1; i < 12; i++) deep = [deep];
  const model: Model = {
    layers: [{ name: 'Layer0' }],
    root: {
      pts: [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]],
      faces: [{ loops: [[0, 1, 2, 3]] }],
      attrs: [['목록', [['짧음', ints(300)], ['긺', ints(3000)], ['깊음', deep]]]],
    },
  };

  it.each([
    ['2021+ 꼴', vffOf],
    ['2020 이하 꼴', mfcOf],
  ] as const)('%s 모형의 목록 300개·3,000개·12겹 — 장면 정보 글에 끝 원소까지, 선택 탭 줄 글·「전체 값 보기」로 끝까지', async (_name, write) => {
    const sc = skpToScene(write(model), { name: 't' });
    const attrs = (sc.meta as { attributes?: SkpAttrDictsMeta[] }).attributes!;
    const at = attrs.findIndex((a) => a['목록']);
    expect(at).toBeGreaterThanOrEqual(0);
    const dict = attrs[at]!['목록']!;
    // 고치기 전: 짧음 「[0, …, 255, …]」, 긺도 256개에서, 깊음은 9겹째가 「[…]」
    expect(dict['짧음']).toBe(listText(300));
    expect(dict['긺']).toBe(listText(3000));
    expect(dict['깊음']).toBe(`${'['.repeat(12)}7${']'.repeat(12)}`);
    // 앱 길: 해석 워커가 긴 글(4,000자 넘음 — 긺)을 떼고, 선택 탭 속성 칸이 그린다
    const long = splitLongAttrs(attrs)!;
    expect(long.refs.map((r) => r.k)).toEqual(['긺']);
    const bytes = await blobBytes(long.blob);
    long.blob = { slice: (a: number, b: number) => ({ text: async () => new TextDecoder().decode(bytes.subarray(a, b)) }) } as unknown as Blob;
    const doc = { attrLong: long, scene: { meta: { attributes: attrs } } } as unknown as SkpDoc;
    const el = attrSection(doc, { title: '', rows: [], dicts: attributeDicts(attrs[at]), moreDicts: [] });
    document.body.append(el);
    const rows = new Map([...el.querySelectorAll('.prop-row')].map((r) => [r.querySelector('.k')!.textContent!, r]));
    // 2,000자 아래 목록은 줄 글이 곧 전체(끝 원소 299까지)
    expect(rows.get('짧음')!.querySelector('.v [translate="no"]')!.textContent).toBe(listText(300));
    expect(rows.get('깊음')!.querySelector('.v [translate="no"]')!.textContent).toBe(dict['깊음']);
    // 긴 목록은 「전체 값 보기」로 끝 원소 2999까지
    const btn = rows.get('긺')!.querySelector<HTMLButtonElement>('button.attr-more')!;
    expect(btn.textContent).toBe(`전체 값 보기(${listText(3000).length.toLocaleString('ko-KR')}자)`);
    btn.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(rows.get('긺')!.querySelector<HTMLTextAreaElement>('textarea.attr-full')!.value).toBe(listText(3000));
    el.remove();
  });
});

// 531차: 같은 수가 선택 탭 속성 칸에서 자리마다 다른 글로 보였다 — 홀로 있는 값은 화면이 유효 숫자 12자리로(1234567890123.4 → 「1234567890120」 — 정수 자리가 바뀜),
// 목록 안은 해석 워커가 날 String으로(「[0.30000000000000004]」), 점·벡터 성분은 1e-9 반올림으로 적었다. 이제 셋 모두 attrNumberText(format.ts) 한 꼴 —
// 정수 자리는 그대로, 끝 잡음만 유효 숫자 15자리에서 걷고 지수 꼴 없이. 실제 앱(SkpViewerApp) 셈: 고치기 전 두 꼴 모두 열 묶음 가운데 여섯이 자리마다 다르고 둘은 정수 자리가 바뀜, 고친 뒤 0
describe('531차: 속성 칸의 같은 수는 홀로·목록 안·점과 벡터 성분에서 같은 글', () => {
  const NUMS: [string, number, string][] = [
    ['큰 수', 1234567890123.4, '1234567890123.4'],
    ['끝 잡음', 0.1 + 0.2, '0.3'],
    ['긴 소수', 1734567890.1234567, '1734567890.12346'],
    ['음수 잡음', -2.5400000000000005, '-2.54'],
    ['정수', 1234567, '1234567'],
    ['아주 큼', 1e21, '1000000000000000000000'],
    ['아주 작음', 1e-7, '0.0000001'],
    ['수 아님', NaN, 'NaN'],
  ];
  const kv: [string, Attr][] = [];
  for (const [k, v] of NUMS) kv.push([`${k} 홀로`, { f64: v }], [`${k} 목록`, [{ f64: v }, { i32: 1 }]], [`${k} 벡터`, { vec: [v, 0, 0] }]);
  // 길이·점은 모형 단위 글(550차 — 단위 설정이 없는 모형은 인치)
  kv.push(['길이 홀로', { length: 1234567890123.4 }], ['길이 목록', [{ length: 1234567890123.4 }]], ['길이 점', { point: [1234567890123.4, 0, 0] }]);
  const model: Model = {
    layers: [{ name: 'Layer0' }],
    root: { pts: [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]], faces: [{ loops: [[0, 1, 2, 3]] }], attrs: [['수', kv]] },
  };

  it.each([
    ['2021+ 꼴', vffOf],
    ['2020 이하 꼴', mfcOf],
  ] as const)('%s', (_name, write) => {
    const attrs = (skpToScene(write(model), { name: 't' }).meta as { attributes?: SkpAttrDictsMeta[] }).attributes!;
    const at = attrs.findIndex((a) => a['수']);
    const doc = { scene: { meta: { attributes: attrs } } } as unknown as SkpDoc;
    const el = attrSection(doc, { title: '', rows: [], dicts: attributeDicts(attrs[at]), moreDicts: [] });
    document.body.append(el);
    const shown = new Map([...el.querySelectorAll('.prop-row')].map((r) => [r.querySelector('.k')!.textContent!, r.querySelector('.v [translate="no"]')!.textContent!]));
    el.remove();
    const got = (k: string): string[] => [shown.get(`${k} 홀로`)!, shown.get(`${k} 목록`)!, shown.get(`${k} 벡터`) ?? shown.get(`${k} 점`)!];
    for (const [k, , want] of NUMS) expect(got(k), k).toEqual([want, `[${want}, 1]`, `(${want}, 0, 0)`]);
    expect(got('길이')).toEqual(['1234567890123.40"', '[1234567890123.40"]', '(1234567890123.40", 0.00", 0.00")']);
  });
});

// 534차: float 꼴(4바이트 — 2021+ 38A8, 2020 이하 값 꼴 5)로 저장한 속성 값이 float 자리 너머까지 보였다 — 해석기가 float를 double로 넓힌 값 그대로 넘겨
// 0.1이 「0.100000001490116」, 123456.789가 「123456.7890625」(531차 남은 일 (2)). 이제 해석기가 그 float로 되읽히는 가장 짧은 십진 수로 넘긴다
// (vffcommon.ts floatValue — Java SE 21 Float.toString의 고르기). 정수는 저장한 그대로(16777217을 float로 적으면 16777216), 같은 값의 double 꼴은 그대로
describe('534차: float 꼴 속성 값은 그 float의 가장 짧은 십진 수로', () => {
  const F32: [string, number, string, string][] = [
    // [열쇠, 적은 값, 고치기 전 글, 보일 글]
    ['0.1', 0.1, '0.100000001490116', '0.1'],
    ['1.1', 1.1, '1.10000002384186', '1.1'],
    ['음수', -2.54, '-2.53999996185303', '-2.54'],
    ['아주 작음', 1e-7, '0.000000100000001', '0.0000001'],
    ['여덟 자리', 0.123456789, '0.123456791043282', '0.12345679'],
    ['큰 소수', 123456.789, '123456.7890625', '123456.79'],
    ['이진 소수', 0.5, '0.5', '0.5'],
    ['정수', 16777217, '16777216', '16777216'],
  ];
  const kv: [string, Attr][] = [];
  for (const [k, v] of F32) kv.push([`${k} 홀로`, { f32: v }], [`${k} 목록`, [{ f32: v }, { i32: 1 }]]);
  // 같은 값을 double로 적은 것은 그대로(float 꼴만 바뀜)
  kv.push(['double 0.1', { f64: Math.fround(0.1) }], ['double 목록', [{ f64: Math.fround(0.1) }]]);
  const model: Model = {
    layers: [{ name: 'Layer0' }],
    root: { pts: [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]], faces: [{ loops: [[0, 1, 2, 3]] }], attrs: [['float', kv]] },
  };

  it.each([
    ['2021+ 꼴', vffOf],
    ['2020 이하 꼴', mfcOf],
  ] as const)('%s', (_name, write) => {
    const attrs = (skpToScene(write(model), { name: 't' }).meta as { attributes?: SkpAttrDictsMeta[] }).attributes!;
    const at = attrs.findIndex((a) => a['float']);
    const raw = attrs[at]!['float']!;
    const doc = { scene: { meta: { attributes: attrs } } } as unknown as SkpDoc;
    const el = attrSection(doc, { title: '', rows: [], dicts: attributeDicts(attrs[at]), moreDicts: [] });
    document.body.append(el);
    const shown = new Map([...el.querySelectorAll('.prop-row')].map((r) => [r.querySelector('.k')!.textContent!, r.querySelector('.v [translate="no"]')!.textContent!]));
    el.remove();
    for (const [k, v, , want] of F32) {
      expect([shown.get(`${k} 홀로`), shown.get(`${k} 목록`)], k).toEqual([want, `[${want}, 1]`]);
      // 장면 정보의 수는 저장한 float와 같은 float로 되읽힌다(잃는 것 없음)
      expect(Math.fround(raw[`${k} 홀로`] as number), k).toBe(Math.fround(v));
    }
    expect([shown.get('double 0.1'), shown.get('double 목록')]).toEqual(['0.100000001490116', '[0.100000001490116]']);
  });
});

// 550차: 길이 형 값과 점 성분이 단위 없는 수였다 — cm 모형의 10인치가 「254」(장면 mm로 바꾼 수), m 모형이면 「0.254」. Ruby API Length#to_s는 모형 단위로 적고,
// Point3d#x·y·z는 Length다. 이제 크기 줄과 같은 꼴·자릿수에 단위를 붙이고, 그 자릿수로 반올림되는 값은 저장한 값을 그대로 적는다. 벡터는 길이가 아니라 수 그대로
describe('550차: 길이·점 속성 값은 모형 단위 글로', () => {
  const kv: [string, Attr][] = [
    ['길이', { length: 10 }],
    ['반올림될 길이', { length: 10.33 }],
    ['음수', { length: -2.5 }],
    ['영', { length: 0 }],
    ['문 높이', { length: 96 }],
    ['점', { point: [10, 0, -2.5] }],
    ['목록', ['가', { length: 10 }, true, { point: [1, 0, 0] }]],
    ['벡터', { vec: [0, 0, 1] }],
    ['수', { f64: 10 }],
  ];
  const model = (unit: number, format: number, precision: number, hide: boolean): Model => ({
    layers: [{ name: 'Layer0' }],
    root: { pts: [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]], faces: [{ loops: [[0, 1, 2, 3]] }], attrs: [['값', kv]] },
    options: [['UnitsOptions', [['LengthUnit', { i32: unit }], ['LengthFormat', { i32: format }], ['LengthPrecision', { i32: precision }], ['SuppressUnitsDisplay', hide]]]],
  });
  const CM = ['25.4 cm', '26.2382 cm', '-6.35 cm', '0.0 cm', '243.84 cm', '(25.4 cm, 0.0 cm, -6.35 cm)', '["가", 25.4 cm, true, (2.54 cm, 0.0 cm, 0.0 cm)]', '(0, 0, 1)', '10'];
  const CASES: [string, [number, number, number, boolean], string[]][] = [
    ['cm · 소수 한 자리', [3, 0, 1, false], CM],
    // 단위를 숨긴 모형도 단위를 붙인다: 열쇠가 파일 글이라 단위가 없으면 「수」 줄의 10과 가를 길이 없다
    ['cm · 단위 숨김', [3, 0, 1, true], CM],
    ['m · 소수 두 자리', [4, 0, 2, false], ['0.254 m', '0.262382 m', '-0.0635 m', '0.00 m', '2.4384 m', '(0.254 m, 0.00 m, -0.0635 m)', '["가", 0.254 m, true, (0.0254 m, 0.00 m, 0.00 m)]', '(0, 0, 1)', '10']],
    ['건축 · 1/8인치', [0, 1, 3, false], ['10"', '10.33"', '-2 1/2"', '0"', "8'", '(10", 0", -2 1/2")', '["가", 10", true, (1", 0", 0")]', '(0, 0, 1)', '10']],
  ];
  const shown = (bytes: Uint8Array): (string | undefined)[] => {
    const attrs = (skpToScene(bytes, { name: 't' }).meta as { attributes?: SkpAttrDictsMeta[] }).attributes!;
    const at = attrs.findIndex((x) => x['값']);
    const doc = { scene: { meta: { attributes: attrs } } } as unknown as SkpDoc;
    const el = attrSection(doc, { title: '', rows: [], dicts: attributeDicts(attrs[at]), moreDicts: [] });
    const rows = new Map([...el.querySelectorAll('.prop-row')].map((r) => [r.querySelector('.k')!.textContent!, r.querySelector('.v [translate="no"]')?.textContent ?? '']));
    return kv.map(([k]) => rows.get(k));
  };

  it.each(CASES)('%s: 2021+ 꼴과 2020 이하 꼴이 같은 글', (_name, units, want) => {
    expect(shown(vffOf(model(...units)))).toEqual(want);
    expect(shown(mfcOf(model(...units)))).toEqual(want);
  });
});
