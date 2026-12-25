/**
 * 595차: 설계가 바뀌어 남는 부품을 새 부품의 재료로 — 원판 배치(nestview.ts)의 「남은 토막부터 쓰기」에 고르는 칸을 두고, 고른 것을 토막으로 바꾼다. 무엇이 남는지는 recut.ts sparesOf가, 어디가 성한지는 부품의 지문(convert/clear.ts)이 안다.
 *
 * - 저절로 넣지 않는다: 이미 붙였거나 버렸을 수 있다. 부품마다 고르고, 여럿이면 쓸 장수를 고친다. 「남은 부품 모두 고르기」로 한 번에 넣는다
 * - 남는 부품은 빈 판이 아니다. 구멍 · 홈 · 비스듬한 변이 걸리지 않는 가장 넓은 네모 하나에만 앉힌다. 새 부품의 같은 자리에 같은 구멍이 있어도 쓰지 않는다
 * - 두께가 같고 넓은 면의 재질이 같은 묶음에만 쓴다. 결은 남는 부품의 긴 쪽이다(이름표의 결과 같은 규칙)
 * - 가장자리 여유는 빼지 않는다: 이미 곧게 자른 변이다. 엣지로 고른 재질이 붙은 변에서는 테이프의 두께만큼만 뺀다(두께를 넣지 않았으면 크기는 모두 모형 그대로다). 테이프를 톱으로 켜 내는 몫까지 빼면,
 *   폭만 줄어든 문을 양 끝의 엣지를 그대로 둔 채 한 번 켜서 쓸 수 없다
 */
import type { NestLot, NestPlan, NestScrap, NestSheet } from '../convert/nest';
import { h } from './dom';
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import { fmtCount } from './format';
import { frameNodes, mixNodes, uiText } from './i18n';
import { hint } from './panel';
import type { PartPrint } from './protocol';
import type { Spare } from './recut';

/** 같은 두께로 볼 차이(mm — nest.ts와 같다) */
const SAME = 0.1001;
/** 넓은 두 면에 칠한 재질(없는 것은 빼고) */
export const facesOf = ({ mats }: Pick<PartPrint, 'mats'>): string => [...new Set(mats.slice(0, 2).flatMap((s) => s.split(',')))].filter((s) => s && s !== '0').sort((a, b) => (a < b ? -1 : 1)).join();

const WHYS = {
  lot: '두께와 재질이 같은 새 부품이 없음: {0}',
  blind: '구멍이나 홈이 어디까지인지 알 수 없음: {0}',
  full: '구멍과 홈, 비스듬한 변을 빼면 남는 자리가 없음: {0}',
} as const;
/** 남는 부품 하나를 토막으로 본 것 */
interface Line {
  key: string;
  spare: Spare;
  /** 쓸 수 있으면 그 묶음의 열쇠와 쓸 자리(왼쪽 아래와 길이 · 폭), 아니면 까닭 */
  at: { lot: string; room: [number, number, number, number]; tape: number } | keyof typeof WHYS;
}
/** 남는 부품의 이름: 「남은 부품 7번(가구 3)」. nth: 그 가운데 몇째를 쓰나 */
export function spareName({ no, units }: Pick<Spare, 'no' | 'units'>, nth: number): string {
  const unit = units?.[nth];
  return uiText(!no ? '번호 없는 남은 부품에서' : unit ? `남은 부품 ${no}번(가구 ${unit})에서` : `남은 부품 ${no}번에서`);
}
/** 테이프의 두께만큼 들인 성한 자리와 가장 두꺼운 테이프. 어디까지인지 모르면 null */
function roomOf({ clear }: Pick<PartPrint, 'clear'>, tape: (mark: string) => number): { room: [number, number, number, number]; tape: number } | null {
  if (!clear) return null;
  const [x, y, l, w, ...rims] = clear;
  const [left, base, right, top] = rims.map((s) => (s ? s.split(',').reduce((m, k) => Math.max(m, tape(k)), 0) : 0)) as [number, number, number, number];
  return { room: [x + left, y + base, l - left - right, w - base - top], tape: Math.max(left, base, right, top) };
}

export class Spares {
  private lines: Line[] = [];
  private of: readonly Spare[] | null = null;
  /** 고른 것과 쓸 장수(친 글). 쓴 것으로 옮겨 적은 장수 */
  private readonly picked = new Map<string, { on: boolean; n: string; spent: number }>();
  private sign = '';

