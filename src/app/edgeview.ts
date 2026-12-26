/**
 * 574차: 「판 부품」 탭의 「옆면 재질과 엣지」 — 옆면에 칠한 재질마다 변의 길이를 모두 더해 보이고, 엣지 테이프로 셀 재질을 고르게 한다. platesview.ts가 부품 목록 앞에 그린다.
 *
 * - 파일에는 엣지 테이프라는 표시가 없다. 옆면의 재질이 테이프일 수도, 판을 통째로 칠한 것일 수도, 합판의 단면을 그린 것일 수도 있어 앱이 정하지 않는다. 처음에는 아무것도 고르지 않은 채이고,
 *   고른 것은 이 브라우저에 기억한다(edgestore.ts). 고르지 않아도 넓은 면과 다른 옆면 재질은 어느 변에 얼마나 있는지 보이는 대로 적는다
 * - 고른 재질: 목록·CSV·이름표·두 판 견주기에서 「엣지」로 적고, CSV에 부품마다의 길이와 재질마다의 합, DXF와 배치 DXF에 도면층 EDGE_1·EDGE_2…를 더하고, 이름표 그림의 변을 굵게 한다
 * - 두께를 넣지 않으면 크기와 윤곽은 모형 그대로다. 575차: 고른 재질마다 테이프의 두께를 넣으면 모형의 크기를 「마감 크기」로, 붙인 변에서 두께를 뺀 것을 「재단 크기」로 나란히 적는다(셈은 convert/trims.ts).
 *   재단 크기는 목록·CSV·이름표·재단 배치·DXF가 모두 같은 것을 쓴다(cut). 셈하지 못한 부품은 까닭을 적고, DXF에는 자르는 윤곽(OUTLINE)을 두지 않고 마감 윤곽(FINISH)만 둔다
 * - 583차: 고른 재질이 변의 일부에만 있는 데는 「그 변 모두」로 정할 수 있다(셈과 규칙은 edgewhole.ts). 정한 것을 입힌 목록(seen)을 이 화면과 목록·CSV·이름표·배치·붙는 자리·앞 판과의 견줌이 모두 쓴다. 정한 것이 없으면 받은 목록 그대로다
 * - 두께는 재질의 이름에서 짐작하지 않는다. 칠 때마다 바로 반영하고(다른 묶음만 다시 그린다 — 치던 칸은 그대로), 읽을 수 없는 동안에는 그 재질을 붙인 부품을 셈하지 못한 것으로 적는다
 */
import { type DxfLoop, dxfSteps, type P2, type Seg } from '../convert/dxf';
import { moved } from '../convert/nestdxf';
import { layPlates, plateNames } from '../convert/platelay';
import { sawnMills, type SideCuts, sideCuts } from '../convert/sidecuts';
import { type Spot, trimRow, type TrimWhy, within } from '../convert/trims';
import { safeStorage } from './backdrop';
import { loadEdges, loadThick, loadWhole, saveEdge, saveThick, saveWhole } from './edgestore';
import { type SomeEdge, someEdges, taking, wholeList, wholeVersus } from './edgewhole';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { joinMixed, mix, nameText, type Mixed } from './filetext';
import { fmtCount, fmtNum } from './format';
import { mixNodes, mixText, uiText } from './i18n';
import { moreBtn } from './more';
import { nestLength } from './neststore';
import { groupSection, hint } from './panel';
import { noOf } from './partno';
import { num } from './partscsv';
import { names, put, rimSaid } from './platetext';
import type { PlateList, PlateLoop, PlateMill, PlateRow, PlateVersus } from './protocol';
import { plainUnit, usesDecimalComma } from './units';

/** 옆면 재질 하나: 든 부품의 수(개수를 곱한 것), 길이의 합과 안쪽 구멍 둘레의 합(mm), 넓은 면에도 쓴 재질인가 */
interface EdgeMat {
  mat: string;
  count: number;
  all: number;
  inner: number;
  face: boolean;
}
export function edgeMats(rows: PlateList['rows']): EdgeMat[] {
  const by = new Map<string, EdgeMat>();
  for (const r of rows)
    for (const { mat, all, inner = 0 } of r.rims ?? []) {
      let x = by.get(mat);
      if (!x) by.set(mat, (x = { mat, count: 0, all: 0, inner: 0, face: false }));
      x.count += r.count;
      x.all += all;
      x.inner += inner * r.count;
    }
  for (const r of rows) for (const m of r.mats) if (by.has(m)) by.get(m)!.face = true;
  return [...by.values()].sort((a, b) => b.all - a.all || b.inner - a.inner || (a.mat < b.mat ? -1 : 1));
}

