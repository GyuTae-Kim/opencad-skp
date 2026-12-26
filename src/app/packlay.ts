/**
 * 591차: 작업 묶음(packview.ts)의 쪽 나누기 — 묶음에 넣을 조각 하나를 종이의 높이에 맞춰 여러 쪽으로 가른다. 크기는 부르는 쪽이 붙여 놓은 요소에서 잰다(measure).
 *
 * - 브라우저의 인쇄가 쪽을 나누게 두면 모두 몇 쪽인지, 무엇이 몇 쪽부터인지 인쇄하기 전에 알 수 없다. 쪽 번호를 여백에 넣는 CSS는 브라우저마다 되고 안 되고가 달라 쓰지 않는다
 * - 나눌 수 없는 것(표의 줄, 목록의 줄, 문단, 그림)은 통째로 옮긴다. 한 쪽보다 높은 것만 그 안의 것으로, 글뿐이면 낱말로 더 가른다. 버리거나 줄이는 것은 없다
 * - 표가 다음 쪽으로 넘어가면 머리 줄을 되풀이한다. 제목은 쪽의 끝에 홀로 남기지 않는다
 * - 606차: pack-keep을 붙인 묶음(견적서의 조건)은 한 쪽에 들면 가르지 않는다. 608차: 조립 설명서와 점검의 나란한 두 칸도 그렇다
 * - 592차: 두 단의 표(조립 그림)는 쪽마다 왼쪽 단을 채우고 오른쪽 단으로 이어진다. 마지막 쪽은 두 단의 높이를 맞춘다. 전에는 단마다 저마다 이어져 첫 쪽이 1~16과 49~64, 다음 쪽이 17~45와 65~93이었다
 * - 셈의 양: 조각마다 한 번 재고, 쪽마다 남은 조각을 한 번 훑는다(조각 수 × 쪽 수. 부품 하나의 쪽은 많아야 몇 쪽이고, 긴 표도 한 쪽에 서른 줄 남짓 든다)
 */
import { h } from './dom';
import { MARGIN, PAPERS } from './printscale';

type Rect = Pick<DOMRect, 'top' | 'bottom' | 'width'>;
export type Measure = (el: Element) => Rect;
/** 나눌 수 없는 조각과 놓인 높이. head: 든 표의 머리 줄과 그 높이 */
interface Atom {
  el: Element;
  top: number;
  bottom: number;
  head: number;
}
/** 안의 것으로 가르는 틀 */
const FLOW = /^(DIV|SECTION|TABLE|TBODY|UL|OL)$/;
/** 그림은 가르지 않는다 */
const solid = (el: Element): boolean => el instanceof SVGElement || el.tagName === 'IMG' || el.classList.contains('apart-fig');
const headOf = (el: Element): Element | null => (el.tagName === 'TABLE' ? el.querySelector(':scope > thead') : null);

/** 바로 든 글을 낱말마다의 요소로(한 쪽보다 높은 글을 가를 수 있게) */
function split(el: Element): void {
  for (const x of [...el.childNodes])
    if (x.nodeType === Node.TEXT_NODE && x.nodeValue!.trim())
      x.replaceWith(...x.nodeValue!.match(/^\s+|\S+\s*/g)!.map((s) => {
        const word = document.createElement('span');
        word.textContent = s;
        return word;
      }));
}

/** 두 단의 표를 쪽마다의 두 단으로. 줄을 한 표에 모아 놓고 높이를 잰 뒤 나눈다(두 표의 칸이 같은 폭이어야 줄을 옮겨도 높이가 그대로다) */
function columns(doc: HTMLElement, room: number, measure: Measure): void {
  const box = doc.querySelector<HTMLElement>('.apart-tables');
  const [one, two] = [...(box?.children ?? [])] as (HTMLTableElement | undefined)[];
  if (!box || !one || !two) return;
  one.tBodies[0]!.append(...two.tBodies[0]!.rows);
  freeze(one, measure);
  const rows = [...one.tBodies[0]!.rows];
  const at = rows.map(measure);
  const from = measure(one).top;
  const head = at[0]!.top - from;
  // 표의 테두리가 줄의 높이 밖으로 조금 나온다
  const tall = (a: number, b: number): number => (b > a ? head + at[b - 1]!.bottom - at[a]!.top + 2 : 0);
  const fit = (a: number, space: number): number => {
    let b = a;
    while (b < rows.length && tall(a, b + 1) <= space) b++;
    return b;
  };
  const blocks: [number, number, number][] = [];
  let space = room - (from - measure(doc).top);
  for (let a = 0; a < rows.length; space = room) {
    let mid = fit(a, space);
    // 앞에 놓인 것 아래에 몇 줄도 들지 않으면 다음 쪽에서 시작한다
    if (space < room && mid - a < Math.min(3, rows.length - a)) continue;
    // 한 쪽보다 높은 줄은 홀로
    mid = Math.max(mid, a + 1);
    const end = fit(mid, space);
    if (end === rows.length) {
      const most = mid;
      for (mid = a + 1; mid < most && tall(a, mid) < tall(mid, end); ) mid++;
    }
    blocks.push([a, mid, end]);
    a = end;
  }
  const part = (a: number, b: number): HTMLElement => {
    // 빈 단도 자리는 둔다: 한 단만 있으면 그 표가 종이의 폭으로 넓어진다
    if (a === b) return h('div', { class: 'apart-void' });
    const table = one.cloneNode(false) as HTMLElement;
    table.append(one.tHead!.cloneNode(true), h('tbody', {}, ...rows.slice(a, b)));
    return table;
  };
  box.replaceWith(...blocks.map(([a, mid, end]) => {
    const own = box.cloneNode(false) as HTMLElement;
    own.append(part(a, mid), part(mid, end));
    return own;
  }));
}
/** 칸이 여럿인 표는 갈라도 칸의 폭이 그대로이게(폭이 달라지면 줄의 높이도 달라진다) */
function freeze(table: HTMLTableElement, measure: Measure): void {
  const cells = [...(table.querySelector('thead > tr')?.children ?? [])] as HTMLElement[];
  const wide = measure(table).width;
  if (cells.length < 2 || !wide) return;
  const share = cells.map((x) => (100 * measure(x).width) / wide);
  table.style.tableLayout = 'fixed';
  cells.forEach((x, i) => (x.style.width = `${share[i]!.toFixed(3)}%`));
}

