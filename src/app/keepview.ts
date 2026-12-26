/**
 * 593차: 「판 부품」 탭의 「이 파일에서 고친 것」 — 무엇을 이 브라우저에 기억했는지, 파일이 달라져 되살리지 않은 것과 부품 번호가 달라진 것이 무엇인지 말하고, 지우고 처음대로 돌린다. 적고 읽는 것은 keep.ts, 되살리는 것은 furnview.ts다.
 * 기억한 것이 없으면 아무것도 보이지 않는다
 */
import { h } from './dom';
import { fileText as F, joinMixed, type Mixed } from './filetext';
import { fmtCount, fmtNum } from './format';
import { frameNodes, mixNodes, mixText, uiText } from './i18n';
import { type Kept, told } from './keep';
import { runsOf, runText } from './partno';
import type { PartDiff } from './partnos';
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
  /** 594차: 앞에 뽑은 부품 번호와 다른 점 */
  parts: PartDiff | null;
  /** 지운 것을 되돌릴 수 있다 */
  undo: boolean;
}

/** 철물 목록에서 고른 종류의 수(세거나 빼는 것, 소품, 층) */
const picked = ({ goods = [], aside: { props = [], open = [], shut = [] } = {} }: Kept): number => new Set([...goods, ...props, ...open, ...shut]).size;
/** 기억한 것의 갈래 */
const sorts = (k: Kept): Mixed => joinMixed([
  ...(k.no ? [['가구 번호']] : []),
  ...(k.sides?.length || k.lone ? [[`앞으로 볼 쪽 ${fmtCount((k.sides?.length ?? 0) + (k.lone ? 1 : 0))}개`]] : []),
  ...(k.turns?.length ? [[`부품마다 90° 돌리기 ${fmtCount(k.turns.length)}개`]] : []),
  ...(k.pack ? [['작업 묶음에 넣을 것']] : []),
  ...(picked(k) ? [[`철물 목록에서 고른 것 ${fmtCount(picked(k))}종`]] : []),
  ...(k.aside?.bare ? [['철물의 조각을 부품 목록에 두기']] : []),
  ...(k.costs ? [[`재료비에 넣은 값 ${fmtCount(k.costs.own.length + k.costs.more.length)}개`]] : []),
  ...(k.steps?.length ? [[`고친 조립 차례 ${fmtCount(k.steps.length)}벌`]] : []),
  ...(k.ways?.length ? [[`여는 법을 고른 문 ${fmtCount(k.ways.length)}짝`]] : []),
  ...(k.match?.length ? [[`무늬를 이을 묶음 ${fmtCount(k.match.length)}개`]] : []),
  ...(k.quote ? [['견적서에 적은 것']] : []),
  ...(k.quote?.sent.length ? [[`낸 견적 ${fmtCount(k.quote.sent.length)}개`]] : []),
  ...(k.load ? [['묶음을 싸는 법']] : []),
  ...(k.done?.load ? [[`적어 둔 묶음 ${fmtCount(k.done.load.loads.length)}개`]] : []),
  ...(k.install ? [['설치도에서 고른 것']] : []),
  ...(k.done?.put ? [[`설치했다고 표시한 것 ${fmtCount(k.done.put.loads.length)}개`]] : []),
  ...(k.parts ? [[`뽑은 부품 번호 ${fmtCount(k.parts.list.length)}개`]] : []),
  ...(k.done?.list.length ? [[`작업장의 표시 ${fmtCount(k.done.list.length)}개`]] : []),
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

/** 594차: 앞에 뽑은 부품 번호와 다른 점의 줄 */
export function partLines({ fresh, gone, counts }: PartDiff): Mixed[] {
  const nos = (l: readonly number[]): string => runText(runsOf(l));
  return [
    ...(fresh.length ? [[`달라졌거나 새로 생겨 새 번호를 붙인 부품: ${nos(fresh)}`]] : []),
    ...(gone.length ? [[`지금 목록에 없는 부품 번호: ${nos(gone)}`]] : []),
    ...(counts.length ? [[`개수가 달라진 부품 번호(앞의 개수 → 지금 개수): ${counts.map(([no, was, now]) => `${no} (${fmtCount(was)} → ${fmtCount(now)})`).join(', ')}`]] : []),
  ];
}

/** el의 내용을 지금 것으로. 같은 글이면 두어, 화면 읽기가 거듭 읽지 않는다 */
export function drawKept(el: HTMLElement, { kept, failed, missed, parts, undo }: KeptState, units: UnitsDisplay, forget: () => void, back: () => void): void {
  const lang = document.documentElement.lang || undefined;
  const lines = [...(missed ? missedLines(missed, units) : []), ...(parts ? partLines(parts) : [])];
  const day = missed?.at ? new Date(missed.at).toLocaleDateString(lang) : '';
  /** 줄마다의 틀과 끼울 것 */
  const head: [frame: string, parts: Mixed][] = [
    // 601차: 지워도 작업장의 표시와 그 번호는 남는다
    ...(kept && undo ? [['기억한 것을 지우고 처음대로 돌렸습니다.', []] as [string, Mixed], ['작업장의 표시와 그 부품 번호는 남겼습니다.', []] as [string, Mixed]] : kept ? [[failed ? '이 파일을 열어 둔 동안만 남는 것: {0}' : '이 브라우저에 기억한 것: {0}', sorts(kept)] as [string, Mixed]] : undo ? [['기억한 것을 지우고 처음대로 돌렸습니다.', []] as [string, Mixed]] : []),
    ...(parts ? [['이미 뽑은 이름표와 도면의 부품 번호를 이어 씁니다. 그대로인 부품 {0}종은 번호가 같습니다.', [fmtCount(parts.stay)]] as [string, Mixed]] : []),
    ...(missed ? [[day ? '파일이 달라졌습니다. 앞에 저장한 파일에서 고친 것({0}) 가운데 맞는 것만 되살렸습니다.' : '파일이 달라졌습니다. 앞에 저장한 파일에서 고친 것 가운데 맞는 것만 되살렸습니다.', [F(day)]] as [string, Mixed]] : []),
  ];
  const sign = JSON.stringify([head.map(([frame, parts]) => [uiText(frame), mixText(parts)]), lines.map(mixText), failed]);
  if (el.dataset.told === sign && el.childElementCount === (head.length ? 1 : 0)) return;
  el.dataset.told = sign;
  if (!head.length) return el.replaceChildren();
  /** 표시와 그 번호 말고 지울 것이 있는가 */
  const more = !!kept && (!kept.done?.list.length || told({ ...kept, parts: undefined }));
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
    parts?.counts.length ? hint('이름표의 「몇째/모두」는 지금 개수로 적습니다. 이미 붙인 이름표에는 앞의 개수가 적혀 있고, 같은 번호의 부품은 서로 바꿔 써도 됩니다.') : null,
    kept && failed ? hint('이 브라우저에 기억하지 못했습니다. 저장 공간이 없거나 사생활 보호 창일 수 있습니다.') : null,
    kept && !failed ? hint('이 기기의 이 브라우저에만 있습니다. 파일과 부품의 이름은 두지 않습니다. 원판과 원재, 톱날, 종이, 이름표 용지, 엣지로 고른 재질, 재료의 값, 재단 의뢰표의 서식은 파일과 상관없이 따로 기억합니다.') : null,
    kept?.parts && !failed ? hint('번호를 이어 쓰려고 부품의 크기와 구멍의 자리도 이 브라우저에 적어 둡니다.') : null,
    h('div', { class: 'file-acts' }, undo ? press('keep-undo', '되돌리기', back) : more ? press('keep-drop', '지우고 처음대로', forget) : null),
  )));
}