/** 575차: 재단 크기를 셈하지 못한 까닭 */
export const WHYS: Readonly<Record<TrimWhy, string>> = {
  some: '변의 일부에만 엣지가 있음',
  thin: '두께의 일부에만 엣지가 있음',
  slant: '비스듬한 옆면에 엣지가 있음',
  mixed: '엣지를 붙인 변이 낱개마다 다름',
  smooth: '매끄럽게 이어진 변에서 엣지가 끝나거나 두께가 바뀜',
  round: '휜 변의 반지름이 테이프의 두께보다 작음',
  short: '테이프의 두께를 빼면 사라지는 짧은 변이 있음',
  cross: '테이프의 두께를 빼면 서로 닿는 좁은 데가 있음',
  text: '테이프의 두께를 읽을 수 없음',
};
/** 575차: 부품 하나의 재단 크기(길이와 폭, mm)나 셈하지 못한 까닭. 577차 sides: 재단한 판에서의 구멍과 홈(없으면 마감과 같다). 586차 mills: 재단한 판에서의 넓은 면의 홈(없으면 마감과 같다) */
export type PlateCut = { size: [number, number]; sides?: SideCuts; mills?: PlateMill[] } | { why: string };
/** loops: 마감 윤곽과 같은 자리의 재단 고리(577차: 옆면 구멍·홈의 네모도 재단 윤곽에서 시작한다), at: 재단 윤곽을 두른 네모의 왼쪽 아래, parts: 들인 고리의 토막들 */
/** 583차: 지문이 같은 변들. rows: 줄마다의 변, rivals: 같은 변에 있는 다른 엣지의 지문 */
interface SomeGroup {
  key: string;
  mat: string;
  rows: Map<number, SomeEdge[]>;
  rivals: Set<string>;
}
/** 일부에만 있는 변을 처음 보이는 수와, 한 줄에 적는 부품의 수 */
const [PARTS, NAMED] = [20, 3];
type Cut = { said: PlateCut; loops: readonly PlateLoop[]; /** 588차: 받은 고리와 같은 차례(없어진 것은 null). 없으면 loops와 같다 */ all?: readonly (PlateLoop | null)[]; at: P2; parts: ReadonlyMap<number, readonly (Seg | null)[]> };

export class EdgeView {
  /** 받은 목록과, 「그 변 모두」로 정한 것을 입힌 것(정한 것이 없으면 같은 것) */
  private raw: PlateList | null = null;
  private list: PlateList | null = null;
  private shapes: readonly (readonly PlateLoop[])[] = [];
  /** 받은 목록의 옆면 재질들(차례와 도면층의 번호는 입혀도 그대로다) */
  private mats: EdgeMat[] = [];
  private on: (key: string) => boolean = () => false;
  private somes: SomeGroup[] = [];
  private somesShown = PARTS;
  private versus: { of: PlateVersus; got: ReturnType<EdgeView['laid']> } | null = null;
  private readonly unit: 'mm' | 'in';
  /** 엣지로 고른 재질 */
  chosen: ReadonlySet<string> = new Set();
  /** 고른 재질의 테이프 두께(mm). 읽을 수 없는 글이면 NaN */
  private thick = new Map<string, number>();
  /** 친 글 */
  private typed = new Map<string, string>();
  private cuts = new Map<number, Cut>();
  private sized: PlateRow[] | null = null;

  /** lend(615차): 이 목록에서만 엣지로 볼 재질과 테이프의 두께(mm): 마감을 바꾼 목록에서 엣지의 재질을 이어받는다. 기억하지 않는다 */
  constructor(private readonly d: Pick<SkpDoc, 'units'>, private readonly lend: ReadonlyMap<string, number> = new Map()) {
    this.unit = ['in', 'ft', 'yd'].includes(plainUnit(d.units).name) ? 'in' : 'mm';
  }

