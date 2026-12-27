/**
 * 595차: 설계가 바뀌어 남는 부품을 새 부품의 재료로 — 원판 배치(nestview.ts)의 「남은 토막부터 쓰기」에 고르는 칸을 두고, 고른 것을 토막으로 바꾼다. 무엇이 남는지는 recut.ts sparesOf가, 어디가 성한지는 부품의 지문(convert/clear.ts)이 안다.
 *
 * - 저절로 넣지 않는다: 이미 붙였거나 버렸을 수 있다. 부품마다 고르고, 여럿이면 쓸 장수를 고친다. 「남은 부품 모두 고르기」로 한 번에 넣는다
 * - 남는 부품은 빈 판이 아니다. 구멍 · 홈 · 비스듬한 변이 걸리지 않는 가장 넓은 네모 하나에만 앉힌다. 새 부품의 같은 자리에 같은 구멍이 있어도 쓰지 않는다
 * - 두께가 같고 넓은 면의 재질이 같은 묶음에만 쓴다. 결은 남는 부품의 긴 쪽이다(이름표의 결과 같은 규칙)
 * - 596차: 「이 배치로 켰습니다」를 누르면 쓴 것을 이 파일의 것으로 기억하고(furnview.ts spend) 다음부터 뺀다. 저절로 빼지 않는다: 앉혀 보기만 하고 켜지 않을 수 있다. 번호마다 되돌릴 수 있다.
 *   뽑은 적이 없는 번호는 다음에 열었을 때 같은 부품인지 알 수 없어 이 창에서만 뺀다
 * - 가장자리 여유는 빼지 않는다: 이미 곧게 자른 변이다. 엣지로 고른 재질이 붙은 변에서는 테이프의 두께만큼만 뺀다(두께를 넣지 않았으면 크기는 모두 모형 그대로다). 테이프를 톱으로 켜 내는 몫까지 빼면,
 *   폭만 줄어든 문을 양 끝의 엣지를 그대로 둔 채 한 번 켜서 쓸 수 없다
 * - 602차: 굳은 장(laid.ts)으로 켠 남은 부품은 「이 배치로 켰습니다」를 누르지 않았어도 이미 켠 것이라 고를 수 있는 장수에서 뺀다(hold)
 * - 598차: 각재도 같은 길로 고른다(각재 자르기 — barview.ts). 단면과 재질이 같은 묶음에 쓰고, 구멍도 홈도 비스듬한 끝도 없는 가장 긴 데(barClearOf)에서만 자른다. 판과 각재는 저마다의 Spares가 맡고, 켰다고 기억하는 것은 하나다
 */
import type { NestPlan, NestScrap, NestSheet } from '../convert/nest';
import { h } from './dom';
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import { fmtCount } from './format';
import { frameNodes, mixNodes, uiText } from './i18n';
import { hint } from './panel';
import type { FurnView } from './furnview';
import type { PartPrint } from './protocol';
import type { Spare } from './recut';

/** 넓은 두 면에 칠한 재질(없는 것은 빼고) */
export const facesOf = ({ mats }: Pick<PartPrint, 'mats'>): string => [...new Set(mats.slice(0, 2).flatMap((s) => s.split(',')))].filter((s) => s && s !== '0').sort((a, b) => (a < b ? -1 : 1)).join();

const WHYS = {
  lot: '두께와 재질이 같은 새 부품이 없음: {0}',
  blind: '구멍이나 홈이 어디까지인지 알 수 없음: {0}',
  full: '구멍과 홈, 비스듬한 변을 빼면 남는 자리가 없음: {0}',
} as const;
type Why = keyof typeof WHYS;
/** 598차: 각재에서는 */
const BAR_WHYS: Record<Why, string> = { ...WHYS, lot: '단면과 재질이 같은 새 각재가 없음: {0}', full: '구멍과 홈, 비스듬한 끝을 빼면 남는 데가 없음: {0}' };
/** 새 부품들의 묶음. like: 그 크기(길이 · 폭 · 두께, mm)의 남은 부품을 이 묶음에 쓸 수 있나 */
export interface SpareLot {
  key: string;
  rows: readonly number[];
  like(size: readonly number[]): boolean;
}
/** 598차: 배치에서 토막들과, 그 토막이 어느 남은 부품인지 읽는 법. bar: 각재를 맡는다 */
export interface SpareUse<P, S> {
  bar: boolean;
  sheets(plan: P): readonly S[];
  part(sheet: S): string | undefined;
}
const BOARDS: SpareUse<NestPlan, NestSheet> = { bar: false, sheets: (plan) => plan.groups.flatMap((g) => g.sheets), part: (x) => (x.laid ? undefined : x.scrap?.part) };
/** 남는 부품 하나를 토막으로 본 것 */
interface Line {
  key: string;
  spare: Spare;
  /** 쓸 수 있으면 그 묶음의 열쇠와 쓸 자리(왼쪽 아래와 길이 · 폭), 아니면 까닭 */
  at: { lot: string; room: [number, number, number, number]; tape: number } | Why;
}
/** 596차: 재료로 켠 것을 기억하는 데(가구 나누기). 아직 받지 않았으면 없다 */
export type Burnt = Partial<Pick<FurnView, 'spent' | 'spend'>> | null;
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

