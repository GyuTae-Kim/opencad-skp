/**
 * 634차(614차의 resizeview.ts에서 옮김): 크기를 바꾼 가구를 지을 수 없는 까닭과 지은 다음 살필 것의 글(DOM 없음). 「크기를 바꾼 가구」(resizeview.ts)와 「이어진 장의 폭 나누기」(rowview.ts)가 함께 쓴다
 */
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import { fmtCount } from './format';
import { mixText } from './i18n';
import { put } from './platetext';
import type { SizeReport, SizeStop } from './protocol';

export const NAME = ['폭', '깊이', '높이'] as const;
/** 부품과 철물을 부르는 글, 길이의 글 */
export interface SizeWords {
  part(i: number): Mixed;
  iron(own: readonly number[]): Mixed;
  len(mm: number): string;
}
export function stopText({ why, axis, i, k = 0, by = 0, own }: SizeStop, { part, len }: SizeWords): Mixed {
  const who = i === undefined ? null : put(part(i));
  const say = (m: Mixed): Mixed => (who ? joinMixed([[who], m]) : m);
  const far = len(Math.abs(by));
  switch (why) {
    case 'room': return joinMixed([[NAME[axis]], ['늘릴 칸을 찾지 못했습니다. 부품이 서로 너무 가깝습니다.']]);
    case 'span': return joinMixed([[NAME[axis]], [`${fmtCount(k + 1)}번째 칸이 없어집니다`]]);
    case 'part': return say(['남는 크기가 없습니다']);
    case 'out': return say([`구멍이나 홈이 판 밖으로 ${far} 나갑니다`]);
    case 'hit': return say(['옮긴 구멍이나 홈이 다른 것과 겹치거나 지나칩니다']);
    case 'iron': return say(own?.length ? ['달린 철물보다 좁아집니다'] : ['철물이 판 밖으로 나갑니다']);
    case 'skew': return say(['비스듬히 놓여 늘릴 수 없습니다']);
    case 'dense': return say(['윤곽이 휘거나 촘촘해 늘릴 데를 알 수 없습니다']);
    case 'curve': return say(['둥근 데가 늘릴 자리에 걸칩니다']);
    case 'bend': return say(['면이 평평하지 않게 됩니다']);
    case 'tilt': return say(['비스듬히 놓여 두께를 바꿀 수 없습니다']);
    case 'miter': return say(['두께가 달라지면 비스듬히 켠 면의 각이 달라집니다']);
    default: return say(['지은 모양을 부품으로 다시 읽지 못했습니다']);
  }
}
/** 지었지만 살필 것 */
export function noteTexts(r: SizeReport, { part, iron, len }: SizeWords): Mixed[] {
  const list = (l: readonly number[]): ReturnType<typeof F> => put(joinMixed([...new Map(l.map((i) => [mixText(part(i)), part(i)])).values()], ', '));
  return [
    ...r.short.map(({ own, axis, by }): Mixed => joinMixed([iron(own), [NAME[axis]], [by > 0 ? `철물은 늘리지 않아 ${len(by)} 모자랍니다` : `철물은 줄이지 않아 ${len(-by)} 남습니다`]])),
    ...(r.flips.length ? [mix`긴 쪽이 바뀐 부품: ${list(r.flips)}. 결이 돌아가지 않게 짧은 쪽을 결에 맞춰 앉힙니다. 「원판에 앉히기」의 「부품마다 90° 돌리기」에서 바꿀 수 있습니다.`] : []),
    ...r.opened.map(({ i, axis, by }): Mixed => mix`${put(part(i))}: 따낸 자리가 판과 함께 달라졌습니다(${put([NAME[axis]])} ${len(Math.abs(by))}). 그대로 두려면 「구멍과 홈이 지키는 자리」에서 그 두 끝을 「가운데를 지킴」으로 고르세요.`),
    ...r.perched.flatMap(({ i, by, at, done }): Mixed[] => (done ? [] : [at === undefined ? mix`${put(part(i))}: 얹은 다보 구멍과 ${len(Math.abs(by))} 어긋나게 됩니다. 구멍의 줄마다 어긋난 만큼이 달라 저절로 맞출 수 없습니다. 「칸마다 직접」으로 칸의 너비를 고쳐 맞추세요.` : mix`${put(part(i))}: 얹은 다보 구멍과 ${len(Math.abs(by))} 어긋나게 됩니다. 아래에서 가까운 구멍에 맞출 수 있습니다.`])),
    ...r.parted.map(({ i, n }): Mixed => mix`${put(part(i))}: 한 줄에 놓인 같은 구멍 ${fmtCount(n)}개의 간격이 달라졌습니다. 레일처럼 함께 뚫는 구멍이면 「철물 구멍의 틀」에 기억한 뒤 다시 지으세요.`),
    ...(['holes', 'apart', 'bite'] as const).flatMap((why): Mixed[] => {
      const l = r.worse.filter((x) => x.why === why);
      if (!l.length) return [];
      const [n, where] = [fmtCount(l.length), F(`${l.slice(0, 6).map((x) => `${mixText(part(x.a))} ↔ ${mixText(part(x.b))}`).join(', ')}${l.length > 6 ? ' …' : ''}`)];
      return [why === 'holes' ? mix`구멍이 서로 맞지 않게 된 자리 ${n}곳: ${where}` : why === 'apart' ? mix`떨어지게 된 자리 ${n}곳: ${where}` : mix`서로 파고들게 된 자리 ${n}곳: ${where}`];
    }),
    ...(r.off.length ? [mix`판이나 각재가 아니라 늘리지 않은 것 ${fmtCount(r.off.length)}개`] : []),
  ];
}