  set(list: PlateList | null, shapes: readonly (readonly PlateLoop[])[] = []): void {
    this.raw = list;
    this.shapes = shapes;
    this.mats = list ? edgeMats(list.rows) : [];
    const names = this.mats.map((x) => x.mat);
    this.chosen = new Set([...loadEdges(safeStorage(), names), ...names.filter((x) => this.lend.has(x))]);
    this.on = loadWhole(safeStorage());
    this.somesShown = PARTS;
    this.typed.clear();
    this.dress();
    this.fresh();
  }
  /** 583차: 고른 재질이나 「그 변 모두」가 바뀌었다: 목록에 다시 입힌다 */
  private dress(): void {
    const { raw, chosen, on } = this;
    this.versus = null;
    this.somes = [];
    this.list = raw && chosen.size ? wholeList(raw, this.shapes, chosen, on) : raw;
    if (!raw || !chosen.size) return;
    const by = new Map<string, SomeGroup>();
    raw.rows.forEach((r, row) => {
      if (r.bar) return;
      const some = someEdges(r.rims, r.size, chosen);
      for (const x of some) {
        let g = by.get(x.key);
        if (!g) by.set(x.key, (g = { key: x.key, mat: x.mat, rows: new Map(), rivals: new Set() }));
        g.rows.set(row, [...(g.rows.get(row) ?? []), x]);
        for (const y of some) if (y.seg === x.seg && y.key !== x.key) g.rivals.add(y.key);
      }
    });
    const nth = new Map(this.mats.map((x, i) => [x.mat, i]));
    this.somes = [...by.values()].sort((a, b) => nth.get(a.mat)! - nth.get(b.mat)!);
  }
  /** 「그 변 모두」로 정한 것을 입힌 목록(다른 목록을 물으면 그대로) */
  seen(list: PlateList): PlateList {
    return list === this.raw ? this.list! : list;
  }
  /** 앉힌 줄들(개수나 크기가 다를 수 있다)에 입힌다 */
  worn(rows: PlateRow[]): PlateRow[] {
    const { raw, list } = this;
    return raw === list ? rows : rows.map((r, i) => (list!.rows[i] === raw!.rows[i] ? r : { ...r, rims: list!.rows[i]!.rims! }));
  }
  private laid(v: PlateVersus): ReturnType<typeof wholeVersus> & { list: PlateList } {
    return { ...wholeVersus(v, this.raw!.rows, this.list!.rows, this.edging(v.rows), this.on), list: this.list! };
  }
  /** 앞 판과 견준 것에 입힌다. 고른 것이 그대로면 같은 것을 돌려준다 */
  compared(v: PlateVersus): ReturnType<EdgeView['laid']> {
    if (this.versus?.of !== v) this.versus = { of: v, got: this.laid(v) };
    return this.versus.got;
  }
  /** 고른 것이나 두께가 바뀌었다 */
  private fresh(): void {
    const had = loadThick(safeStorage(), this.chosen);
    this.thick = new Map([...this.chosen].flatMap((mat): [string, number][] => {
      const v = this.typed.has(mat) ? this.read(this.typed.get(mat)!) : (had.get(mat) ?? this.lend.get(mat) ?? 0);
      return v === 0 ? [] : [[mat, v]];
    }));
    this.cuts.clear();
    this.sized = null;
  }
  /** 친 글 → mm. 빈 글은 0, 읽을 수 없으면 NaN */
  private read(s: string): number {
    return s.trim() ? (nestLength('kerf', s, this.unit, usesDecimalComma(document.documentElement.lang)) ?? NaN) : 0;
  }