export class Spares<P extends object = NestPlan, S extends object = NestSheet> {
  private lines: Line[] = [];
  private of: readonly Spare[] | null = null;
  /** 고른 것과 쓸 장수(친 글). 쓴 것으로 옮겨 적은 장수 */
  private readonly picked = new Map<string, { on: boolean; n: string; spent: number }>();
  private sign = '';
  /** 596차: 배치마다, 그 앞에 이미 쓴 장수(같은 번호의 몇째 것을 켜는지) */
  private readonly before = new WeakMap<P, ReadonlyMap<string, number>>();
  /** 602차: 굳은 장으로 켠 장수(남는 부품의 열쇠마다) */
  private held: ReadonlyMap<string, number> = new Map();
  constructor(private readonly burnt: () => Burnt = () => null, private readonly use = BOARDS as unknown as SpareUse<P, S>) {}

  /** 남는 부품이 바뀌었으면 다시 가른다. faces: 줄의 넓은 면의 재질, tape: 재질의 지문 → 테이프의 두께 */
  set(spares: readonly Spare[], lots: readonly SpareLot[], count: (row: number) => number, faces: (row: number) => string, tape: (mark: string) => number): void {
    this.of = spares;
    this.lines = this.linesOf(spares, lots, count, faces, tape);
    // 남는 것이 달라졌으면 고른 것도 처음으로: 다른 부품을 넣게 된다
    const sign = this.lines.map((x) => `${x.key}×${x.spare.n}`).join();
    if (sign !== this.sign) this.picked.clear();
    this.sign = sign;
  }
  private linesOf(spares: readonly Spare[], lots: readonly SpareLot[], count: (row: number) => number, faces: (row: number) => string, tape: (mark: string) => number): Line[] {
    return spares.map((spare, i): Line => {
      const { print, no } = spare;
      const lot = lots.find(({ rows, like }) => like(print.still) && rows.some((row) => count(row) && faces(row) === facesOf(print)));
      const room = roomOf(print, tape);
      return { key: no ? String(no) : `x${i}`, spare, at: !lot ? 'lot' : !room ? 'blind' : room.room[2] <= 0 || room.room[3] <= 0 ? 'full' : { lot: lot.key, ...room } };
    }).filter((x) => !!x.spare.print.bar === this.use.bar);
  }
  /** 622차: 그 묶음의 한 장을 다시 켤 수 있는 남는 부품들(remakejob.ts). 고르지 않았어도 보인다. used: 그 번호의 것 가운데 굳지 않은 장에 이미 쓰기로 한 수. 번호가 없는 것은 어느 것을 썼는지 알 수 없어 뺀다 */
  offers(spares: readonly Spare[], lots: readonly SpareLot[], faces: (row: number) => string, tape: (mark: string) => number, lot: string, used: (no: number) => number): { no: number; unit?: number; size: readonly number[]; room: readonly [number, number, number, number]; tape: number; n: number; spoken: number }[] {
    return this.linesOf(spares, lots, () => 1, faces, tape).flatMap((x) => {
      const { at, spare: { no, units, print } } = x;
      if (typeof at !== 'object' || at.lot !== lot || !no) return [];
      const [has, spoken] = [this.has(x), used(no)];
      const unit = units?.[this.gone(x) + spoken];
      return has > 0 ? [{ no, ...(unit === undefined ? {} : { unit }), size: print.still, room: at.room, tape: at.tape, n: Math.max(0, has - spoken), spoken: Math.min(has, spoken) }] : [];
    });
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
  hold(held: ReadonlyMap<string, number>): void {
    this.held = held;
  }
  /** 이미 쓴 장수: 이 창에서 옮겨 적은 것과, 켰다고 기억한 것 */
  private gone(x: Line): number {
    return Math.min(x.spare.n, (this.picked.get(x.key)?.spent ?? 0) + (this.burnt()?.spent?.(x.spare) ?? 0) + (this.held.get(x.key) ?? 0));
  }
  private has(x: Line): number {
    return x.spare.n - this.gone(x);
  }
  /** 고른 갈래의 수 */
  get chosen(): number {
    return this.lines.reduce((n, x) => n + (typeof x.at === 'object' && this.picked.get(x.key)?.on && this.has(x) ? 1 : 0), 0);
  }
  /** 묶음마다 쓸 토막들. 장수를 읽지 못했으면 그 칸 */
  stock(): Map<string, (NestScrap & { part: string; room: NonNullable<NestScrap['room']> })[]> | { wrong: string; lot: string } {
    const out: Exclude<ReturnType<Spares['stock']>, { wrong: string }> = new Map();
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
  /** 새 배치: 이 앞에 쓴 것을 적어 둔다 */
  began(plan: P): void {
    this.before.set(plan, new Map(this.lines.map((x) => [x.key, this.gone(x)])));
  }
  /** 배치의 장마다의 이름 */
  names(plan: P): Map<S, string> {
    return new Map([...this.whose(plan)].map(([sheet, { no, unit }]) => [sheet, spareName({ no, units: unit === undefined ? undefined : [unit] }, 0)]));
  }
  /** 배치의 장마다(차례는 plan의 장) 어느 남는 부품인가: 번호와 그것이 든 가구. 남는 부품이 아니면 없다 */
  whose(plan: P): Map<S, { no: number; unit?: number }> {
    const by = new Map(this.lines.map((x) => [x.key, x.spare]));
    const seen = new Map<string, number>();
    const out = new Map<S, { no: number; unit?: number }>();
    for (const sheet of this.use.sheets(plan)) {
      const part = this.use.part(sheet);
      const spare = part === undefined ? undefined : by.get(part);
      if (!spare) continue;
      const nth = seen.get(part!) ?? this.before.get(plan)?.get(part!) ?? 0;
      seen.set(part!, nth + 1);
      const unit = spare.units?.[nth];
      out.set(sheet, { no: spare.no, ...(unit === undefined ? {} : { unit }) });
    }
    return out;
  }
  /** 이 배치에 쓴 줄과 장수 */
  private usedBy(plan: P): { x: Line; n: number }[] {
    const sums = new Map<string, number>();
    for (const part of this.use.sheets(plan).map(this.use.part)) if (part !== undefined) sums.set(part, (sums.get(part) ?? 0) + 1);
    return this.lines.flatMap((x) => (sums.has(x.key) ? [{ x, n: sums.get(x.key)! }] : []));
  }
  /** 이 배치에 쓴 것을 켰다고 기억하는 중인가 */
  burning(plan: P): boolean {
    return this.usedBy(plan).some(({ x }) => (this.burnt()?.spent?.(x.spare) ?? 0) > 0);
  }
  private take(x: Line, n: number): void {
    const p = this.picked.get(x.key);
    if (!p) return;
    p.spent += n;
    p.n = String(Math.min(this.has(x), Math.max(0, Number(p.n) - n)));
    if (p.n === '0') [p.on, p.n] = [false, String(this.has(x))];
  }
  /** 이 배치대로 자른 뒤의 토막을 옮겨 적었다: 쓴 것은 이 창에서 다시 고를 수 없다 */
  spend(plan: P): void {
    for (const { x, n } of this.usedBy(plan)) this.take(x, n);
  }
  /** 596차: 이 배치로 켰다. 쓴 것을 기억하고, 기억하지 못한(뽑은 적이 없는 번호의) 장수를 준다. moved: 이미 옮겨 적어 이 창에서 뺐다 */
  burn(plan: P, moved: boolean): number {
    const l = this.usedBy(plan);
    if (!moved) for (const { x, n } of l) this.take(x, n);
    const lost = this.burnt()?.spend?.(l.map(({ x, n }) => ({ ...x.spare, n }))) ?? l.map(({ x }) => x.spare);
    // 기억한 것은 이 창에서 뺀 것으로 두 번 세지 않는다
    for (const { x, n } of l) {
      const p = this.picked.get(x.key);
      if (p && !lost.some((s) => s.no === x.spare.no)) p.spent -= n;
    }
    return l.reduce((s, { x, n }) => s + (lost.some((y) => y.no === x.spare.no) ? n : 0), 0);
  }

  /** 그 묶음에 쓸 수 있는 남는 부품의 칸들(없으면 null). size: 크기의 글(각재면 길이만), changed: 고른 것이 바뀌었다, count: 장수의 칸 */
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
      const nos = [...new Set(units?.slice(this.gone(x), this.gone(x) + has).filter(Boolean))];
      const [l, w] = print.still as [number, number];
      const name: Mixed = joinMixed([[no ? `남은 부품 ${no}번` : '번호 없는 남은 부품'], ...(nos.length ? [mix`가구 ${F(nos.join(', '))}`] : [])]);
      const whole = Math.abs(room[2] - l) < 0.05 && Math.abs(room[3] - w) < 0.05;
      const more: Mixed = joinMixed([[size(l, w)], ...(whole ? [] : [[this.use.bar ? `쓸 수 있는 길이 ${size(room[2], room[3])}` : `쓸 수 있는 자리 ${size(room[2], room[3])}`]])]);
      line.append(h('label', { class: 'prow opt' }, box, h('span', { class: 'name', 'data-i18n-skip': '' }, ...mixNodes(name), h('small', {}, ...mixNodes(more))), h('span', { class: 'count' }, has ? `${fmtCount(has)}개` : '모두 씀')));
      field();
      return line;
    }));
  }
  /** 596차: 재료로 켰다고 기억한 것들과 되돌리는 단추 */
  private burntList(busy: boolean, undone: () => void): HTMLElement[] {
    const l = this.lines.flatMap(({ spare }) => { const n = this.burnt()?.spent?.(spare) ?? 0; return n ? [{ ...spare, n }] : []; });
    if (!l.length) return [];
    return [
      hint('켰다고 기억해 다시 고를 수 없는 남은 부품:'),
      h('ul', { class: 'nest-left nest-burnt' }, ...l.map((x) => {
        const back = h('button', { class: 'mini-btn nest-unburn', type: 'button', disabled: busy, 'aria-label': `남은 부품 ${x.no}번 되돌리기` }, '되돌리기');
        back.addEventListener('click', () => {
          this.burnt()!.spend!([{ ...x, n: -x.n }]);
          undone();
        });
        return h('li', {}, h('span', { 'data-i18n-skip': '' }, ...mixNodes(joinMixed([[`남은 부품 ${x.no}번`], [`${fmtCount(x.n)}개`]]))), ' ', back);
      })),
    ];
  }
  /** 모두 고르거나 끄는 단추와, 쓸 수 없는 것들 */
  tail(busy: boolean, redraw: () => void, undone: () => void = redraw): HTMLElement[] {
    const able = this.lines.filter((x) => typeof x.at === 'object' && this.has(x));
    const full = able.length > 0 && able.every((x) => this.picked.get(x.key)?.on);
    const all = h('button', { class: 'mini-btn nest-spare-all', type: 'button', disabled: busy }, full ? '남은 부품 모두 끄기' : '남은 부품 모두 고르기');
    all.addEventListener('click', () => {
      for (const x of able) this.picked.set(x.key, { on: !full, n: String(this.has(x)), spent: this.picked.get(x.key)?.spent ?? 0 });
      redraw();
    });
    const out = [...new Set(this.lines.flatMap((x) => (typeof x.at === 'string' ? [x.at] : [])))].map((why): (string | Node)[] => {
      const l = this.lines.filter((x) => x.at === why);
      const nos = l.flatMap((x) => (x.spare.no ? [String(x.spare.no)] : []));
      return frameNodes((this.use.bar ? BAR_WHYS : WHYS)[why], [F(joinNos(nos, l.length - nos.length))]);
    });
    return [
      ...(able.length && this.use.bar ? [hint('설계가 바뀌어 남은 각재를 고르면 그것부터 잘라 씁니다. 이미 붙였거나 버린 것은 고르지 마세요. 구멍과 홈, 비스듬한 끝이 걸리지 않는 가장 긴 데에서만 자릅니다.'), h('div', { class: 'file-acts' }, all)] : []),
      ...(able.length && !this.use.bar ? [hint('설계가 바뀌어 남은 부품을 고르면 그것부터 켜서 씁니다. 이미 붙였거나 버린 것은 고르지 마세요. 구멍과 홈, 비스듬한 변이 걸리지 않는 가장 넓은 네모에만 앉히고, 가장자리 여유는 빼지 않습니다.'), hint('엣지를 붙인 변에서는 테이프의 두께만큼만 뺍니다. 새 부품의 그 변에 같은 엣지를 붙일 것이면 그대로 두고, 아니면 떼어 내세요.'), h('div', { class: 'file-acts' }, all)] : []),
      ...(out.length ? [hint('재료로 쓸 수 없는 남은 부품:'), h('ul', { class: 'nest-left', 'data-i18n-skip': '' }, ...out.map((m) => h('li', {}, ...m)))] : []),
      ...this.burntList(busy, undone),
    ];
  }
}
/** 번호들과, 번호가 없는 것의 수 */
const joinNos = (nos: readonly string[], more: number): string => [...nos, ...(more ? [uiText(`번호 없는 것 ${fmtCount(more)}개`)] : [])].join(', ');
