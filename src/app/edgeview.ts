/**
 * 574차: 「판 부품」 탭의 「옆면 재질과 엣지」 — 옆면에 칠한 재질마다 변의 길이를 모두 더해 보이고, 엣지 테이프로 셀 재질을 고르게 한다. platesview.ts가 부품 목록 앞에 그린다.
 *
 * - 파일에는 엣지 테이프라는 표시가 없다. 옆면의 재질이 테이프일 수도, 판을 통째로 칠한 것일 수도, 합판의 단면을 그린 것일 수도 있어 앱이 정하지 않는다. 처음에는 아무것도 고르지 않은 채이고,
 *   고른 것은 이 브라우저에 기억한다(edgestore.ts). 고르지 않아도 넓은 면과 다른 옆면 재질은 어느 변에 얼마나 있는지 보이는 대로 적는다
 * - 고른 재질: 목록·CSV·이름표·두 판 견주기에서 「엣지」로 적고, CSV에 부품마다의 길이와 재질마다의 합, DXF와 배치 DXF에 도면층 EDGE_1·EDGE_2…를 더하고, 이름표 그림의 변을 굵게 한다
 * - 크기와 윤곽은 모형 그대로다. 테이프의 두께를 빼지 않는다
 */
import { type DxfLoop, dxfSteps, type P2 } from '../convert/dxf';
import { moved } from '../convert/nestdxf';
import { layPlates, plateNames } from '../convert/platelay';
import { safeStorage } from './backdrop';
import { loadEdges, saveEdge } from './edgestore';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { joinMixed, mix, nameText, type Mixed } from './filetext';
import { fmtCount, fmtNum } from './format';
import { mixNodes, mixText, uiText } from './i18n';
import { groupSection, hint } from './panel';
import type { PlateList, PlateLoop, PlateRow } from './protocol';
import { plainUnit } from './units';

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

export class EdgeView {
  private list: PlateList | null = null;
  private mats: EdgeMat[] = [];
  /** 엣지로 고른 재질 */
  chosen: ReadonlySet<string> = new Set();

  constructor(private readonly d: Pick<SkpDoc, 'units'>) {}

  set(list: PlateList | null): void {
    this.list = list;
    this.mats = list ? edgeMats(list.rows) : [];
    this.chosen = loadEdges(safeStorage(), this.mats.map((x) => x.mat));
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
  /** 그 줄의 고른 변(shapes와 같은 자리) */
  loops(row: number): PlateLoop[] {
    const layer = new Map(this.layers());
    return (this.list?.rows[row]?.rims ?? []).flatMap(({ mat, spans }) => (layer.has(mat) ? spans.flatMap(({ segs }) => (segs.length ? [{ layer: layer.get(mat)!, segs }] : [])) : []));
  }
  /** DXF의 맨 위에 적을 줄: 어느 도면층이 어느 재질인지 */
  legend(): string[] {
    return this.layers().map(([mat, layer]) => `${layer} = ${mixText([nameText(mat)])}`);
  }

  /** 부품마다의 DXF에 고른 변을 더한 것(고른 것이 없으면 워커가 만든 파일을 그대로 쓴다) */
  *dxf(shapes: readonly (readonly PlateLoop[])[]): Generator<void, { text: string; size: P2 }> {
    const { rows, unit } = this.list!;
    const [per, fine] = unit === 'in' ? [25.4, 1e5] : [1, 1e4];
    const { spots, texts, size } = layPlates(rows.map((r): P2 => [r.size[0] / per, r.size[1] / per]), plateNames(rows, unit, uiText('{0}개 · 두께 {1}'), uiText('모형에 바로 놓인 형상')), unit, fine, this.legend());
    const loops: DxfLoop[] = [];
    for (const [i, own] of shapes.entries()) {
      const at = spots[i]!.map((v) => Math.round(v * fine) / fine) as P2;
      for (const { layer, segs } of [...own, ...this.loops(i)]) loops.push({ layer, segs: segs.map((s) => moved(s, false, false, [0, 0], at)) });
      if (i % 64 === 63) yield;
    }
    return { text: yield* dxfSteps(loops, size, unit, texts), size };
  }

  /** changed: 고른 것이 바뀌었다(다시 그린 뒤 초점을 되돌리는 것까지 부른 쪽이 한다) */
  render(body: HTMLElement, changed: (index: number) => void): void {
    if (!this.mats.length) return;
    const { per, name: unit } = plainUnit(this.d.units);
    const n = (mm: number): string => fmtNum(mm / per, 1 + Math.ceil(Math.log10(per)));
    const rows = this.mats.map(({ mat, count, all, inner, face }, i) => {
      const x = h('input', { type: 'checkbox', 'data-edge': i });
      x.checked = this.chosen.has(mat);
      x.addEventListener('change', () => {
        saveEdge(safeStorage(), mat, x.checked);
        const next = new Set(this.chosen);
        if (x.checked) next.add(mat);
        else next.delete(mat);
        this.chosen = next;
        changed(i);
      });
      const said: Mixed[] = [[`부품 ${fmtCount(count)}개`], ...(all ? [[`길이의 합 ${n(all)} ${unit}`]] : []), ...(inner ? [[`안쪽 구멍 둘레 ${n(inner)} ${unit}`]] : []), ...(face ? [['넓은 면에도 쓴 재질']] : [])];
      return h('label', { class: 'prow opt edge-row', 'data-i18n-skip': '' }, x, h('span', { class: 'name' }, ...mixNodes([nameText(mat)]), h('small', {}, ...mixNodes(joinMixed(said)))));
    });
    const layers = this.layers();
    body.append(
      groupSection(
        '옆면 재질과 엣지',
        hint('옆면에 칠한 재질과 변의 길이의 합입니다. 엣지 테이프인지는 파일에 없으므로 테이프로 셀 재질을 고르세요. 고른 것은 이 브라우저에 기억합니다.'),
        ...rows,
        hint('위쪽·아래쪽 변이 긴 쪽, 왼쪽·오른쪽 변이 짧은 쪽입니다(앞면이 보이게 놓은 DXF의 모양). 크기와 윤곽은 모형 그대로이고 테이프의 두께를 빼지 않았습니다.'),
        ...(layers.length ? [h('p', { class: 'hint edge-layers', 'data-i18n-skip': '' }, ...mixNodes(mix`엣지로 고른 변은 DXF와 배치 DXF에 따로 둡니다. 도면층: ${joinMixed(layers.map(([mat, layer]): Mixed => [`${layer} = `, nameText(mat)]), ', ')}`))] : []),
      ),
    );
  }
}