  /** 남는 부품이 바뀌었으면 다시 가른다. faces: 줄의 넓은 면의 재질, tape: 재질의 지문 → 테이프의 두께 */
  set(spares: readonly Spare[], lots: readonly NestLot[], count: (row: number) => number, faces: (row: number) => string, tape: (mark: string) => number): void {
    this.of = spares;
    this.lines = spares.map((spare, i): Line => {
      const { print, no } = spare;
      const lot = lots.find(({ rows, thick }) => Math.abs(thick - print.still[2]!) <= SAME && rows.some((row) => count(row) && faces(row) === facesOf(print)));
      const room = roomOf(print, tape);
      return { key: no ? String(no) : `x${i}`, spare, at: !lot ? 'lot' : !room ? 'blind' : room.room[2] <= 0 || room.room[3] <= 0 ? 'full' : { lot: lot.key, ...room } };
    }).filter((x) => !x.spare.print.bar);
    // 남는 것이 달라졌으면 고른 것도 처음으로: 다른 부품을 넣게 된다
    const sign = this.lines.map((x) => `${x.key}×${x.spare.n}`).join();
    if (sign !== this.sign) this.picked.clear();
    this.sign = sign;
  }
  get list(): readonly Spare[] | null {
    return this.of;
  }
  /** 쓸 수 있는 남는 부품이 있는가 */
  get any(): boolean {
    return this.lines.some((x) => typeof x.at === 'object');
  }
  clear(): void {
    this.picked.clear();
  }
  private has(x: Line): number {
    return x.spare.n - (this.picked.get(x.key)?.spent ?? 0);
  }
  /** 고른 갈래의 수 */
  get chosen(): number {
    return this.lines.reduce((n, x) => n + (typeof x.at === 'object' && this.picked.get(x.key)?.on && this.has(x) ? 1 : 0), 0);
  }
  /** 묶음마다 쓸 토막들. 장수를 읽지 못했으면 그 칸 */
  stock(): Map<string, NestScrap[]> | { wrong: string; lot: string } {
    const out = new Map<string, NestScrap[]>();
    for (const x of this.lines) {
      const p = this.picked.get(x.key);
      if (typeof x.at !== 'object' || !p?.on || !this.has(x)) continue;
      const n = p.n.normalize('NFKC').trim();
      if (!/^\d+$/.test(n) || Number(n) < 1 || Number(n) > this.has(x)) return { wrong: x.key, lot: x.at.lot };
      const [length, width] = x.spare.print.still as [number, number];
      out.set(x.at.lot, [...(out.get(x.at.lot) ?? []), { length, width, count: Number(n), room: x.at.room, part: x.key, ...(x.at.tape ? { tape: x.at.tape } : {}) }]);
    }
    return out;
  }
  /** 배치의 장마다(차례는 plan의 장) 어느 남는 부품인가. 남는 부품이 아니면 없다 */
  names(plan: NestPlan): Map<NestSheet, string> {
    const by = new Map(this.lines.map((x) => [x.key, x.spare]));
    const seen = new Map<string, number>();
    const out = new Map<NestSheet, string>();
    for (const sheet of plan.groups.flatMap((g) => g.sheets)) {
      const part = sheet.scrap?.part;
      const spare = part === undefined ? undefined : by.get(part);
      if (!spare) continue;
      const nth = seen.get(part!) ?? 0;
      seen.set(part!, nth + 1);
      out.set(sheet, spareName(spare, nth));
    }
    return out;
  }
  /** 이 배치대로 잘랐다: 쓴 것은 다시 고를 수 없다 */
  spend(plan: NestPlan): void {
    for (const { scrap } of plan.groups.flatMap((g) => g.sheets)) {
      const p = scrap?.part === undefined ? undefined : this.picked.get(scrap.part);
      if (!p) continue;
      p.spent++;
      const x = this.lines.find((y) => y.key === scrap!.part)!;
      p.n = String(Math.min(this.has(x), Math.max(0, Number(p.n) - 1)));
      if (p.n === '0') [p.on, p.n] = [false, String(this.has(x))];
    }
  }

