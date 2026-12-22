/**
 * 558차: 컴포넌트 목록 CSV(구성 탭 「CSV 받기」 — 누를 때 받는 조각). 줄은 parts.ts partRows.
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
import { plainUnit, usesDecimalComma } from './units';

/** 수식으로 읽힐 글머리(빈칸 뒤 포함) */
const FORMULA = /^(?:\s*[=+\-@＝＋－＠]|[\t\r\n])/;
const text = (s: string): string => `"${FORMULA.test(s) ? "'" : ''}${s.replace(/"/g, '""')}"`;
/** 앱이 붙인 이름(「재질 3」 등)만 화면 언어로 */
const named = (s: string): string => (isAppName(s) ? uiText(s) : s);

export function partsCsv(d: Pick<SkpDoc, 'units'>, rows: readonly PartRow[], lang: string): string {
  const comma = usesDecimalComma(lang);
  const { per, name: unit } = plainUnit(d.units);
  const digits = Math.ceil(3 + Math.log10(per));
  const num = (mm: number): string => {
    const s = String(Number((mm / per).toFixed(digits)));
    return comma ? s.replace('.', ',') : s;
  };
  const head = ['정의', '개수', '정의 전체 개수', '가로(X)', '세로(Y)', '높이(Z)', '단위', '태그', '재질', '비고'].map((s) => text(uiText(s)));
  const lines = rows.map((r) => [
    text(r.name),
    String(r.count),
    String(r.total),
    ...(r.mm ? r.mm.map(num) : ['', '', '']),
    r.mm ? text(unit) : '',
    text(named(r.tag)),
    text((r.materials ?? []).map(named).join(' / ')),
    text([r.hidden ? '숨김' : '', r.loose ? '크기는 어림' : ''].filter(Boolean).map(uiText).join(' · ')),
  ]);
  return '\ufeff' + [head, ...lines].map((c) => c.join(comma ? ';' : ',') + '\r\n').join('');
}

export const partsName = (docName: string): string => safeFileStem(docName.replace(/\.[^./\\]+$/, ''), '-components.csv') + '-components.csv';

export function savePartsCsv(d: SkpDoc, rows: readonly PartRow[]): void {
  downloadBlob(new Blob([partsCsv(d, rows, document.documentElement.lang)], { type: 'text/csv;charset=utf-8' }), partsName(d.name));
}