  /** 575차: 재단 크기를 따로 적는가(고른 재질에 두께를 넣었다) */
  get cutting(): boolean {
    return this.thick.size > 0;
  }
  private made(row: number): Cut {
    let x = this.cuts.get(row);
    if (!x) this.cuts.set(row, (x = this.trim(row)));
    return x;
  }
  private trim(row: number): Cut {
    const r = this.list!.rows[row]!;
    const loops = this.shapes[row] ?? [];
    const [per, fine] = this.list!.unit === 'in' ? [25.4, 1e5] : [1, 1e4];
    const whole: Cut = { said: { size: [r.size[0], r.size[1]] }, loops, at: [0, 0], parts: new Map() };
    const got = trimRow(r.rims, loops, new Map([...this.thick].map(([mat, mm]) => [mat, mm / per])), fine);
    if (!got) return whole;
    if (typeof got === 'string') {
      const holes = new Set((r.rims ?? []).flatMap((x) => (this.thick.has(x.mat) ? (x.holes ?? []).map((s) => s.loop) : [])));
      return { ...whole, said: { why: WHYS[got] }, loops: loops.map((l, i) => (l.layer === 'OUTLINE' || (l.layer === 'HOLES' && holes.has(i)) ? { ...l, layer: 'FINISH' } : l)) };
    }
    const [x0, y0, x1, y1] = got.box;
    // 줄지 않은 쪽은 마감 크기와 꼭 같게: 두른 네모가 줄거나 늘어난 만큼만 뺀다
    const n = (v: number): number => Number(v.toFixed(3));
    const [l, w] = [r.size[0] / per, r.size[1] / per];
    const near = (v: number, to: number): number => (Math.abs(v - to) < 3 / fine ? to : v);
    const { cuts: sides, loops: sawn, all } = sideCuts(r, loops, got, this.list!.unit);
    const mills = r.mills && sawnMills(r.mills, loops, got.loops, this.list!.unit);
    return { said: { ...(mills ? { mills } : {}), ...(sides.bores || sides.slots || sides.carves ? { sides } : {}), size: [n(r.size[0] - (l - (near(x1, l) - near(x0, 0))) * per), n(r.size[1] - (w - (near(y1, w) - near(y0, 0))) * per)] }, loops: sawn, all, at: [near(x0, 0), near(y0, 0)], parts: got.parts };
  }
  /** 그 줄의 재단 크기나 까닭. 두께를 넣지 않았으면 null(글이 전과 같다) */
  cut(row: number): PlateCut | null {
    // 579차: 각재에는 테이프를 붙이지 않는다
    return this.cutting && !this.list!.rows[row]!.bar ? this.made(row).said : null;
  }
  /** 586차: 그 줄의 윤곽과 구멍의 고리들(두께를 넣었으면 재단한 자리, 셈하지 못했으면 마감 자리). 차례는 받은 고리와 같다(끝의 옆면 홈만 빠질 수 있다) */
  cutLoops(row: number): readonly PlateLoop[] {
    return this.cutting ? this.made(row).loops : (this.shapes[row] ?? []);
  }
  /** 고른 재질의 테이프 두께(mm). 넣지 않았거나 읽을 수 없으면 0 */
  tape(mat: string): number {
    return this.thick.get(mat) || 0;
  }
  /** 원판에 앉힐 줄들: 재단 크기로. 셈하지 못한 부품은 마감 크기 그대로 */
  rows(rows: PlateRow[]): PlateRow[] {
    if (!this.cutting) return rows;
    return (this.sized ??= rows.map((r, i) => {
      const { said } = this.made(i);
      return 'why' in said ? r : { ...r, size: [...said.size, r.size[2]] };
    }));
  }
  /** 재단 윤곽을 두른 네모의 왼쪽 아래를 0, 0으로 */
  private put(row: number, l: PlateLoop[]): PlateLoop[] {
    const [x, y] = this.cutting ? this.made(row).at : [0, 0];
    return x || y ? l.map((v) => ({ ...v, segs: v.segs.map((s) => moved(s, false, false, [0, 0], [-x, -y])) })) : l;
  }
  /** 588차: 가공 도면이 쓸 고리(받은 고리와 같은 차례, 재단한 판에 없는 것은 null)와 고른 변. sawn: 재단한 판의 것(왼쪽 아래가 0, 0) */
  drawing(row: number, sawn: boolean): { loops: readonly (PlateLoop | null)[]; edges: PlateLoop[]; /** 재단한 판의 왼쪽 아래(마감 윤곽에서, 파일 단위) */ from: P2 } {
    if (!sawn || !this.cutting) return { loops: this.shapes[row] ?? [], edges: this.loops(row), from: [0, 0] };
    const { all, loops, at } = this.made(row);
    return { from: at, loops: (all ?? loops).map((l) => l && this.put(row, [l])[0]!), edges: this.bold(row) };
  }
  /** 원판에 앉힐 고리들과 고른 변 */
  pieces(): PlateLoop[][] {
    return this.shapes.map((own, i) => this.put(i, [...(this.cutting ? this.made(i).loops : own), ...this.taped(i)]));
  }
  /** 원판에 앉힌 부품의 고른 변(배치도의 굵은 선) */
  bold(row: number): PlateLoop[] {
    return this.list ? this.put(row, this.taped(row)) : [];
  }

