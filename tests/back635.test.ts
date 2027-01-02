/**
 * 635차: 고친 가구를 SketchUp이 여는 COLLADA 파일로(src/convert/dae.ts · daeread.ts · backjob.ts, 워커의 fittedPlates back). 화면은 tests/app/back635.test.ts. 답은 손으로 셈한 것이다. 많은 꼴(뒤집고 늘이고 겹친 컴포넌트, 휜 판, 먼 원점, 크기와 구멍을 바꾼 장)은 저장소에 넣지 않은 자가 앱의 읽기를 쓰지 않는 따로 짠 읽기로 본다
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { apartsOf } from '../src/app/apartmesh';
import type { BackAsk, BackReport, FitAsk, PastAsk, PlateList, SizeAsk } from '../src/app/protocol';
import { readTree } from '../src/app/tree';
import { backFile } from '../src/convert/backjob';
import { type Dae, sceneToDae, type Taken, takeScene } from '../src/convert/dae';
import { type Placed, proveDae, readDae, readXml } from '../src/convert/daeread';
import { finishedPlates, fittedPlates, sceneToPlates } from '../src/convert/platesjob';
import { pngRgb } from '../src/app/skpwrite';
import { readSkpImages, skpToScene } from '../src/index';
import { readZipDirectory, readZipItem } from '../src/zip';
import { cabinet, kitchenBytes } from './deedents';
import { type Scene, scopeOf } from './finishents';
import { carved } from './plateents';
import { type Ents, type Model, type V, vffOf } from './twowriters';

const read = (bytes: Uint8Array): Scene => skpToScene(bytes, { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true, placements: true });
const ASK: BackAsk = { loose: '그냥 놓인 것', when: '2027-01-02T00:00:00Z', units: [] };
const MM = (v: number): number => +(v * 25.4).toFixed(2) + 0;
/** 놓인 것마다: 이름의 줄 → 상자(mm)와 부피(dm³) */
const flat = (l: readonly Placed[], up = ''): Record<string, unknown[]> => Object.fromEntries(l.flatMap((p) => { const at = `${up}${p.name}`; const box = [0, 1, 2].map((c) => p.pts.reduce<[number, number]>((m, q) => [Math.min(m[0], MM(q[c]!)), Math.max(m[1], MM(q[c]!))], [Infinity, -Infinity])); return [...(p.pts.length ? [[at, [...box, +((p.volume * 25.4 ** 3) / 1e6).toFixed(4)]] as const] : []), ...Object.entries(flat(p.kids, `${at}/`))]; }));

/** 이웃한 면의 변과 맞지 않는 변: 금의 끝이나 꼭짓점이 옆 변의 가운데에 놓이면 남는다 */
const open = (text: string): string[] => kidsOf(readXml(text), 'mesh').flatMap((m, g) => { const e = kidsOf(m, 'polygons').flatMap((q) => q.kids.filter((x) => x.name === 'p').flatMap((x) => { const l = x.text.split(' ').filter((_, k) => k % 2 === 0); return l.map((a, k) => `${a} ${l[(k + 1) % l.length]!}`); })); const has = new Set(e); return e.filter((x) => !has.has(x.split(' ').reverse().join(' '))).map((x) => `${g}: ${x}`); });
type Tag = ReturnType<typeof readXml>;
const kidsOf = (t: Tag, name: string): Tag[] => t.kids.flatMap((x) => (x.name === name ? [x] : kidsOf(x, name)));

// ───────────────────────── 차례로 고친 부엌 ─────────────────────────

