/**
 * 558차: 컴포넌트 목록 CSV(구성 탭 「CSV 받기」 — 누를 때 받는 조각). 줄은 parts.ts partRows. 559차: 재질 목록 CSV(재질마다 앞면·뒷면의 면 수와 넓이)도.
 *
 * - 글 앞 BOM: 엑셀이 UTF-8을 알아보고 한글을 깨뜨리지 않게. 줄 끝 CRLF, 글 칸은 모두 큰따옴표로 싸고 안의 큰따옴표는 두 번(RFC 4180 꼴)
 * - 파일이 적은 이름이 수식으로 읽히지 않게(OWASP CSV Injection): `=`·`+`·`-`·`@`(전각 포함)나 탭·줄 바꿈으로 시작하는 글 칸은 앞에 작은따옴표를 둔다
 * - 크기는 모형 단위의 수만(단위는 따로 한 칸 — 표 계산에서 더하고 견줄 수 있게). 화면 언어가 소수점으로 쉼표를 쓰면(독일어) 엑셀 관례대로 칸은 `;`로 나눈다
 */
import type { SkpDoc } from './doc';
import { safeFileStem } from './exportimage';
import { downloadBlob } from './exporter';
import { isAppName } from './filetext';
import { uiText } from './i18n';
import type { PartRow } from './parts';
import type { SkpMaterialStat } from '../scene';
import { mmPerSceneUnit, plainUnit, usesDecimalComma } from './units';

/** 수식으로 읽힐 글머리(빈칸 뒤 포함) */
const FORMULA = /^(?:\s*[=+\-@＝＋－＠]|[\t\r\n])/;
/** 599차: 표 프로그램에 붙여 넣는 글(orderview.ts)도 같은 것으로 막는다 */
export const guarded = (s: string): string => (FORMULA.test(s) ? `'${s}` : s);
export const text = (s: string): string => `"${guarded(s).replace(/"/g, '""')}"`;
/** 앱이 붙인 이름(「재질 3」 등)만 화면 언어로 */
const named = (s: string): string => (isAppName(s) ? uiText(s) : s);

/** 수 → 글: 소수 digits자리까지, 끝 0 없이, 화면 언어의 소수점 */
export const num = (v: number, digits: number, comma: boolean): string => {
  const s = String(Number(v.toFixed(digits)));
  return comma ? s.replace('.', ',') : s;
};
/** 머리 줄과 줄들 → 파일 글. raw(596차): 이미 옮겼거나 파일의 이름이 든 머리 */
export const table = (head: readonly (string | { raw: string })[], lines: readonly string[][], comma: boolean): string =>
  '\ufeff' + [head.map((s) => text(typeof s === 'string' ? uiText(s) : s.raw)), ...lines].map((c) => c.join(comma ? ';' : ',') + '\r\n').join('');

export function partsCsv(d: Pick<SkpDoc, 'units'>, rows: readonly PartRow[], lang: string): string {
  const comma = usesDecimalComma(lang);
  const { per, name: unit } = plainUnit(d.units);
  const digits = Math.ceil(3 + Math.log10(per));
  const len = (mm: number): string => num(mm / per, digits, comma);
  const lines = rows.map((r) => [
    text(r.name),
    String(r.count),
    String(r.total),
    ...(r.mm ? r.mm.map(len) : ['', '', '']),
    r.mm ? text(unit) : '',
    text(named(r.tag)),
    text((r.materials ?? []).map(named).join(' / ')),
    text([r.hidden ? '숨김' : '', r.loose ? '크기는 어림' : ''].filter(Boolean).map(uiText).join(' · ')),
  ]);
  return table(['정의', '개수', '정의 전체 개수', '가로(X)', '세로(Y)', '높이(Z)', '단위', '태그', '재질', '비고'], lines, comma);
}

/**
 * 559차: 재질 목록 CSV — 재질 탭의 줄 차례대로 앞면·뒷면의 면 수와 넓이(모형 단위의 제곱). 세는 면은 재질 탭과 같다: 그린 면(숨긴 면은 빼고 꺼 둔 태그는 넣음),
 * 물려받은 재질과 놓인 배율까지. 다만 뒷면은 앞면에도 같은 재질을 칠한 면까지 센다 — 재질 탭의 「뒷면 n」은 뒷면에만 칠한 면(519차)이라, 앞뒤에 칠할 양을 알 수 없다.
 * 칠하지 않은 면(「기본 재질」)의 뒷면은 재질이 아니라 비운다
 */
export function materialsCsv(d: Pick<SkpDoc, 'units' | 'materials' | 'scene'>, lang: string): string {
  const comma = usesDecimalComma(lang);
  const { per, name: unit } = plainUnit(d.units);
  const k = (mmPerSceneUnit(d.scene.units) / per) ** 2;
  const digits = Math.ceil(2 + 2 * Math.log10(per));
  const area = (v: number | null): string => (v === null ? '' : num(v * k, digits, comma));
  const stats = new Map(((d.scene.meta?.materialStats ?? []) as SkpMaterialStat[]).map((s) => [s.name, s]));
  const lines = d.materials.map((m) => {
    const sides = stats.get(m.name)?.sides;
    const back = m.folder === null && isAppName(m.name) ? ['', ''] : [String(sides?.back ?? 0), area(sides?.backArea ?? 0)];
    return [text(named(m.name)), String(m.faces ?? ''), area(sides?.frontArea ?? m.area), ...back, text(`${unit}²`)];
  });
  return table(['재질', '앞면 수', '앞면 넓이', '뒷면 수', '뒷면 넓이', '단위'], lines, comma);
}

export const nameOf = (docName: string, tail: string): string => safeFileStem(docName.replace(/\.[^./\\]+$/, ''), tail) + tail;
export const partsName = (docName: string): string => nameOf(docName, '-components.csv');
export const materialsName = (docName: string): string => nameOf(docName, '-materials.csv');

export const save = (csv: string, name: string): void => downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), name);
export const savePartsCsv = (d: SkpDoc, rows: readonly PartRow[]): void => save(partsCsv(d, rows, document.documentElement.lang), partsName(d.name));
export const saveMaterialsCsv = (d: SkpDoc): void => save(materialsCsv(d, document.documentElement.lang), materialsName(d.name));
