// @vitest-environment jsdom
/**
 * 584차: 크기가 바뀐 부품의 엣지가 어느 변에서 어느 변으로 갔는지(src/app/platetext.ts facings · convert/ends.ts의 ways)와, 주먹장 혀의 줄(src/app/joinview.ts).
 * 전에는 칠한 쪽만 보고 앞 판을 뒤집어 놓아, 엣지를 맞은편 변으로 옮긴 것이 뒤집힌 판으로 읽혀 아무 말이 없었다. 꼴과 자세를 넓힌 견줌은 따로 한 번 했다(README)
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetEdges, saveEdge, saveWhole } from '../../src/app/edgestore';
import { EdgeView } from '../../src/app/edgeview';
import { someEdges } from '../../src/app/edgewhole';
import { installLocalization, mixText } from '../../src/app/i18n';
import { joinDetails, joinRows, joinsCsv } from '../../src/app/joinview';
import type { PlateDove, PlateList } from '../../src/app/protocol';
import { DEFAULT_UNITS } from '../../src/app/units';
import { versusCsv, versusSay } from '../../src/app/versusview';
import { type Bite, MIRROR, spin, T } from '../plateents';
import { carvedPanel } from '../riments';
import type { Model, V } from '../twowriters';
import { compared, type Pair, scene } from '../versusents';
import { wholeEnts } from '../wholeents';

const MATS = { materials: ['Oak', 'White', 'Black'].map((name) => ({ name, rgb: [180, 150, 100] as V })) };
const W = 1, B = 2, none = undefined;
type Mat = number | undefined;
/** 변마다의 재질: 왼쪽 · 오른쪽 · 위 · 아래 */
type Edges = [Mat, Mat, Mat, Mat];
/** 네모난 판에서 네모를 파낸 것 */
const panel = (S: V, bites: Bite[], e: Edges) => carvedPanel(S, bites, (axis, at, up) => (axis === 2 ? { out: 0 } : up ? (Math.abs(at - S[axis]!) < 0.01 ? { out: e[axis ? 2 : 1] } : {}) : at === 0 ? { out: e[axis ? 3 : 0] } : {})).ents;
/** 두 판을 저마다 다른 자세로 */
const [HERE, THERE] = [T(spin(12.7), 0, 0), T([1, 0, 0, 0, -1, 0, 0, 0, -1], 40, 30, 200)];
const model = (S: V, bites: Bite[], e: Edges, at: number[]): Model => scene([['P', panel(S, bites, e), at]], MATS);
const say = (v: Pair): string => versusSay(v, { rows: v.now }, v.items[0]!, DEFAULT_UNITS, { edging: new Set(['White']) }).diffs.map(mixText).join(' · ');
/** 왼쪽 아래를 30 × 40 따낸 자리 */
const NOTCH: Bite = [-1, -1, -1, 30, 40, 19];
const [OLD, NEW]: [V, V] = [[600, 300, 18], [650, 300, 18]];
/** 목록은 판을 어느 쪽으로 놓고 적을지 스스로 고른다: 위아래나 왼오른을 통째로 바꿔 읽어 같으면 같은 말이다(따낸 데가 있는 변의 길이가 달라 쪽은 하나뿐이다). 변의 차례는 보지 않는다 */
const like = (got: string, want: string): string => {
  const sorted = (t: string): string => t.replace(/(엣지 \w+: )(.*?) mm → (.*?) mm/g, (_, w, p, q) => `${w}${[p, q].map((l: string) => l.split(', ').sort().join(', ')).join(' mm → ')} mm`);
  const swap = (t: string, a: string, b: string): string => t.replace(new RegExp(`${a}|${b}`, 'g'), (x) => (x === a ? b : a));
  const all = [got, swap(got, '위쪽', '아래쪽')].flatMap((t) => [t, swap(t, '왼쪽', '오른쪽')]);
  return all.find((t) => sorted(t) === sorted(want)) === undefined ? got : want;
};
/** 두 판의 짝. bites: 크기에 따라 파낸 것 */
const pair = async (bites: (S: V) => Bite[], was: Edges, now: Edges, to: V = NEW): Promise<Pair> => compared(model(OLD, bites(OLD), was, THERE), model(to, bites(to), now, HERE));
beforeEach(() => resetEdges());
afterEach(() => { resetEdges(); document.body.replaceChildren(); });