  /** 다른 목록(앞 판)의 재질까지 */
  edging(rows: readonly PlateRow[]): ReadonlySet<string> {
    const mine = new Set(this.mats.map((x) => x.mat));
    const more = new Set(rows.flatMap((r) => (r.rims ?? []).flatMap(({ mat }) => (mine.has(mat) ? [] : [mat]))));
    return new Set([...this.chosen, ...loadEdges(safeStorage(), more)]);
  }
  /** 고른 재질과 그 도면층(목록의 차례로 번호를 매긴다) */
  layers(): [mat: string, layer: string][] {
    return this.mats.filter((x) => this.chosen.has(x.mat)).map((x, i) => [x.mat, `EDGE_${i + 1}`]);
  }
  /** 그 줄의 고른 변(shapes와 같은 자리 — 마감 윤곽 위). 575차: 둥글지 않은 관통 구멍의 둘레도. at: 재단 윤곽 위로 옮길 때 */
  loops(row: number, at?: (s: Spot, seg: Seg) => Seg | null): PlateLoop[] {
    const layer = new Map(this.layers());
    return (this.list?.rows[row]?.rims ?? []).flatMap(({ mat, spans, holes = [] }) =>
      !layer.has(mat) ? [] : [...spans, ...holes].flatMap((s: Spot) => {
        const segs = at ? s.segs.flatMap((x) => at(s, x) ?? []) : s.segs;
        return segs.length ? [{ layer: layer.get(mat)!, segs }] : [];
      }),
    );
  }
  /** 575차: 테이프를 붙일 자리(재단 윤곽 위). 두께를 넣지 않았으면 마감 윤곽 그대로 */
  private taped(row: number): PlateLoop[] {
    if (!this.cutting) return this.loops(row);
    const { parts } = this.made(row);
    const outline = this.shapes[row]!.findIndex((l) => l.layer === 'OUTLINE');
    return this.loops(row, ({ loop = outline, on }, seg) => {
      const ring = parts.get(loop);
      if (!ring) return seg;
      const [k, from, to] = on!;
      const now = ring[k] ?? null;
      return now && (to - from > 1 - 1e-6 ? now : within(seg, now));
    });
  }
  /** DXF의 맨 위에 적을 줄: 어느 도면층이 어느 재질인지(575차: 테이프의 두께도). finish: 마감 윤곽의 도면층도 */
  legend(finish = false): string[] {
    const mm = (v: number): string => `${num(v / (this.list!.unit === 'in' ? 25.4 : 1), this.list!.unit === 'in' ? 4 : 2, false)} ${this.list!.unit}`;
    return [...this.layers().map(([mat, layer]) => `${layer} = ${mixText([nameText(mat)])}${this.thick.get(mat) ? ` · ${mm(this.thick.get(mat)!)}` : ''}`), ...(finish ? [`FINISH = ${uiText('마감 윤곽(자르는 선이 아님)')}`] : [])];
  }
  /** 575차: 마감 윤곽만 둔 부품이 있나 */
  get lost(): boolean {
    return this.cutting && this.list!.rows.some((_, i) => 'why' in this.made(i).said);
  }

