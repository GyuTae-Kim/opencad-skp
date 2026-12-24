/**
 * 574차: 「판 부품」 탭의 「옆면 재질과 엣지」 — 옆면에 칠한 재질마다 변의 길이를 모두 더해 보이고, 엣지 테이프로 셀 재질을 고르게 한다. platesview.ts가 부품 목록 앞에 그린다.
 *
 * - 파일에는 엣지 테이프라는 표시가 없다. 옆면의 재질이 테이프일 수도, 판을 통째로 칠한 것일 수도, 합판의 단면을 그린 것일 수도 있어 앱이 정하지 않는다. 처음에는 아무것도 고르지 않은 채이고,
 *   고른 것은 이 브라우저에 기억한다(edgestore.ts). 고르지 않아도 넓은 면과 다른 옆면 재질은 어느 변에 얼마나 있는지 보이는 대로 적는다
 * - 고른 재질: 목록·CSV·이름표·두 판 견주기에서 「엣지」로 적고, CSV에 부품마다의 길이와 재질마다의 합, DXF와 배치 DXF에 도면층 EDGE_1·EDGE_2…를 더하고, 이름표 그림의 변을 굵게 한다
 * - 두께를 넣지 않으면 크기와 윤곽은 모형 그대로다. 575차: 고른 재질마다 테이프의 두께를 넣으면 모형의 크기를 「마감 크기」로, 붙인 변에서 두께를 뺀 것을 「재단 크기」로 나란히 적는다(셈은 convert/trims.ts).
 *   재단 크기는 목록·CSV·이름표·재단 배치·DXF가 모두 같은 것을 쓴다(cut). 셈하지 못한 부품은 까닭을 적고, DXF에는 자르는 윤곽(OUTLINE)을 두지 않고 마감 윤곽(FINISH)만 둔다
 * - 두께는 재질의 이름에서 짐작하지 않는다. 칠 때마다 바로 반영하고(다른 묶음만 다시 그린다 — 치던 칸은 그대로), 읽을 수 없는 동안에는 그 재질을 붙인 부품을 셈하지 못한 것으로 적는다
 */
import { type DxfLoop, dxfSteps, type P2, type Seg } from '../convert/dxf';
import { moved } from '../convert/nestdxf';
import { layPlates, plateNames } from '../convert/platelay';
import { type SideCuts, sideCuts } from '../convert/sidecuts';
import { type Spot, trimRow, type TrimWhy, within } from '../convert/trims';
import { safeStorage } from './backdrop';
import { loadEdges, loadThick, saveEdge, saveThick } from './edgestore';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { joinMixed, mix, nameText, type Mixed } from './filetext';
import { fmtCount, fmtNum } from './format';
import { mixNodes, mixText, uiText } from './i18n';
import { nestLength } from './neststore';
import { groupSection, hint } from './panel';
import { num } from './partscsv';
import type { PlateList, PlateLoop, PlateRow } from './protocol';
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
/** 575차: 부품 하나의 재단 크기(길이와 폭, mm)나 셈하지 못한 까닭. 577차 sides: 재단한 판에서의 구멍과 홈(없으면 마감과 같다) */
export type PlateCut = { size: [number, number]; sides?: SideCuts } | { why: string };
/** loops: 마감 윤곽과 같은 자리의 재단 고리(577차: 옆면 구멍·홈의 네모도 재단 윤곽에서 시작한다), at: 재단 윤곽을 두른 네모의 왼쪽 아래, parts: 들인 고리의 토막들 */
type Cut = { said: PlateCut; loops: readonly PlateLoop[]; at: P2; parts: ReadonlyMap<number, readonly (Seg | null)[]> };

export class EdgeView {
  private list: PlateList | null = null;
  private shapes: readonly (readonly PlateLoop[])[] = [];
  private mats: EdgeMat[] = [];
  private readonly unit: 'mm' | 'in';
  /** 엣지로 고른 재질 */
  chosen: ReadonlySet<string> = new Set();
  /** 고른 재질의 테이프 두께(mm). 읽을 수 없는 글이면 NaN */
  private thick = new Map<string, number>();
  /** 친 글 */
  private typed = new Map<string, string>();
  private cuts = new Map<number, Cut>();
  private sized: PlateRow[] | null = null;

  constructor(private readonly d: Pick<SkpDoc, 'units'>) {
    this.unit = ['in', 'ft', 'yd'].includes(plainUnit(d.units).name) ? 'in' : 'mm';
  }

  set(list: PlateList | null, shapes: readonly (readonly PlateLoop[])[] = []): void {
    this.list = list;
    this.shapes = shapes;
    this.mats = list ? edgeMats(list.rows) : [];
    this.chosen = loadEdges(safeStorage(), this.mats.map((x) => x.mat));
    this.typed.clear();
    this.fresh();
  }
  /** 고른 것이나 두께가 바뀌었다 */
  private fresh(): void {
    const had = loadThick(safeStorage(), this.chosen);
    this.thick = new Map([...this.chosen].flatMap((mat): [string, number][] => {
      const v = this.typed.has(mat) ? this.read(this.typed.get(mat)!) : (had.get(mat) ?? 0);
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
    const { cuts: sides, loops: sawn } = sideCuts(r, loops, got, this.list!.unit);
    return { said: { ...(sides.bores || sides.slots || sides.carves ? { sides } : {}), size: [n(r.size[0] - (l - (near(x1, l) - near(x0, 0))) * per), n(r.size[1] - (w - (near(y1, w) - near(y0, 0))) * per)] }, loops: sawn, at: [near(x0, 0), near(y0, 0)], parts: got.parts };
  }
  /** 그 줄의 재단 크기나 까닭. 두께를 넣지 않았으면 null(글이 전과 같다) */
  cut(row: number): PlateCut | null {
    // 579차: 각재에는 테이프를 붙이지 않는다
    return this.cutting && !this.list!.rows[row]!.bar ? this.made(row).said : null;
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

  /** changed: 고른 것이 바뀌었다(다시 그린 뒤 초점을 되돌리는 것까지 부른 쪽이 한다), trimmed(575차): 두께가 바뀌었다(이 묶음은 두고 다른 묶음만 다시 그린다) */
  render(body: HTMLElement, changed: (index: number) => void, trimmed: () => void = () => {}): void {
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
    const rows = this.mats.flatMap(({ mat, count, all, inner, face }, i) => {
      const x = h('input', { type: 'checkbox', 'data-edge': i });
      x.checked = this.chosen.has(mat);
      x.addEventListener('change', () => {
        saveEdge(safeStorage(), mat, x.checked);
        const next = new Set(this.chosen);
        if (x.checked) next.add(mat);
        else next.delete(mat);
        this.chosen = next;
        this.typed.delete(mat);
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
        sum,
        note,
        ...more,
        ...(layers.length ? [h('p', { class: 'hint edge-layers', 'data-i18n-skip': '' }, ...mixNodes(mix`엣지로 고른 변은 DXF와 배치 DXF에 따로 둡니다. 도면층: ${joinMixed(layers.map(([mat, layer]): Mixed => [`${layer} = `, nameText(mat)]), ', ')}`))] : []),
      ),
    );
  }
}