describe('584차: 크기가 바뀐 부품에서 옮겨 간 엣지', () => {
  it('따낸 데가 있는 판: 맞은편 변으로 옮긴 엣지를 말하고, 그대로면 말하지 않는다', async () => {
    const at = (): Bite[] => [NOTCH];
    expect(say(await pair(at, [none, none, W, none], [none, none, W, none]))).toBe('');
    // 위의 것이 아래로. 두 판을 놓은 쪽이 달라도 지금 판에서 본 쪽으로 적는다(따낸 데가 있는 변은 620이다)
    const v = await pair(at, [none, none, W, none], [none, none, none, W]);
    expect(like(say(v), '엣지 White: 위쪽 변 600 mm → 아래쪽 변 620 mm')).toBe('엣지 White: 위쪽 변 600 mm → 아래쪽 변 620 mm');
    // 왼쪽과 오른쪽을 바꾼 것
    expect(like(say(await pair(at, [W, none, W, none], [none, W, W, none])), '엣지 White: 위쪽 변 600, 왼쪽 변 260 mm → 위쪽 변 650, 오른쪽 변 300 mm')).toBe('엣지 White: 위쪽 변 600, 왼쪽 변 260 mm → 위쪽 변 650, 오른쪽 변 300 mm');
    // 하나 더 붙인 것은 하나만 더한 것이다(전에는 위의 것이 아래로 갔다고도 했다)
    expect(like(say(await pair(at, [none, none, W, none], [W, none, none, W])), '엣지 White: 위쪽 변 600 mm → 아래쪽 변 620, 왼쪽 변 260 mm')).toBe('엣지 White: 위쪽 변 600 mm → 아래쪽 변 620, 왼쪽 변 260 mm');
  });
  it('구멍과 막힌 자리로도 쪽을 정한다. 뒤집어도 꼴이 같은 판은 전처럼 같은 것으로 본다', async () => {
    const hole = (): Bite[] => [[50, 35, -1, 90, 75, 19]], pocket = (): Bite[] => [[50, 35, 11, 90, 75, 19]];
    for (const at of [hole, pocket]) {
      const v = await pair(at, [none, none, W, none], [none, none, none, W]);
      expect(say(v)).toMatch(/^엣지 White: (위쪽 변 600 mm → 아래쪽|아래쪽 변 600 mm → 위쪽) 변 650 mm$/);
      expect(say(await pair(at, [W, none, W, none], [W, none, W, none]))).toBe('');
    }
    // 아무것도 파지 않은 판과, 구멍이 정가운데에 있는 판은 돌려 놓으면 같다
    expect(say(await pair(() => [], [none, none, W, none], [none, none, none, W]))).toBe('');
    expect(say(await pair(([L, D]) => [[L / 2 - 20, D / 2 - 15, -1, L / 2 + 20, D / 2 + 15, 19]], [none, none, W, none], [none, none, none, W]))).toBe('');
  });
  it('윤곽이 달라진 판과, 변의 일부만 칠한 것이 된 판도 말한다', async () => {
    // 지금 판에만 다른 데를 하나 더 따냈다
    const more: Bite = [300, -1, -1, 360, 25, 19];
    const cut = await compared(model(OLD, [NOTCH], [none, none, W, none], THERE), model(NEW, [NOTCH, more], [none, W, W, none], HERE));
    expect(like(say(cut), '윤곽이 다름 · 엣지 White: 위쪽 변 600 mm → 위쪽 변 650, 오른쪽 변 300 mm')).toBe('윤곽이 다름 · 엣지 White: 위쪽 변 600 mm → 위쪽 변 650, 오른쪽 변 300 mm');
    const long = (L: number, to: number) => wholeEnts({ corners: [[0, 0], [L, 0], [L, 300], [0, 300]], thick: 18, tags: [], sides: [none, none, W, none].map((m) => ({ cuts: [to], mats: [[m, m], [none, none]] as const })) as never }, 0, { hole: [[60, 50], [60, 80], [95, 80], [95, 50]] });
    const some = await compared(scene([['P', long(600, 0.9999999), THERE]], MATS), scene([['P', long(650, 0.5), HERE]], MATS));
    expect(say(some)).toMatch(/^엣지 White: (위쪽|아래쪽) 변 600 mm → \1 변 650 가운데 325 mm$/);
  });
  it('쪽을 정할 수 없으면 그렇다고 적는다', async () => {
    // 둥근 데만 있는 판이 네모난 판이 되었다: 어느 변이 어느 변인지 말할 근거가 없다
    const poly = (n: number, r: number, m: Mat) => wholeEnts({ corners: Array.from({ length: n }, (_, k) => [r * Math.cos((2 * Math.PI * (k + 0.31)) / n), (r - 40) * Math.sin((2 * Math.PI * (k + 0.31)) / n)] as [number, number]), thick: 18, tags: [], sides: Array.from({ length: n }, (_, k) => ({ cuts: [], mats: [[k ? none : m, k ? none : m] as const] })) }, 0);
    const v = await compared(scene([['P', poly(5, 300, W), THERE]], MATS), scene([['P', poly(7, 320, B), HERE]], MATS));
    const { diffs, notes } = versusSay(v, { rows: v.now }, v.items[0]!, DEFAULT_UNITS, { edging: new Set(['White']) });
    expect(v.items[0]!.ways).toBeUndefined();
    expect(diffs.map(mixText).join()).toContain('엣지 White: ');
    expect(notes.map(mixText)).toContain('앞 판을 어느 쪽으로 놓고 볼지 정해지지 않아, 칠한 변이 가장 많이 맞는 쪽으로 놓고 견줌');
  });
  it('「그 변 모두」로 정한 것을 두 판에 입혀도 같은 쪽으로 읽는다', async () => {
    // 위와 왼쪽을 0.6까지만 칠한 판이 길어지고, 위의 것이 아래로 갔다. 정한 왼쪽 변은 앞 판에서도 끝까지로 보고, 정하지 않은 앞 판의 위쪽은 그대로 일부다
    const part = (L: number, on: number[]) => wholeEnts({ corners: [[0, 0], [L, 0], [L, 300], [0, 300]], thick: 18, tags: [], sides: [0, 1, 2, 3].map((k) => ({ cuts: [0.6], mats: [on.includes(k) ? [W, W] : [none, none], [none, none]] as const })) as never }, 0, { hole: [[60, 50], [60, 80], [95, 80], [95, 50]] });
    const v = await compared(scene([['P', part(600, [2, 3]), T(MIRROR, 900)]], MATS), scene([['P', part(650, [0, 3]), HERE]], MATS));
    const names = new Set(['White']);
    saveEdge(null, 'White', true);
    saveWhole(null, v.now.flatMap((r) => someEdges(r.rims, r.size, names).map((x) => x.key)), []);
    const view = new EdgeView({ units: DEFAULT_UNITS } as never);
    const list = { rows: v.now, unit: 'mm' } as unknown as PlateList;
    view.set(list);
    const got = view.compared(v);
    const text = versusSay(got.v, got.list, got.v.items[0]!, DEFAULT_UNITS, { edging: names }).diffs.map(mixText).join();
    expect(text).toMatch(/^엣지 White: (위쪽|아래쪽) 변 600 가운데 360, (왼쪽|오른쪽) 변 300 mm → (위쪽|아래쪽) 변 650, \2 변 300 mm$/);
    expect(text.match(/(위쪽|아래쪽)/g)!.length).toBe(2);
    expect(new Set(text.match(/(위쪽|아래쪽)/g)).size).toBe(2);
    expect(versusCsv(got.v, got.list, DEFAULT_UNITS, 'ko', names)).toContain('「그 변 모두」로 정한 엣지를 두 판에 넣고 견줌');
  });
});

