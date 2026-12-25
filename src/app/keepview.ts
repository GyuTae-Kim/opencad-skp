/**
 * 593차: 「판 부품」 탭의 「이 파일에서 고친 것」 — 무엇을 이 브라우저에 기억했는지, 파일이 달라져 되살리지 않은 것이 무엇인지 말하고, 지우고 처음대로 돌린다. 적고 읽는 것은 keep.ts, 되살리는 것은 furnview.ts다.
 * 기억한 것이 없으면 아무것도 보이지 않는다
 */
import { h } from './dom';
import { fileText as F, joinMixed, type Mixed } from './filetext';
import { fmtCount, fmtNum } from './format';
import { frameNodes, mixNodes, mixText, uiText } from './i18n';
import type { Kept } from './keep';
import { groupSection, hint } from './panel';
import { plainUnit, type UnitsDisplay } from './units';

/** 앞 판의 것 가운데 되살리지 않은 것과 새로 정한 것 */
export interface Missed {
  /** 앞 판을 마지막으로 쓴 때(ms, 모르면 0) */
  at: number;
  /** 지금 파일에 없는 가구: 번호, 든 부품의 수, 폭 · 깊이 · 높이(mm) */
  gone: { no: number; n: number; size: number[] }[];
  /** 새로 생긴 묶음에 붙인 번호 */
  fresh: number[];
  /** 모양이나 놓인 방향이 달라져 앞을 되살리지 않은 가구 */
  sides: number[];
  /** 맞는 부품이 없는 90° 돌리기 */
  turns: number;
}
export interface KeptState {
  kept: Kept | null;
  failed: boolean;
  missed: Missed | null;
  /** 지운 것을 되돌릴 수 있다 */
  undo: boolean;
}

/** 기억한 것의 갈래 */
const sorts = (k: Kept): Mixed => joinMixed([
  ...(k.no ? [['가구 번호']] : []),
  ...(k.sides?.length ? [[`앞으로 볼 쪽 ${fmtCount(k.sides.length)}개`]] : []),
  ...(k.turns?.length ? [[`부품마다 90° 돌리기 ${fmtCount(k.turns.length)}개`]] : []),
  ...(k.pack ? [['작업 묶음에 넣을 것']] : []),
]);
/** 앞 판에서 되살리지 않은 것들의 줄 */
export function missedLines(m: Missed, units: UnitsDisplay): Mixed[] {
  const { per, name } = plainUnit(units);
  const n = (mm: number): string => fmtNum(mm / per, 1 + Math.ceil(Math.log10(per)));
  return [
    ...m.gone.map((x) => joinMixed([[`지금 파일에 없는 가구 ${x.no}`], [`부품 ${fmtCount(x.n)}개`], [`${x.size.map(n).join(' × ')} ${name}`]])),
    ...(m.fresh.length ? [[`새로 생긴 묶음에 붙인 가구 번호: ${m.fresh.join(', ')}`]] : []),
    ...(m.sides.length ? [[`모양이나 놓인 방향이 달라져 앞으로 볼 쪽을 되살리지 않은 가구: ${m.sides.join(', ')}`]] : []),
    ...(m.turns ? [[`이름이나 크기, 재질, 구멍이 달라져 90° 돌리기를 되살리지 않은 부품 ${fmtCount(m.turns)}종`]] : []),
  ];
}

/** el의 내용을 지금 것으로. 같은 글이면 두어, 화면 읽기가 거듭 읽지 않는다 */
export function drawKept(el: HTMLElement, { kept, failed, missed, undo }: KeptState, units: UnitsDisplay, forget: () => void, back: () => void): void {
  const lang = document.documentElement.lang || undefined;
  const lines = missed ? missedLines(missed, units) : [];
  const day = missed?.at ? new Date(missed.at).toLocaleDateString(lang) : '';
  /** 줄마다의 틀과 끼울 것 */
  const head: [frame: string, parts: Mixed][] = [
    ...(kept ? [[failed ? '이 파일을 열어 둔 동안만 남는 것: {0}' : '이 브라우저에 기억한 것: {0}', sorts(kept)] as [string, Mixed]] : undo ? [['기억한 것을 지우고 처음대로 돌렸습니다.', []] as [string, Mixed]] : []),
    ...(missed ? [[day ? '파일이 달라졌습니다. 앞에 저장한 파일에서 고친 것({0}) 가운데 맞는 것만 되살렸습니다.' : '파일이 달라졌습니다. 앞에 저장한 파일에서 고친 것 가운데 맞는 것만 되살렸습니다.', [F(day)]] as [string, Mixed]] : []),
  ];
  const sign = JSON.stringify([head.map(([frame, parts]) => [uiText(frame), mixText(parts)]), lines.map(mixText), failed]);
  if (el.dataset.told === sign && el.childElementCount === (head.length ? 1 : 0)) return;
  el.dataset.told = sign;
  if (!head.length) return el.replaceChildren();
  const press = (cls: string, name: string, run: () => void): HTMLElement => {
    const b = h('button', { class: `mini-btn ${cls}`, type: 'button' }, name);
    b.addEventListener('click', run);
    return b;
  };
  const skip = { 'data-i18n-skip': '' };
  el.replaceChildren(groupSection('이 파일에서 고친 것', h(
    'div',
    { class: 'nest keep' },
    h('div', { class: 'keep-said', role: 'status', ...skip }, ...head.map(([frame, parts]) => h('p', { class: 'hint' }, ...frameNodes(frame, parts)))),
    lines.length ? h('ul', { class: 'nest-left keep-missed', ...skip }, ...lines.map((m) => h('li', {}, ...mixNodes(m)))) : null,
    kept && failed ? hint('이 브라우저에 기억하지 못했습니다. 저장 공간이 없거나 사생활 보호 창일 수 있습니다.') : null,
    kept && !failed ? hint('이 기기의 이 브라우저에만 있습니다. 파일과 부품의 이름은 두지 않습니다. 원판과 원재, 톱날, 종이, 이름표 용지, 엣지로 고른 재질은 파일과 상관없이 따로 기억합니다.') : null,
    h('div', { class: 'file-acts' }, kept ? press('keep-drop', '지우고 처음대로', forget) : undo ? press('keep-undo', '되돌리기', back) : null),
  )));
}