/** 한 쪽(높이 room)에 드는 만큼씩 가른 쪽들. 다 들면 그대로 하나다 */
export function pagesOf(doc: HTMLElement, room: number, measure: Measure = (el) => el.getBoundingClientRect()): HTMLElement[] {
  const whole = measure(doc);
  if (whole.bottom - whole.top <= room) return [doc];
  columns(doc, room, measure);
  doc.querySelectorAll('table').forEach((x) => freeze(x, measure));
  const atoms: Atom[] = [];
  const walk = (el: Element, head: number): void => {
    if (el.tagName === 'THEAD') return;
    const { top, bottom } = measure(el);
    const whole = solid(el) || (bottom - top <= room && (el.matches('.apart-tables, .pack-keep, .step-pair, .step-cell') || !(FLOW.test(el.tagName) && el.children.length)));
    if (!whole) split(el);
    if (whole || !el.children.length) {
      atoms.push({ el, top, bottom, head });
      return;
    }
    const own = headOf(el);
    const at = own && measure(own);
    for (const x of [...el.children]) walk(x, at ? head + at.bottom - at.top : head);
  };
  for (const x of [...doc.children]) walk(x, 0);

  const pages: HTMLElement[] = [];
  let rest = atoms;
  while (rest.length) {
    let from = Infinity;
    for (const x of rest) from = Math.min(from, x.top - x.head);
    let own = rest.filter((x) => x.bottom <= from + room);
    // 한 쪽보다 높은 것은 홀로
    if (!own.length) own = [rest.reduce((m, x) => (x.top < m.top ? x : m))];
    // 제목은 그 아래의 것과 함께
    while (own.length > 1 && own.length < rest.length && /^H\d$/.test(own[own.length - 1]!.el.tagName)) own.pop();
    const taken = new Set(own);
    rest = rest.filter((x) => !taken.has(x));
    const page = doc.cloneNode(false) as HTMLElement;
    const made = new Map<Element, Element>([[doc, page]]);
    /** 그 틀의 이 쪽에서의 것. 표면 머리 줄부터 */
    const shell = (el: Element): Element => {
      let x = made.get(el);
      if (x) return x;
      x = el.cloneNode(false) as Element;
      const head = headOf(el);
      if (head) x.append(head.cloneNode(true));
      shell(el.parentElement!).append(x);
      made.set(el, x);
      return x;
    };
    // 틀은 옮기지 않으므로, 놓인 차례대로 저마다 제 틀에 넣으면 차례가 그대로다
    for (const { el } of own) shell(el.parentElement!).append(el);
    pages.push(page);
  }
  return pages;
}

/** 종이의 1 mm(CSS px) */
const PX = 96 / 25.4;
/** 쪽마다 아래에 남기는 높이(mm): 인쇄할 때의 글자 폭이 화면과 조금 달라 줄이 하나쯤 늘어도 넘치지 않게 */
const SPARE = 5;
/** 화면 밖에 종이의 폭으로 놓고 쪽으로 가르는 자리. 다 쓰면 drop */
export function folder(paper: string): { cut: (doc: HTMLElement, top?: HTMLElement) => HTMLElement[]; drop: () => void } {
  const [w, tall] = PAPERS[paper]!;
  const frame = h('div', { class: 'pack-frame', style: `width:${w - 2 * MARGIN}mm`, 'aria-hidden': 'true', 'data-i18n-skip': '', translate: 'no' });
  document.body.append(frame);
  return {
    /** top: 쪽마다 위에 둘 머리 */
    cut(doc, top) {
      doc.classList.remove('print-sheet');
      frame.replaceChildren(...(top ? [top] : []), doc);
      const room = (tall - 2 * MARGIN - SPARE) * PX - (doc.getBoundingClientRect().top - frame.getBoundingClientRect().top);
      const pages = pagesOf(doc, room);
      frame.replaceChildren();
      return pages;
    },
    drop: () => frame.remove(),
  };
}
