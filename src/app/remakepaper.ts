/**
 * 621차: 다시 만들 한 장의 작업 종이 — 어디에서 어떻게 켜는지, 재단 크기와 엣지, 가공 도면, 새 이름표(QR까지)를 한 종이에. 셈은 remakejob.ts, 화면은 remakeview.ts다.
 *
 * - 도면은 「가공 도면 인쇄」의 것 그대로이고(drawview.ts), 켤 자리의 그림은 원판 배치의 것 그대로다(nestview.ts). 구멍이 많아 도면의 표가 길면 다음 쪽으로 이어지고, 이어진 쪽에도 번호가 나온다
 * - 이름표에는 「다시 만든 것」이라고 적는다: 찍힌 앞의 판에 붙은 이름표와 번호가 같다
 */
import { h } from './dom';
import { printPages } from './exporter';
import { fileText as F, mix, type Mixed } from './filetext';
import { mixNodes, mixText, uiText } from './i18n';
import { labelNode, type LabelText, shapesNode } from './labelview';
import { MARGIN, PAPERS } from './printscale';
import type { PlateList, PlateLoop } from './protocol';

/** 이름표의 폭과 높이(mm) */
const [LABEL_W, LABEL_H] = [90, 50];
export interface Paper {
  paper: string;
  doc: string;
  day: string;
  title: Mixed;
  /** 까닭과 든 가구, 짝 */
  about: Mixed[];
  /** 켜는 법: 줄마다 */
  cut: Mixed[];
  /** 켤 판의 그림. 배치에서 찾지 못했으면 null */
  pic: string | null;
  edges: Mixed[];
  goods: Mixed[];
  /** 622차: 각재다 */
  bar: boolean;
  warn: string[];
  label: LabelText;
  draw(room: readonly [w: number, h: number]): HTMLElement;
}
export function remakePages(l: readonly Paper[], { list, shapes, bold }: { list: PlateList; shapes: readonly (readonly PlateLoop[])[]; bold(row: number): PlateLoop[] }): HTMLElement {
  const [w, tall] = PAPERS[l[0]!.paper]!;
  const wide = w - 2 * MARGIN;
  const p = (m: Mixed, cls = ''): HTMLElement => h('p', cls ? { class: cls } : {}, ...mixNodes(m));
  const lines = (name: string, l: readonly Mixed[]): HTMLElement[] => (l.length ? [h('h2', {}, uiText(name)), h('ul', {}, ...l.map((m) => h('li', {}, ...mixNodes(m))))] : []);
  return h(
    'div',
    { class: 'print-sheet print-draws print-redo', 'aria-hidden': 'true', 'data-i18n-skip': '', translate: 'no' },
    h('style', {}, `@page{size:${w}mm ${tall}mm;margin:${MARGIN}mm}`),
    shapesNode(shapes, [...new Set(l.map((x) => x.label.row))], list, bold),
    ...l.map((x) => {
      const page = x.draw([wide - 4, 0.32 * tall]);
      const label = labelNode({ ...x.label, unit: [uiText('다시 만든 것'), x.label.unit].filter(Boolean).join(' · ') }, LABEL_W, LABEL_H);
      const pic = h('div', { class: 'redo-pic nest-sheets' });
      if (x.pic) pic.innerHTML = x.pic;
      const head = h('div', { class: 'redo-top' },
        h('p', { class: 'draw-doc' }, ...mixNodes([F(x.doc)]), ` · ${x.day}`),
        h('h1', {}, ...mixNodes(mix`다시 만들기: ${F(mixText(x.title))}`)),
        ...x.about.map((m) => p(m)),
        ...x.warn.map((s) => p([s], 'redo-warn')),
        h('div', { class: 'redo-two' },
          h('div', {}, ...lines(x.bar ? '자르는 법' : '켜는 법', x.cut), ...lines('엣지', x.edges), ...lines('다시 산 철물', x.goods)),
          h('div', {}, ...(x.pic ? [pic, p([x.bar ? '빗금 친 데는 쓰지 못하는 자리입니다. 그림의 높이는 실제보다 크게 그렸습니다.' : '빗금 친 데는 쓰지 못하는 자리이고, 점선은 톱으로 켜는 줄입니다. 결은 배치도의 가로 방향입니다.'], 'draw-how')] : [p(['켤 자리가 지금 배치에 없습니다. 작업장에서 이 한 장을 다시 고르세요.'], 'redo-warn')]))),
        h('div', { class: 'redo-label', style: `width:${LABEL_W}mm;height:${LABEL_H}mm` }, label),
      );
      return h('div', { class: 'redo-page' }, head, page);
    }),
  );
}
export const printRemake = (...o: Parameters<typeof remakePages>): void => printPages(remakePages(...o));