  /** 부품마다의 DXF에 고른 변을 더한 것(고른 것이 없으면 워커가 만든 파일을 그대로 쓴다). 575차: 두께를 넣었으면 자르는 윤곽은 재단 윤곽이고, 마감 윤곽은 FINISH 도면층에 겹쳐 둔다 */
  *dxf(shapes: readonly (readonly PlateLoop[])[]): Generator<void, { text: string; size: P2 }> {
    const { rows, unit } = this.list!;
    const [per, fine] = unit === 'in' ? [25.4, 1e5] : [1, 1e4];
    const names = plateNames(rows, unit, uiText('{0}개 · 두께 {1}'), uiText('모형에 바로 놓인 형상'), uiText('{0}개 · 단면 {1}'));
    const area = (s: readonly number[]): string => `${s.slice(0, 2).map((v) => num(v / per, unit === 'in' ? 4 : 2, false)).join(' × ')} ${unit}`;
    const { cutting } = this;
    if (cutting)
      for (const [i, r] of rows.entries()) {
        if (r.bar) continue;
        const { said } = this.made(i);
        names[i]!.push(uiText('why' in said ? '재단 크기를 셈하지 못함' : `재단 ${area(said.size)}`), uiText(`마감 ${area(r.size)}`));
      }
    const { spots, texts, size } = layPlates(rows.map((r): P2 => [r.size[0] / per, r.size[1] / per]), names, unit, fine, this.legend(cutting));
    const loops: DxfLoop[] = [];
    for (const [i, own] of shapes.entries()) {
      const at = spots[i]!.map((v) => Math.round(v * fine) / fine) as P2;
      const { loops: cut, parts } = cutting ? this.made(i) : { loops: own, parts: null };
      const finish = parts ? own.flatMap((l, k): PlateLoop[] => (parts.has(k) ? [{ ...l, layer: 'FINISH' }] : [])) : [];
      for (const { layer, segs } of [...cut, ...finish, ...(cutting ? this.taped(i) : this.loops(i))]) loops.push({ layer, segs: segs.map((s) => moved(s, false, false, [0, 0], at)) });
      if (i % 64 === 63) yield;
    }
    return { text: yield* dxfSteps(loops, size, unit, texts), size };
  }

