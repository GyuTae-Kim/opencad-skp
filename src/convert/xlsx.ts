/**
 * 599차: 표 → XLSX(DOM 없음 — 공개된 명세 ECMA-376의 SpreadsheetML만 보고 직접 적는다). 재단 의뢰표(app/orderview.ts)가 쓴다
 *
 * - 넣는 것은 꼭 있어야 하는 것뿐이다: 내용의 갈래([Content_Types].xml), 관계 둘, 통합 문서(workbook.xml), 시트마다 하나. 꾸밈(styles.xml)은 두지 않고 칸의 너비만 글에 맞춘다
 * - 수는 수로(<v>), 글은 글로(t="inlineStr"의 <is><t>) 적는다. 글 칸은 식(<f>)이 아니므로 「=」로 시작하는 이름도 글 그대로다. 앞뒤의 빈칸과 줄 바꿈이 남게 xml:space="preserve"를 단다
 * - XML에 둘 수 없는 글자는 명세의 꼴(_xHHHH_)로, 짝이 없는 대리 글자는 U+FFFD로. 이름에 그 꼴이 그대로 들었으면 밑줄을 _x005F_로 적어 다른 글자로 읽히지 않게 한다
 * - 시트의 이름은 31자까지이고 \ / ? * : [ ] 를 쓸 수 없으며 앞뒤에 작은따옴표를 둘 수 없다. 대소문자만 다른 이름도 같은 이름이다. 겹치면 끝에 차례를 붙인다
 */
import { buildZip } from './zip';

export type XlsxCell = string | number;
export interface XlsxSheet {
  name: string;
  /** 줄마다의 칸. 빈 글은 비운 칸이다 */
  rows: readonly (readonly XlsxCell[])[];
}
export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
/** 시트의 이름과 칸 하나의 글에 둘 수 있는 길이 */
const [NAME, LONG] = [31, 32767];
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACK = 'http://schemas.openxmlformats.org/package/2006';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

const code = (c: string): string => `_x${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}_`;
/** 짝이 없는 대리 글자 */
const whole = (s: string): string => s.replace(/[\ud800-\udbff][\udc00-\udfff]|[\ud800-\udfff]/g, (c) => (c.length > 1 ? c : '\ufffd'));
/** 앞의 n자(대리 글자 쌍을 가르지 않는다) */
const front = (s: string, n: number): string => s.slice(0, n).replace(/[\ud800-\udbff]$/, '');
const tags = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** 칸의 글 → XML. 엑셀의 칸은 32,767자까지다(CSV에는 그대로 다 적는다) */
export const xlsxText = (s: string): string =>
  tags(front(whole(s.replace(/\r\n?/g, '\n')), LONG).replace(/_(?=x[0-9a-fA-F]{4}_)/g, '_x005F_').replace(/[\0-\x08\x0b-\x1f\ufffe\uffff]/g, code));

/** 시트의 이름으로 쓸 수 있게 고치고, 겹치지 않게 한다 */
export function sheetNames(names: readonly string[]): string[] {
  const had = new Set<string>();
  return names.map((raw) => {
    const trim = (s: string): string => s.replace(/^[\s']+|[\s']+$/g, '');
    const name = trim(front(trim(whole(raw).replace(/[\\/?*:[\]]/g, '-').replace(/[\0-\x1f\ufffe\uffff]+/g, ' ')), NAME)) || 'Sheet';
    let out = name;
    for (let k = 2; had.has(out.toLowerCase()) || out.toLowerCase() === 'history'; k++) {
      const tail = ` (${k})`;
      out = trim(front(name, NAME - tail.length)) + tail;
    }
    had.add(out.toLowerCase());
    return out;
  });
}

/** 0 → A, 25 → Z, 26 → AA */
export function columnName(i: number): string {
  let s = '';
  for (let k = i + 1; k > 0; k = Math.floor((k - 1) / 26)) s = String.fromCharCode(65 + ((k - 1) % 26)) + s;
  return s;
}
/** 화면에서 차지하는 너비(글자 수로): 한글과 한자는 두 칸 */
const wide = (v: XlsxCell): number => {
  let [n, most] = [0, 0];
  for (const c of String(v)) {
    n = c === '\n' ? 0 : n + (c.codePointAt(0)! > 0x10ff ? 2 : 1);
    most = Math.max(most, n);
  }
  return most;
};
function sheetXml({ rows }: XlsxSheet): string {
  const widths: number[] = [];
  const body: string[] = [];
  rows.forEach((row, y) => {
    const cells: string[] = [];
    row.forEach((v, x) => {
      widths[x] = Math.max(widths[x] ?? 0, wide(v));
      if (v === '') return;
      const at = `${columnName(x)}${y + 1}`;
      cells.push(typeof v === 'number' ? `<c r="${at}"><v>${v}</v></c>` : `<c r="${at}" t="inlineStr"><is><t xml:space="preserve">${xlsxText(v)}</t></is></c>`);
    });
    body.push(`<row r="${y + 1}">${cells.join('')}</row>`);
  });
  const cols = widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.min(60, Math.max(7, w + 2))}" customWidth="1"/>`).join('');
  return `${HEAD}<worksheet xmlns="${MAIN}">${cols ? `<cols>${cols}</cols>` : ''}<sheetData>${body.join('')}</sheetData></worksheet>`;
}

/** 파일마다의 XML. 시트는 하나 넘게 있어야 한다 */
export function xlsxParts(sheets: readonly XlsxSheet[]): { name: string; text: string }[] {
  const names = sheetNames(sheets.map((s) => s.name));
  const type = (part: string, kind: string): string => `<Override PartName="/xl/${part}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${kind}+xml"/>`;
  const rel = (id: number, kind: string, to: string): string => `<Relationship Id="rId${id}" Type="${REL}/${kind}" Target="${to}"/>`;
  const file = (i: number): string => `worksheets/sheet${i + 1}.xml`;
  return [
    { name: '[Content_Types].xml', text: `${HEAD}<Types xmlns="${PACK}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${type('workbook.xml', 'sheet.main')}${sheets.map((_, i) => type(file(i), 'worksheet')).join('')}</Types>` },
    { name: '_rels/.rels', text: `${HEAD}<Relationships xmlns="${PACK}/relationships">${rel(1, 'officeDocument', 'xl/workbook.xml')}</Relationships>` },
    { name: 'xl/workbook.xml', text: `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${names.map((n, i) => `<sheet name="${tags(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', text: `${HEAD}<Relationships xmlns="${PACK}/relationships">${sheets.map((_, i) => rel(i + 1, 'worksheet', file(i))).join('')}</Relationships>` },
    ...sheets.map((s, i) => ({ name: `xl/${file(i)}`, text: sheetXml(s) })),
  ];
}
export async function xlsx(sheets: readonly XlsxSheet[]): Promise<Blob> {
  const enc = new TextEncoder();
  const zip = await buildZip(xlsxParts(sheets).map(({ name, text }) => ({ name, data: enc.encode(text) })));
  return new Blob([zip], { type: XLSX_MIME });
}
