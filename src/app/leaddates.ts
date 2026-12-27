/** 620차: 파일이나 현장마다 적는 날들(공정 시간과 납기 — leadview.ts)의 꼴(DOM 없음). 파일의 것은 keep.ts, 모음의 것은 pool.ts가 적는다. 날은 1970년부터의 번호라 시간대가 들지 않는다 */
/** 파일이나 현장마다의 날(날의 번호) */
export interface LeadDates {
  due?: number;
  ready?: number;
}
export interface KeptLead extends LeadDates {
  /** 시작하는 날. 없으면 오늘 */
  from?: number;
}
/** 1970년부터 이백 년 */
export const isDay = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 73000;
export const packDates = (k: KeptLead): unknown => [k.due ?? 0, k.ready ?? 0, k.from ?? 0];
export function readDates(v: unknown): KeptLead | null {
  const [due, ready, from] = Array.isArray(v) ? (v as unknown[]) : [];
  const day = (x: unknown): number | undefined => (isDay(x) && x > 0 ? x : undefined);
  const [a, b, c] = [day(due), day(ready), day(from)];
  return a || b || c ? { ...(a ? { due: a } : {}), ...(b ? { ready: b } : {}), ...(c ? { from: c } : {}) } : null;
}
/** 말하는 꼴마다의 셈틀: 날이 많은 표에서 하나씩 새로 만들지 않는다 */
const forms = new Map<string, Intl.DateTimeFormat>();
/** 날 → 그 언어의 글 */
export function dayName(day: number, lang: string, how: Intl.DateTimeFormatOptions = { dateStyle: 'full' }): string {
  const key = `${lang} ${JSON.stringify(how)}`;
  let form = forms.get(key);
  if (!form) forms.set(key, (form = new Intl.DateTimeFormat(lang || undefined, { ...how, timeZone: 'UTC' })));
  return form.format(new Date(day * 864e5));
}