describe('635차: 차례로 고친 가구를 그대로 담는다', () => {
  let scene: Scene;
  let past: PastAsk[];
  const named = (s: Scene, l: PlateList) => { const t = readTree(s)!; return apartsOf({ scene: s, tree: t }, l).map((a) => t.definitionNames[t.definition[a.node]!]!); };
  const run = async (more: Partial<BackAsk> = {}, steps = past): Promise<{ text: string; back: BackReport }> => { const scope = scopeOf(scene); const r = await fittedPlates(scene, '부엌.skp', { ...scope, plates: { ...scope.plates, past: steps, back: { ...ASK, ...more } } }); return { text: new TextDecoder().decode(r.data), back: r.back! }; };
  beforeAll(async () => {
    // A장 600(x = 0)과 B장 800(x = 900), 따로 놓은 상판(0 ~ 1,700)
    scene = read(kitchenBytes([['A장', [0, 0, 0], cabinet('A', 600)], ['B장', [900, 0, 0], cabinet('B', 800)]], [['상판', [0, -20, 720], [1700, 580, 30]]]));
    const scope = scopeOf(scene);
    const names = named(scene, sceneToPlates(scene, 'a.skp', scope).plates as PlateList);
    const size: SizeAsk = { own: names.flatMap((n, i) => (n.startsWith('A') ? [i] : [])), irons: [], right: [1, 0], front: [0, -1], to: [700, null, null], split: [{ how: 'even' }, { how: 'even' }, { how: 'even' }], parts: {}, groups: {}, kits: [], rest: true };
    const none: FitAsk = { adds: [], cuts: [] };
    const now = await fittedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, past: [{ size }], fit: none } });
    const after = named({ ...scene, ...now.made!, meta: { ...scene.meta, ...now.made!.meta } } as Scene, now.plates as PlateList);
    past = [{ size }, { adds: [{ name: '필러', mat: '', ring: [[720, 0, 0], [770, 0, 0], [770, 0, 700], [720, 0, 700]], n: [0, -1, 0], thick: 18 }], cuts: [{ i: after.indexOf('상판'), n: [0, 0, 1], ring: [[1000, 100, 750], [1400, 100, 750], [1400, 500, 750], [1000, 500, 750]] }] }];
  });
  it('처음 모형과 같은 단위와 원점에, 넓힌 장과 뚫은 상판과 더한 필러를 적는다. 구멍 난 면은 구멍이 없는 조각으로 나뉘고 입체는 닫혀 있다', async () => {
    const { text, back } = await run();
    const got = readDae(text);
    expect([got.meter, got.up, back.wrong, back.raw, back.nodes, back.split, /<ph>|<h>/.test(text), open(text)]).toEqual([0.0254, 'Z_UP', [], 0, 14, 2, false, []]);
    const at = flat(got.roots);
    // A의 속은 564 → 664. 오른 옆판만 100 간다. 상판 1700 × 580 × 30에서 400 × 400을 뚫었다
    expect([at['A장/A밑판'], at['B장/B밑판'], at['상판'], at['필러'], Object.keys(at).length]).toEqual([
      [[18, 682], [0, 560], [100, 118], +((664 * 560 * 18) / 1e6).toFixed(4)], [[918, 1682], [0, 560], [100, 118], +((764 * 560 * 18) / 1e6).toFixed(4)],
      [[0, 1700], [-20, 560], [720, 750], +((1700 * 580 * 30 - 400 * 400 * 30) / 1e6).toFixed(4)], [[720, 770], [0, 18], [0, 700], +((50 * 18 * 700) / 1e6).toFixed(4)], 10,
    ]);
  });
  it('더한 필러의 축은 제 귀에 있다. 달라진 것만 담으면 그대로인 장은 빠지고, 무엇이 얼마나 달라졌는지 센다', async () => {
    const units: BackAsk['units'] = [{ no: 1, own: [], right: [1, 0], front: [0, -1] }, { no: 2, own: [], right: [1, 0], front: [0, -1] }];
    const scope = scopeOf(scene);
    named(scene, sceneToPlates(scene, 'a.skp', scope).plates as PlateList).forEach((n, i) => { if (/^[AB]/.test(n)) units[n.startsWith('A') ? 0 : 1]!.own.push(i); });
    const { text, back } = await run({ only: true, units });
    expect(Object.keys(flat(readDae(text).roots)).sort()).toEqual(['A장/A가로대', 'A장/A뒤판', 'A장/A밑판', 'A장/A옆판', '상판', '필러']);
    expect(readXml(text).kids.length && /name="필러"><matrix>1 0 0 28\.34645669\d* 0 1 0 0 0 0 1 0 0 0 0 1<\/matrix>/.test(text)).toBe(true);
    expect(back.units.map((u) => [u.no, u.was.map(Math.round), u.now.map(Math.round), u.by.map(Math.round)])).toEqual([[1, [600, 560, 720], [700, 560, 720], [0, 0, 0]]]);
    expect(back.parts.map((p) => [p.what, p.name, p.count, p.was?.map(Math.round), p.now?.map(Math.round), p.holes]).sort((a, b) => (a[1]! < b[1]! ? -1 : 1))).toEqual([
      ['size', 'A가로대', 1, [564, 100, 18], [664, 100, 18], undefined], ['size', 'A뒤판', 1, [602, 564, 9], [664, 602, 9], undefined], ['size', 'A밑판', 1, [564, 560, 18], [664, 560, 18], undefined],
      ['holes', '상판', 1, [1700, 580, 30], [1700, 580, 30], [0, 1]], ['new', '필러', 1, undefined, [700, 50, 18], undefined],
    ]);
  });
  it('고친 것이 없으면 달라진 것만 담을 수 없고, 모두 담으면 처음 모형 그대로다', async () => {
    const [none, all] = [await run({ only: true }, []), await run({}, [])];
    expect([none.text, none.back.wrong, all.back.parts, all.back.units, flat(readDae(all.text).roots)['A장/A밑판']]).toEqual(['', [], [], [], [[18, 582], [0, 560], [100, 118], +((564 * 560 * 18) / 1e6).toFixed(4)]]);
  });
  it('먼 데에 놓인 모형에 더한 판도 0.01 mm 안이다', async () => {
    const far = read(kitchenBytes([['A장', [2.5e6, -1.7e6, 0], cabinet('A', 600)]]));
    const scope = scopeOf(far);
    const r = await fittedPlates(far, 'a.skp', { ...scope, plates: { ...scope.plates, past: [{ adds: [{ name: '필러', mat: '', ring: [[2500610.3, -1.7e6, 0], [2500660.3, -1.7e6, 0], [2500660.3, -1.7e6, 700], [2500610.3, -1.7e6, 700]], n: [0, -1, 0], thick: 18 }], cuts: [] }], back: ASK } });
    expect(flat(readDae(new TextDecoder().decode(r.data)).roots)['필러']!.slice(0, 3)).toEqual([[2500610.3, 2500660.3], [-1.7e6, -1699982], [0, 700]]);
  });
});