describe('584차: 주먹장 혀의 줄', () => {
  const n1 = (v: number): string => String(+v.toFixed(1)), n2 = (v: number): string => String(+v.toFixed(2));
  const list = (...doves: Partial<PlateDove>[]): PlateList => ({
    rows: ['Tongue', 'Groove'].map((name) => ({ names: [name], count: 1, size: [500, 300, 18], mats: [], edges: [], tags: [], nodes: [0], holes: 0, depths: [] })),
    joins: [{ kind: 'groove', a: [0, 0], b: [1, 0], size: [500, 20], axes: ['X', 'Y'], at: [], pairs: [], doves: doves.map((x) => ({ of: 'a', size: [12, 20, 8], room: [0.4, 0.4, 1], ...x }) as PlateDove) }],
    other: [], rough: 0, guessed: 0, size: [0, 0], unit: 'mm',
  });
  const said = (l: PlateList): string => joinRows(l).map((x) => `${x.look ? '!' : ' '}${joinDetails(l, x, n1, n2, 'mm').slice(2).map(mixText).join(' · ')}`).join('\n');
  const HEAD = '주먹장 혀 1곳(목의 폭 12, 끝의 폭 20, 깊이 8 mm): ';
  it('여유와, 살필 것(들어가지 않음 · 한쪽 벽에 겹침 · 덜 들어감 · 곧게 빠짐)', () => {
    expect(said(list({}))).toBe(` ${HEAD}여유 폭 0.4, 깊이 1 mm`);
    expect(said(list({ room: [0, 2, 0] }))).toBe(` ${HEAD}여유 입구 쪽 폭 0, 바닥 쪽 폭 2, 깊이 0 mm`);
    expect(said(list({ room: [-0.6, 0.2, 0] }))).toBe(`!${HEAD}들어가지 않음, 모자람 폭 쪽 0.6 mm`);
    expect(said(list({ room: [0.4, 0.4, -1] }))).toBe(`!${HEAD}들어가지 않음, 모자람 깊이 쪽 1 mm`);
    expect(said(list({ over: 0.15 }))).toBe(`!${HEAD}한쪽 벽에 0.15 mm 겹침, 여유 폭 0.4, 깊이 1 mm`);
    expect(said(list({ up: 1.5 }))).toBe(`!${HEAD}어깨까지 1.5 mm 남음, 여유 폭 0.4, 깊이 1 mm`);
    expect(said(list({ free: true }))).toBe(`!${HEAD}여유 폭 0.4, 깊이 1 mm · 혀의 끝이 홈의 입구보다 넓지 않아 곧게 빠짐`);
    // 크기와 맞춤이 같은 것은 한 마디로
    expect(said(list({}, {}, { room: [1, 1, 0] }))).toBe(` ${HEAD.replace('1곳', '2곳')}여유 폭 0.4, 깊이 1 mm · ${HEAD}여유 폭 1, 깊이 0 mm`);
    expect(joinsCsv(list({ up: 1.5 }), DEFAULT_UNITS, 'ko')).toContain(`"${HEAD}어깨까지 1.5 mm 남음, 여유 폭 0.4, 깊이 1 mm"`);
  });
  it.each([
    ['en', 'Dovetail tongues: 1 (neck width 12, end width 20, depth 8 mm) – ', 'overlaps one wall by 0.15 mm, clearance: width at mouth 0, width at bottom 2, depth 1 mm', 'pulls straight out'],
    ['de', 'Schwalbenschwanzfedern: 1 (Halsbreite 12, Endbreite 20, Tiefe 8 mm) – ', 'überlappt eine Wand um 0.15 mm, Spiel: Breite am Eingang 0, Breite am Boden 2, Tiefe 1 mm', 'gerade herausziehen'],
    ['ja', 'あり桟 1か所（首の幅 12、先端の幅 20、深さ 8 mm）: ', '片側の壁に 0.15 mm 重なる、すき間 入口側の幅 0、底側の幅 2、深さ 1 mm', 'まっすぐ抜ける'],
    ['zh-CN', '燕尾榫 1 处（颈宽 12，端宽 20，深 8 mm）：', '与一侧槽壁重叠 0.15 mm，间隙 槽口处宽 0，槽底处宽 2，深 1 mm', '可直接拔出'],
  ])('%s: 한국어가 남지 않는다', async (code, head, over, free) => {
    const was = location.pathname + location.search;
    const root = document.body.appendChild(document.createElement('div'));
    let dispose: (() => void) | undefined;
    try {
      history.replaceState(null, '', `/opencad-skp/${code}/`);
      dispose = await installLocalization(root);
      const all = said(list({ over: 0.15, room: [0, 2, 1], free: true }, { up: 1, size: [10, 20, 8] }, { room: [-1, 0, 0], size: [11, 20, 8] }));
      expect(all).toContain(`${head}${over}`);
      expect(all).toContain(free);
      expect(all).not.toMatch(/[가-힣]/);
    } finally {
      dispose?.();
      root.remove();
      history.replaceState(null, '', was);
    }
  });
});