  /** 그 묶음에 쓸 수 있는 남는 부품의 칸들(없으면 null). size: 크기의 글, changed: 고른 것이 바뀌었다, count: 장수의 칸 */
  form(lot: string, busy: boolean, size: (l: number, w: number) => string, changed: () => void, count: (id: string, value: string, set: (v: string) => void) => HTMLElement): HTMLElement | null {
    const own = this.lines.filter((x): x is Line & { at: Exclude<Line['at'], string> } => typeof x.at === 'object' && x.at.lot === lot);
    if (!own.length) return null;
    return h('div', { class: 'nest-spares', role: 'group', 'aria-label': '설계가 바뀌어 남은 부품' }, ...own.map((x) => {
      const { key, spare: { no, units, print }, at: { room } } = x;
      const has = this.has(x);
      const p = this.picked.get(key) ?? { on: false, n: String(has), spent: 0 };
      this.picked.set(key, p);
      const box = h('input', { type: 'checkbox', 'data-spare': key });
      box.checked = p.on && has > 0;
      box.disabled = busy || !has;
      const line = h('div', { class: 'nest-spare' });
      const field = (): void => void (box.checked && has > 1 ? line.append(count(`spare-${key}`, p.n, (v) => (p.n = v))) : line.querySelector('.nest-field')?.remove());
      box.addEventListener('change', () => {
        p.on = box.checked;
        field();
        changed();
      });
      const nos = [...new Set(units?.slice(0, has).filter(Boolean))];
      const [l, w] = print.still as [number, number];
      const name: Mixed = joinMixed([[no ? `남은 부품 ${no}번` : '번호 없는 남은 부품'], ...(nos.length ? [mix`가구 ${F(nos.join(', '))}`] : [])]);
      const whole = Math.abs(room[2] - l) < 0.05 && Math.abs(room[3] - w) < 0.05;
      const more: Mixed = joinMixed([[size(l, w)], ...(whole ? [] : [[`쓸 수 있는 자리 ${size(room[2], room[3])}`]])]);
      line.append(h('label', { class: 'prow opt' }, box, h('span', { class: 'name', 'data-i18n-skip': '' }, ...mixNodes(name), h('small', {}, ...mixNodes(more))), h('span', { class: 'count' }, has ? `${fmtCount(has)}개` : '모두 씀')));
      field();
      return line;
    }));
  }
  /** 모두 고르거나 끄는 단추와, 쓸 수 없는 것들 */
  tail(busy: boolean, redraw: () => void): HTMLElement[] {
    const able = this.lines.filter((x) => typeof x.at === 'object' && this.has(x));
    const full = able.length > 0 && able.every((x) => this.picked.get(x.key)?.on);
    const all = h('button', { class: 'mini-btn nest-spare-all', type: 'button', disabled: busy }, full ? '남은 부품 모두 끄기' : '남은 부품 모두 고르기');
    all.addEventListener('click', () => {
      for (const x of able) this.picked.set(x.key, { on: !full, n: String(this.has(x)), spent: x.spare.n - this.has(x) });
      redraw();
    });
    const out = [...new Set(this.lines.flatMap((x) => (typeof x.at === 'string' ? [x.at] : [])))].map((why): (string | Node)[] => {
      const l = this.lines.filter((x) => x.at === why);
      const nos = l.flatMap((x) => (x.spare.no ? [String(x.spare.no)] : []));
      return frameNodes(WHYS[why], [F(joinNos(nos, l.length - nos.length))]);
    });
    return [
      ...(able.length ? [hint('설계가 바뀌어 남은 부품을 고르면 그것부터 켜서 씁니다. 이미 붙였거나 버린 것은 고르지 마세요. 구멍과 홈, 비스듬한 변이 걸리지 않는 가장 넓은 네모에만 앉히고, 가장자리 여유는 빼지 않습니다.'), hint('엣지를 붙인 변에서는 테이프의 두께만큼만 뺍니다. 새 부품의 그 변에 같은 엣지를 붙일 것이면 그대로 두고, 아니면 떼어 내세요.'), h('div', { class: 'file-acts' }, all)] : []),
      ...(out.length ? [hint('재료로 쓸 수 없는 남은 부품:'), h('ul', { class: 'nest-left', 'data-i18n-skip': '' }, ...out.map((m) => h('li', {}, ...m)))] : []),
    ];
  }
}
/** 번호들과, 번호가 없는 것의 수 */
const joinNos = (nos: readonly string[], more: number): string => [...nos, ...(more ? [uiText(`번호 없는 것 ${fmtCount(more)}개`)] : [])].join(', ');