// ───────────────────────── 컴포넌트와 이름 ─────────────────────────

const IN = (m: readonly number[], at: V): number[] => [...m, ...at.map((v) => v / 25.4), 1];
const EYE = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const cube = (more: Partial<Ents> = {}): Ents => ({ ...carved([100, 60, 30], []), ...more });
const write = async (scene: Scene, more: Partial<BackAsk> = {}): Promise<{ d: Dae; now: Taken; r: Awaited<ReturnType<typeof backFile>>; text: string }> => { const scope = scopeOf(scene); const now = takeScene(scene, scope.parts); const d = sceneToDae(now, null, { ...ASK, ...more, only: undefined, title: 'a' }); const list = sceneToPlates(scene, 'a.skp', scope).plates as PlateList; const one = { scene, parts: scope.parts, list }; const r = await backFile(one, one, { ...ASK, ...more }, 'a'); return { d, now, r, text: new TextDecoder().decode(r.data) }; };

describe('635차: 같은 컴포넌트와 이름을 지킨다', () => {
  const NAME = '문 <왼> & "창" 🪑';
  const defs: Model['defs'] = [{ name: '상자', kind: 'component', ents: cube() }];
  const place = (m: readonly number[], x: number, more = {}) => ({ kind: 'component' as const, def: 0, m: IN(m, [x, 0, 0]), ...more });
  const model = (insts: Ents['insts'], more: Partial<Model> = {}): Scene => read(vffOf({ defs, root: { insts }, ...more } as Model));
  it('놓고 · 뒤집고 · 두 배로 늘여 쓴 것이 정의 하나를 함께 쓰고, 뒤집힌 것도 안팎이 바르다', async () => {
    const { d, r, text } = await write(model([place(EYE, 0, { name: NAME }), place([-1, 0, 0, 0, 1, 0, 0, 0, 1], 400), place([2, 0, 0, 0, 2, 0, 0, 0, 2], 600)]));
    expect([d.defs, d.shared, d.components, r.back!.wrong, text.match(/<geometry /g)!.length, text.match(/<instance_node url="#C1"\/>/g)!.length]).toEqual([1, 1, 3, [], 1, 3]);
    const roots = readDae(text).roots;
    // 상자는 0.18 dm³, 두 배면 1.44. 부호가 음수면 면이 뒤집힌 것이다
    expect(roots.map((p) => [p.name, +((p.volume * 25.4 ** 3) / 1e6).toFixed(3)])).toEqual([[NAME, 0.18], ['상자', 0.18], ['상자', 1.44]]);
    expect(text).toContain('name="문 &#60;왼&#62; &#38; &#34;창&#34; 🪑"');
  });
  it('놓은 것에 다르게 칠했으면 정의가 갈리고 둘째부터 #1이 붙는다. 칠하지 않은 면에는 재질이 없다', async () => {
    const { d, text } = await write(model([place(EYE, 0), place(EYE, 200, { mat: 0 }), place(EYE, 400, { mat: 1 }), place(EYE, 600, { mat: 0 })], { materials: [{ name: '참나무', rgb: [200, 100, 0] }, { name: '유리', rgb: [0, 0, 255], opacity: 0.25 }] }));
    expect([d.defs, [...text.matchAll(/<node id="C\d+" name="([^"]+)"/g)].map((m) => m[1]).sort(), d.paints.map((p) => [p.as, p.alpha])]).toEqual([3, ['상자', '상자#1', '상자#2'], [['참나무', 1], ['유리', 0.25]]]);
    expect([text.match(/<polygons count="6">/g)!.length, /<effect id="E2">.*<transparency><float>0\.25<\/float><\/transparency>/.test(text)]).toEqual([1, true]);
  });
  it('이름에 쓸 수 없는 글자는 _로 바꾸고 그 수를 센다. 고르면 띄어쓰기와 기호도 바꿔 규격의 이름이 된다', async () => {
    const s = model([place(EYE, 0, { name: '1번 (문)\u0007' }), place(EYE, 200, { name: '선반' })]);
    const [as, plain] = [await write(s), await write(s, { plain: true })];
    expect([as, plain].map(({ r, text }) => [r.back!.renamed, r.back!.wrong, readDae(text).roots.map((p) => p.name)])).toEqual([[1, [], ['1번 (문)_', '선반']], [1, [], ['_1번__문__', '선반']]]);
  });
  it('다보 구멍이 두 줄인 판과 오목한 판: 나눈 금이 모서리로 적히지 않고, 곧은 변 위의 이웃 꼭짓점까지 맞아 닫혀 있다', async () => {
    /** 고리들을 18 두께로 세운 것. 구멍은 시계로 돈다 */
    const plate = (loops: [number, number][][]): Ents => { const pts: V[] = []; const put = (z: number): number[][] => loops.map((l) => l.map(([x, y]) => pts.push([x / 25.4, y / 25.4, z / 25.4]) - 1)); const [hi, lo] = [put(18), put(0)]; return { pts, faces: [{ loops: hi }, { loops: lo.map((l) => [...l].reverse()) }, ...hi.flatMap((l, k) => l.map((v, i) => ({ loops: [[v, lo[k]![i]!, lo[k]![(i + 1) % l.length]!, l[(i + 1) % l.length]!]] })))] }; };
    const dot = (x: number, y: number): [number, number][] => Array.from({ length: 12 }, (_, k) => [x + 4 * Math.cos((-k * Math.PI) / 6), y + 4 * Math.sin((-k * Math.PI) / 6)]);
    const holes = [37, 263].flatMap((y) => [60, 92, 124, 156].map((x) => dot(x, y)));
    // ㄷ자의 윗변 300에는 꼭짓점 하나(200)가 곧은 줄 위에 있다: 그 밑의 옆면은 둘이다
    const defs2: Model['defs'] = [{ name: '옆판', kind: 'component', ents: plate([[[0, 0], [720, 0], [720, 300], [0, 300]], ...holes]) }, { name: 'ㄷ자', kind: 'component', ents: plate([[[0, 0], [300, 0], [300, 200], [220, 200], [220, 80], [80, 80], [80, 300], [0, 300], [0, 150]]]) }];
    const { d, r, text } = await write(model([place(EYE, 0), place([-1, 0, 0, 0, 1, 0, 0, 0, 1], 900), { ...place(EYE, 1000), def: 1 }], { defs: defs2 }));
    // 모서리: 옆판은 고리 아홉의 꼭짓점 100개마다 위 · 아래 · 세로로 셋, ㄷ자는 아홉마다 셋
    expect([r.back!.wrong, r.back!.split, d.raw, open(text), d.lines, d.defs]).toEqual([[], 6, 0, [], 300 + 27, 2]);
    // 옆면 100을 뺀 나머지가 위아래 면의 조각이다: 구멍마다 넷을 넘지 않는다
    const most = kidsOf(readXml(text), 'polygons').reduce((m, q) => Math.max(m, q.kids.filter((x) => x.name === 'p').length), 0);
    expect([most > 100 + 2, most <= 100 + 2 * 8 * 4]).toEqual([true, true]);
  });
  it('둥근 데는 이웃한 면과 법선을 함께 쓰고, 부드러운 모서리는 선으로 적지 않는다', async () => {
    const arc = Array.from({ length: 5 }, (_, i): [number, number] => [200 * Math.sin((i * Math.PI) / 8), 200 - 200 * Math.cos((i * Math.PI) / 8)]);
    const pts = [0, 300].flatMap((z) => arc.map(([x, y]): V => [x / 25.4, y / 25.4, z / 25.4]));
    const s = model([place(EYE, 0)], { defs: [{ name: '휜 면', kind: 'component', ents: { pts, faces: [0, 1, 2, 3].map((i) => ({ loops: [[i, i + 1, i + 6, i + 5]] })), edge: (a, b) => (Math.abs(a - b) === 5 && a % 5 && a % 5 < 4 ? { soft: true, smooth: true } : {}) } }] });
    const { d, text } = await write(s);
    const normals = /<float_array id="G1-na" count="(\d+)"/.exec(text)![1];
    // 면 넷. 세로 선 다섯 가운데 속의 셋이 부드럽다: 법선은 세로 선마다 하나라 다섯, 모서리는 위아래 넷씩과 두 끝으로 열이다
    expect([d.polys, normals, d.lines]).toEqual([4, '15', 10]);
  });
  it('마감을 바꾼 가구는 바꾼 재질의 이름과 색으로 담는다', async () => {
    const s = model([place(EYE, 0, { mat: 0 })], { materials: [{ name: '참나무', rgb: [200, 100, 0] }] });
    const scope = scopeOf(s);
    const r = await finishedPlates(s, 'a.skp', { ...scope, plates: { ...scope.plates, back: ASK, finish: { swaps: [{ own: [0], from: '참나무', to: '흰색 무광' }], paints: [['흰색 무광', [1, 1, 1, 1]]] } } } as never);
    expect([...readDae(new TextDecoder().decode(r.data)).paints].map(([name, p]) => [name, p.color])).toEqual([['흰색 무광', [1, 1, 1]]]);
  });
});

// ───────────────────────── 다시 읽어 견주기 ─────────────────────────

describe('635차: 다시 읽어 다르면 내지 않는다', () => {
  let d: Dae;
  let now: Taken;
  beforeAll(async () => { ({ d, now } = await write(read(vffOf({ materials: [{ name: '참나무', rgb: [200, 100, 0] }], defs: [{ name: '상자', kind: 'component', ents: cube() }], root: { insts: [{ kind: 'component', def: 0, m: IN(EYE, [0, 0, 0]), name: '하나', mat: 0 }] } } as Model)))); });
  const HARMS: [string, (s: string) => string, string[]][] = [
    ['그대로', (s) => s, []], ['단위', (s) => s.replace('0.0254', '0.001'), ['unit']], ['위쪽', (s) => s.replace('Z_UP', 'Y_UP'), ['unit']], ['놓인 것의 이름', (s) => s.replace('"하나"', '"둘"'), ['name']], ['꼭짓점 하나', (s) => s.replace(/(-pa" count="24" digits="15">)\S+/, '$10.5'), ['points', 'area', 'volume']],
    ['한 면을 거꾸로 감음', (s) => s.replace(/<p>(\d+ \d+) (\d+ \d+) (\d+ \d+) (\d+ \d+)<\/p>/, '<p>$4 $3 $2 $1</p>'), ['volume']], ['구멍을 적는 꼴로 바꿈', (s) => s.replace(/<p>([^<]*)<\/p>/, '<ph><p>$1</p></ph>'), ['area', 'volume']], ['한 점을 두 번 지남', (s) => s.replace(/<p>(\d+ \d+) (\d+ \d+) (\d+ \d+)/, '<p>$1 $2 $3 $2 $3'), ['area']], ['면 하나가 없음', (s) => s.replace(/<p>[^<]*<\/p>/, ''), ['area', 'volume']], ['재질의 색', (s) => s.replace(/<color>0\.78/, '<color>0.18'), ['paint']], ['짝이 맞지 않는 글', (s) => s.replace('</mesh>', ''), ['tree']],
  ];
  it('단위 · 위쪽 · 이름 · 점 · 감는 방향 · 빠진 면 · 재질의 색 · 짝이 맞지 않는 글 · 구멍을 적는 꼴을 저마다 잡는다', () => {
    expect(HARMS.map(([name, harm]) => [name, proveDae({ ...d, text: harm(d.text) }, now).map((w) => w.why)])).toEqual(HARMS.map(([name, , why]) => [name, why]));
  });
});

it('635차: 담지 못하는 것을 센다 — 무늬 · 뒷면의 재질 · 태그 · 장면 · 글 · 속성 · 숨긴 것 · 잠금', async () => {
  const back = cube();
  for (const f of back.faces!) Object.assign(f, { mat: 0, back: 1 });
  const s = read(vffOf({
    materials: [{ name: '나무결', rgb: [200, 100, 0], texture: { file: 'g.png', width: 20, height: 10, avg: [200, 100, 0] } }, { name: '흰색', rgb: [255, 255, 255] }], layers: [{ name: 'Layer0' }, { name: '문' }],
    defs: [{ name: '상자', kind: 'component', ents: back }, { name: '민 상자', kind: 'component', ents: cube() }],
    root: { insts: [{ kind: 'component', def: 0, m: IN(EYE, [0, 0, 0]), layer: 1, attrs: [['dynamic_attributes', [['lenx', '100']]]] }, { kind: 'component', def: 1, m: IN(EYE, [300, 0, 0]), hidden: true }, { kind: 'component', def: 1, m: IN(EYE, [600, 0, 0]), locked: true, attrs: [['공장', [['번호', 'A1']]]] }], texts: [{ text: '메모', at: [0, 0, 0], leader: [1, 1, 1], type: 1 }] },
  } as Model));
  const { lost, wrong } = (await write(s)).r.back!;
  expect([wrong, { ...lost, tags: lost.tags.join() }]).toEqual([[], { textures: 1, back: 6, tags: '1,1', scenes: 0, notes: 1, guides: 0, sections: 0, dynamic: 1, attrs: 1, hidden: 6, pictures: 0, locked: 1, boards: 0, wires: 0, loose: false }]);
});

describe('638차: 무늬 그림까지 담는다', () => {
  // 100 × 60 × 30인 판 셋에 한 장이 254 × 127인 무늬. 둘째는 첫째를 옮긴 것이고, 셋째는 무늬를 반 장 민 다른 정의다
  const PIC = pngRgb(8, 8, (x, y) => [32 * x, 32 * y, 90]);
  const grained = (): Ents => { const e = cube(); for (const f of e.faces!) f.mat = 0; return e; };
  const model = (): Scene => { const bytes = vffOf({ materials: [{ name: '오크 <결>', rgb: [180, 140, 90], texture: { file: 'oak.png', width: 10, height: 5, avg: [180, 140, 90], image: PIC } }], defs: [{ name: '판', kind: 'component', ents: grained() }], root: { insts: [0, 200].map((x) => ({ kind: 'component', def: 0, m: IN(EYE, [x, 0, 0]) })) } } as Model); return skpToScene(bytes, { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true, placements: true, textures: readSkpImages(bytes).materials }); };
  const unzip = (data: ArrayBuffer): Map<string, Uint8Array> => { const b = new Uint8Array(data); return new Map(readZipDirectory(b)!.map((e) => [e.name, readZipItem(b, e)] as const)); };
  it('.dae와 그림을 압축 파일 하나로 내고, 꼭짓점마다 그림의 왼쪽 아래에서 잰 좌표를 적는다', async () => {
    const scene = model();
    const { r } = await write(scene, { zip: '판.dae' });
    const files = unzip(r.data);
    expect([r.back!.wrong, r.back!.images, r.back!.lost.textures, [...files.keys()], [...files.get('textures/1.png')!].join() === [...PIC].join()]).toEqual([[], 1, 0, ['판.dae', 'textures/1.png'], true]);
    const text = new TextDecoder().decode(files.get('판.dae'));
    const got = readDae(text);
    // 윗면(z = 30)의 네 귀: 오른쪽으로 100 / 254, 뒤로 60 / 127
    const top = (k: number): string[] => [...new Set(got.roots[k]!.prints.filter((q) => MM(q.p[2]) === 30 && Math.abs(q.u - (MM(q.p[0]) - 200 * k) / 254) < 1e-4 && Math.abs(q.v - MM(q.p[1]) / 127) < 1e-4).map((q) => `${MM(q.p[0])} ${MM(q.p[1])}`))].sort();
    expect([top(0), top(1), text.match(/<init_from>textures\/1\.png<\/init_from>/g)!.length, text.match(/<geometry /g)!.length]).toEqual([['0 0', '0 60', '100 0', '100 60'], ['200 0', '200 60', '300 0', '300 60'], 1, 1]);
    // 고르지 않으면 전처럼 평균 색만이다
    const plain = await write(scene);
    expect([plain.r.back!.images, plain.r.back!.lost.textures, plain.text.includes('<texture'), readDae(plain.text).roots[0]!.prints.length]).toEqual([0, 1, false, 0]);
  });
  it('모양이 같아도 무늬의 자리가 다르면 컴포넌트를 나누고, 한 장만큼 통째로 밀린 것은 함께 쓴다. 좌표가 틀린 파일은 잡는다', () => {
    const scene = model();
    const scope = scopeOf(scene);
    const pics = new Map([[scene.textures![0]!.id, { path: 'textures/1.png', alpha: false }]]);
    const shifted = (by: number): Dae => {
      const now = takeScene(scene, scope.parts, pics);
      const [, second] = [...now.lumps.values()];
      for (const t of second!.uv!.values()) for (const k of [0, 2, 4]) t[k]! += by;
      const d = sceneToDae(now, null, { ...ASK, only: undefined, title: 'a', pics });
      expect(proveDae(d, now, undefined, pics)).toEqual([]);
      return d;
    };
    expect([shifted(0), shifted(3), shifted(0.5)].map((d) => [d.defs, d.forked])).toEqual([[1, 0], [1, 0], [2, 1]]);
    const now = takeScene(scene, scope.parts, pics);
    const d = sceneToDae(now, null, { ...ASK, only: undefined, title: 'a', pics });
    const bad = (from: string | RegExp, to: string): string[] => [...new Set(proveDae({ ...d, text: d.text.replace(from, to) }, now, undefined, pics).map((w) => w.why))];
    // 위아래를 뒤집은 것, 가로를 반으로 줄인 것, 다른 그림
    const flipped = d.text.replace(/(<float_array id="G1-ta"[^>]*>)([^<]*)/, (_, a: string, b: string) => a + b.split(' ').map((v, k) => (k % 2 ? String(1 - Number(v)) : v)).join(' '));
    const half = d.text.replace(/(<float_array id="G1-ta"[^>]*>)([^<]*)/, (_, a: string, b: string) => a + b.split(' ').map((v, k) => (k % 2 ? v : String(Number(v) / 2))).join(' '));
    expect([bad('', ''), bad(d.text, flipped), bad(d.text, half), bad('textures/1.png', 'textures/2.png')]).toEqual([[], ['print'], ['print'], ['paint']]);
  });
});