  /** changed: 고른 것이 바뀌었다(다시 그린 뒤 초점을 되돌리는 것까지 부른 쪽이 한다. 583차 what: 'whole'이면 「그 변 모두」의 몇째 칸, -1은 모두 고르기), trimmed(575차): 두께가 바뀌었다(이 묶음은 두고 다른 묶음만 다시 그린다) */
  render(body: HTMLElement, changed: (index: number, what?: 'whole') => void, trimmed: () => void = () => {}): void {
    if (!this.mats.length) return;
    const { per, name: unit } = plainUnit(this.d.units);
    const comma = usesDecimalComma(document.documentElement.lang);
    const [note, sum] = [hint(''), h('p', { class: 'cmp-status edge-cuts', role: 'status', 'data-i18n-skip': '' })];
    const more = [hint('옆면 구멍과 홈의 자리와 깊이는 마감 크기의 끝에서 잰 것이고, 테이프를 붙일 부품에는 재단한 판의 끝에서 잰 것도 적습니다. 목록에서는 괄호 안에, CSV에서는 다른 칸에 있습니다. DXF의 구멍과 홈은 모두 재단한 판의 자리입니다.'), hint('DXF에서는 재단 윤곽이 도면층 OUTLINE, 마감 윤곽이 도면층 FINISH입니다. 재단 크기를 셈하지 못한 부품은 OUTLINE 없이 FINISH만 둡니다. 원판에는 재단 크기로 앉힙니다.')];
    /** 두께에 따라 바뀌는 글 */
    const say = (): void => {
      const { cutting } = this;
      note.textContent = cutting
        ? '위쪽·아래쪽 변이 긴 쪽, 왼쪽·오른쪽 변이 짧은 쪽입니다(앞면이 보이게 놓은 DXF의 모양). 마감 크기는 모형 그대로이고, 재단 크기는 테이프를 붙인 변에서 그 두께를 뺀 것입니다.'
        : '위쪽·아래쪽 변이 긴 쪽, 왼쪽·오른쪽 변이 짧은 쪽입니다(앞면이 보이게 놓은 DXF의 모양). 크기와 윤곽은 모형 그대로이고 테이프의 두께를 빼지 않았습니다.';
      for (const x of more) x.hidden = !cutting;
      const lost = cutting ? this.list!.rows.reduce((s, _, i) => s + ('why' in this.made(i).said ? 1 : 0), 0) : 0;
      const text = cutting ? joinMixed([[`재단 크기를 셈한 부품 ${fmtCount(this.list!.rows.reduce((s, r) => s + (r.bar ? 0 : 1), 0) - lost)}종`], ...(lost ? [[`셈하지 못한 부품 ${fmtCount(lost)}종`]] : [])]) : [];
      // 같은 글을 다시 넣으면 화면 읽기가 거듭 읽는다
      if (sum.textContent !== mixText(text)) sum.replaceChildren(...mixNodes(text));
      sum.hidden = !cutting;
    };
    const n = (mm: number): string => fmtNum(mm / per, 1 + Math.ceil(Math.log10(per)));
    /** 575차: 고른 재질의 테이프 두께 */
    const thick = (mat: string, i: number): HTMLElement => {
      const input = h('input', { type: 'text', class: 'nest-input', 'data-thick': i, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done' });
      input.value = this.typed.get(mat) ?? num((this.thick.get(mat) ?? 0) / (this.unit === 'in' ? 25.4 : 1), 4, comma);
      const error = h('p', { class: 'nest-error', id: `edge-error-${i}`, role: 'alert', hidden: true }, '0이거나 0보다 큰 길이를 넣으세요.');
      const check = (): void => {
        const bad = Number.isNaN(this.thick.get(mat));
        error.hidden = !bad;
        if (bad) {
          input.setAttribute('aria-invalid', 'true');
          input.setAttribute('aria-describedby', error.id);
        } else ['aria-invalid', 'aria-describedby'].forEach((x) => input.removeAttribute(x));
      };
      input.addEventListener('input', () => {
        const was = this.thick.get(mat) ?? 0;
        this.typed.set(mat, input.value);
        const mm = this.read(input.value);
        if (!Number.isNaN(mm)) saveThick(safeStorage(), mat, mm);
        if (Object.is(mm, was)) return;
        this.fresh();
        check();
        say();
        trimmed();
      });
      check();
      return h('div', { class: 'edge-thick', role: 'group', 'aria-label': mixText([nameText(mat)]), 'data-i18n-keep': 'aria-label' }, h('label', { class: 'nest-field' }, h('span', {}, `테이프 두께(${this.unit})`), input), error);
    };
    const worn = this.list === this.raw ? null : new Map(edgeMats(this.list!.rows).map((x) => [x.mat, x]));
    const rows = this.mats.flatMap((own, i) => {
      const { mat, face } = own;
      // 583차: 다른 엣지를 「그 변 모두」로 정해 가려진 재질은 남는 데가 없을 수 있다
      const { count, all, inner } = worn ? (worn.get(mat) ?? { count: 0, all: 0, inner: 0 }) : own;
      const x = h('input', { type: 'checkbox', 'data-edge': i });
      x.checked = this.chosen.has(mat);
      x.addEventListener('change', () => {
        saveEdge(safeStorage(), mat, x.checked);
        const next = new Set(this.chosen);
        if (x.checked) next.add(mat);
        else next.delete(mat);
        this.chosen = next;
        this.typed.delete(mat);
        this.dress();
        this.fresh();
        changed(i);
      });
      const said: Mixed[] = [[`부품 ${fmtCount(count)}개`], ...(all ? [[`길이의 합 ${n(all)} ${unit}`]] : []), ...(inner ? [[`안쪽 구멍 둘레 ${n(inner)} ${unit}`]] : []), ...(face ? [['넓은 면에도 쓴 재질']] : [])];
      return [h('label', { class: 'prow opt edge-row', 'data-i18n-skip': '' }, x, h('span', { class: 'name' }, ...mixNodes([nameText(mat)]), h('small', {}, ...mixNodes(joinMixed(said))))), ...(x.checked ? [thick(mat, i)] : [])];
    });
    say();
    const layers = this.layers();
    body.append(
      groupSection(
        '옆면 재질과 엣지',
        hint('옆면에 칠한 재질과 변의 길이의 합입니다. 엣지 테이프인지는 파일에 없으므로 테이프로 셀 재질을 고르세요. 고른 것은 이 브라우저에 기억합니다.'),
        ...rows,
        ...(this.chosen.size ? [hint('테이프의 두께를 넣으면 마감 크기와 재단 크기를 나란히 적습니다. 두께도 이 브라우저에 기억합니다.')] : []),
        ...this.wholes(n, unit, changed),
        sum,
        note,
        ...more,
        ...(layers.length ? [h('p', { class: 'hint edge-layers', 'data-i18n-skip': '' }, ...mixNodes(mix`엣지로 고른 변은 DXF와 배치 DXF에 따로 둡니다. 도면층: ${joinMixed(layers.map(([mat, layer]): Mixed => [`${layer} = `, nameText(mat)]), ', ')}`))] : []),
      ),
    );
  }

  /** 583차: 변의 일부에만 있는 엣지를 「그 변 모두」로 정하는 칸들 */
  private wholes(n: (mm: number) => string, unit: string, changed: (index: number, what: 'whole') => void): HTMLElement[] {
    const { somes, raw } = this;
    if (!somes.length) return [];
    // 한 변에 둘을 정해 두었으면 쓰는 것만 켜진 것이다
    const best = (own: (key: string) => boolean): Set<string> => {
      const rows = new Map<number, SomeEdge[]>();
      for (const g of somes) if (own(g.key)) for (const [row, l] of g.rows) rows.set(row, [...(rows.get(row) ?? []), ...l]);
      return new Set([...rows.values()].flatMap((l) => [...taking(l).values()].map((x) => x.key)));
    };
    const [taken, most] = [best(this.on), best(() => true)];
    const keep = (on: readonly string[], off: readonly string[], index: number): void => {
      saveWhole(safeStorage(), on, off);
      this.on = loadWhole(safeStorage());
      this.dress();
      this.fresh();
      changed(index, 'whole');
    };
    const line = (k: number): HTMLElement => {
      const { key, mat, rows, rivals } = somes[k]!;
      const x = h('input', { type: 'checkbox', 'data-whole': k });
      x.checked = taken.has(key);
      x.addEventListener('change', () => (x.checked ? keep([key], [...rivals], k) : keep([], [key], k)));
      const own = [...rows].slice(0, NAMED).map(([row, l]): Mixed => [`${noOf(raw!.rows, row)}. `, put(names(raw!.rows[row]!)), ': ', put(rimSaid({ len: 0, spans: l.map(({ side, edge, len, thin }) => ({ side, edge, len, segs: [], ...(thin ? { thin } : {}) })) }, n)), ` ${unit}`]);
      const parts = joinMixed(own);
      const said: Mixed[] = [[`부품 ${fmtCount([...rows.keys()].reduce((s, row) => s + raw!.rows[row]!.count, 0))}개`], rows.size > NAMED ? mix`${put(parts)} 외 ${fmtCount(rows.size - NAMED)}개` : parts];
      return h('label', { class: 'prow opt edge-row', 'data-i18n-skip': '' }, x, h('span', { class: 'name' }, ...mixNodes(mix`${nameText(mat)}: 그 변 모두`), h('small', {}, ...mixNodes(joinMixed(said)))));
    };
    const el = h('div', { class: 'edge-some', role: 'group', 'aria-label': '변의 일부에만 있는 엣지' }, hint('엣지로 고른 재질이 변의 일부에만 있는 데입니다. 테이프를 그 변 모두에 붙일 것이면 고르세요. 크기와 칠한 자리가 같은 변은 함께 정하고, 이 브라우저에 기억합니다. 3D 보기는 모형 그대로입니다.'), somes.some((g) => g.rivals.size) ? hint('한 변에 엣지가 둘이면 하나만 고를 수 있습니다.') : null);
    const add = (k: number): HTMLElement => {
      const x = line(k);
      el.insertBefore(x, el.querySelector(':scope > .more-btn, :scope > .file-acts'));
      return x.querySelector('input')!;
    };
    const to = Math.min(this.somesShown, somes.length);
    for (let k = 0; k < to; k++) add(k);
    const more = moreBtn(somes.length, to, PARTS, (from, end) => {
      this.somesShown = end;
      const first = add(from);
      for (let k = from + 1; k < end; k++) add(k);
      return first;
    });
    if (more) el.append(more);
    if (somes.length > 1) {
      const full = [...most].every((key) => taken.has(key));
      const b = h('button', { class: 'mini-btn', type: 'button', 'data-whole': -1 }, full ? '모두 끄기' : '모두 고르기');
      b.addEventListener('click', () => {
        const keys = somes.map((g) => g.key);
        if (full) keep([], keys, -1);
        else keep([...most], keys.filter((key) => !most.has(key)), -1);
      });
      el.append(h('div', { class: 'file-acts' }, b));
    }
    return [el];
  }
}
