/**
 * 600차: 업체가 준 견본 표(CSV · XLSX)를 읽는다(DOM 없음). 재단 의뢰표(app/ordersample.ts)가 머리 줄을 찾는 데 쓴다. 엑셀 파일은 공개된 명세 ECMA-376의 SpreadsheetML만 보고 직접 읽는다
 *
 * - 칸은 모두 보이는 글로 돌려준다: 공유 문자열(후리가나는 뺀다)과 칸 안의 글, 수, 참 · 거짓, 날짜의 꼴을 단 수(1900년과 1904년에서 세는 것)는 날짜로
 * - 합친 칸(mergeCells)의 글은 왼쪽 위 칸에만 있다. 합친 네모를 함께 돌려주어 부르는 쪽이 펴서 읽는다
 * - 줄과 칸의 주소(r)는 없어도 된다(명세에서 고르는 속성이다 — 앞의 것 다음으로 본다). 이름 앞의 접두사가 무엇이든 읽는다
 * - 비어 있지 않은 줄만 그 번호와 함께 둔다: 백만째 줄에 한 칸이 있는 파일도 한 줄이다
 * - 읽지 못하면 무슨 파일로 보이는지 말한다(Unread)
 * - 일의 양: 파일 글자 수에 비례한다
 */
import { readZipDirectory, readZipItem } from '../zip';

export interface GridRow {
  /** 파일에서 몇째 줄인가(0부터) */
  at: number;
  cells: string[];
}
/** 합친 칸: 왼쪽 · 위 · 오른쪽 · 아래(0부터, 끝까지) */
export type Merge = readonly [x0: number, y0: number, x1: number, y1: number];
export interface Grid {
  name: string;
  rows: GridRow[];
  merges: readonly Merge[];
}
/** 읽지 못했다. why: 화면에 그대로 쓰는 앱 글 */
export class Unread extends Error {
  constructor(readonly why: string) {
    super(why);
  }
}
export const WHY = {
  locked: '암호가 걸린 파일입니다.',
  old: '옛 형식의 엑셀 파일(XLS)입니다.',
  binary: '이진 형식의 엑셀 파일(XLSB)입니다.',
  open: '오픈도큐먼트 표(ODS)입니다.',
  page: '표가 아니라 웹 문서입니다.',
  other: '표 파일이 아닙니다.',
  broken: '파일이 깨져 있어 끝까지 읽지 못했습니다.',
  empty: '글이 든 칸이 없습니다.',
} as const;

// ───────────────────────── XML ─────────────────────────

interface Tag {
  name: string;
  /** 꼬리표 안의 속성 글 */
  attrs: string;
  /** 닫는 꼬리표 */
  end: boolean;
  /** 스스로 닫힘 */
  lone: boolean;
  /** 이 꼬리표 바로 앞의 글 */
  text: string;
}
const plain = (s: string): string =>
  s.includes('&') ? s.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|(amp|lt|gt|quot|apos));/gi, (all, dec: string, hex: string, name: string) => {
    if (name) return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[name.toLowerCase()]!;
    const code = dec ? Number(dec) : parseInt(hex, 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
  }) : s;
/** 꼬리표를 차례로. 주석과 지시문은 건너뛰고 CDATA는 글로 */
export function* tagsOf(xml: string): Generator<Tag> {
  let text = '';
  for (let i = 0; ; ) {
    const at = xml.indexOf('<', i);
    if (at < 0) return;
    text += plain(xml.slice(i, at));
    const skip = (open: string, close: string): number => (xml.startsWith(open, at) ? xml.indexOf(close, at + open.length) + 1 || xml.length + 1 : 0);
    const data = skip('<![CDATA[', ']]>');
    if (data) text += xml.slice(at + 9, data - 1);
    const past = data || skip('<!--', '-->');
    if (past) {
      i = past + 2;
      continue;
    }
    // 따옴표 안의 >는 끝이 아니다
    let to = at + 1;
    for (let quote = ''; to < xml.length; to++) {
      const c = xml[to]!;
      if (quote) quote = c === quote ? '' : quote;
      else if (c === '"' || c === "'") quote = c;
      else if (c === '>') break;
    }
    if (to >= xml.length) return;
    i = to + 1;
    const c = xml[at + 1]!;
    if (c === '?' || c === '!') continue;
    const end = c === '/';
    const lone = xml[to - 1] === '/';
    const body = xml.slice(at + (end ? 2 : 1), lone ? to - 1 : to);
    const cut = body.search(/\s/);
    const name = cut < 0 ? body : body.slice(0, cut);
    yield { name: name.slice(name.indexOf(':') + 1), attrs: cut < 0 ? '' : body.slice(cut), end, lone, text };
    text = '';
  }
}
/** 속성 하나(접두사는 보지 않는다). 없으면 null */
export function attr(attrs: string, name: string): string | null {
  for (const m of attrs.matchAll(/\s([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) if (m[1]!.slice(m[1]!.indexOf(':') + 1) === name) return plain(m[2] ?? m[3] ?? '');
  return null;
}
const list = (xml: string, name: string): string[] => [...tagsOf(xml)].flatMap((t) => (t.name === name && !t.end ? [t.attrs] : []));

// ───────────────────────── 엑셀 파일 ─────────────────────────

const coded = (s: string): string => s.replace(/_x([0-9a-f]{4})_/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
/** 「B12」 → 1, 11. 주소가 아니면 null */
export function cellAt(ref: string | null): [x: number, y: number] | null {
  const m = /^\$?([a-z]{1,3})\$?(\d{1,7})$/i.exec(ref ?? '');
  return m && Number(m[2]) > 0 ? [[...m[1]!.toUpperCase()].reduce((n, c) => 26 * n + c.charCodeAt(0) - 64, 0) - 1, Number(m[2]) - 1] : null;
}
/** 꼴의 글이 날짜나 시각인가: 따옴표와 대괄호 안의 글, 한 글자씩 막은 것을 빼고 본다 */
const isDate = (code: string): boolean => /[ymdhs]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]|[\\_*]./g, '').replace(/general/gi, ''));
/** 명세의 미리 정한 꼴 가운데 날짜와 시각(27 ~ 36과 50 ~ 58은 한국 · 중국 · 일본의 것, 71 ~ 81은 태국의 것) */
const dated = (id: number): boolean => (id >= 14 && id <= 22) || (id >= 27 && id <= 36) || (id >= 45 && id <= 47) || (id >= 50 && id <= 58) || (id >= 71 && id <= 81);
/** 날짜의 수 → 글. 1900년에서 세는 것은 없는 날(1900-02-29)을 센 차례다 */
export function dateText(v: number, from1904: boolean): string {
  const day = Math.floor(v);
  const minutes = Math.round((v - day) * 1440);
  const d = new Date(Date.UTC(1899, 11, 30) + (day + (from1904 ? 1462 : day < 60 ? 1 : 0)) * 86_400_000 + minutes * 60_000);
  if (!Number.isFinite(d.getTime())) return String(v);
  const [date, time] = [d.toISOString().slice(0, 10), d.toISOString().slice(11, 16)];
  return day <= 0 && !from1904 ? time : minutes ? `${date} ${time}` : date;
}
const number = (s: string): string => { const v = Number(s); return s.trim() && Number.isFinite(v) ? String(Number(v.toPrecision(15))) : s; };

function readXlsx(b: Uint8Array): Grid[] {
  const items = (() => { try { return readZipDirectory(b); } catch { throw new Unread(WHY.broken); } })();
  if (!items) throw new Unread(WHY.broken);
  // 이름의 큰 글자와 작은 글자는 가르지 않는다. 역슬래시로 적는 프로그램이 있다
  const tidy = (s: string): string => s.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
  const by = new Map(items.map((x) => [tidy(x.name), x]));
  const text = (name: string): string | null => {
    const x = by.get(tidy(name));
    if (!x) return null;
    const data = readZipItem(b, x);
    return new TextDecoder(data[0] === 0xff && data[1] === 0xfe ? 'utf-16le' : data[0] === 0xfe && data[1] === 0xff ? 'utf-16be' : 'utf-8').decode(data);
  };
  /** 관계: id와 갈래 → 파일. 앞이 /이면 꾸러미의 맨 위부터다 */
  const links = (of: string): { id: string; kind: string; to: string }[] => {
    const cut = of.lastIndexOf('/') + 1;
    const dir = of.slice(0, cut);
    return list(text(`${dir}_rels/${of.slice(cut)}.rels`) ?? '', 'Relationship').map((x) => {
      const to = attr(x, 'Target') ?? '';
      const path: string[] = [];
      for (const s of (to.startsWith('/') ? to : dir + to).split('/')) if (s === '..') path.pop(); else if (s && s !== '.') path.push(s);
      return { id: attr(x, 'Id') ?? '', kind: (attr(x, 'Type') ?? '').split('/').pop()!, to: path.join('/') };
    });
  };
  const book = links('').find((x) => x.kind === 'officeDocument')?.to ?? 'xl/workbook.xml';
  const main = /\.bin$/i.test(book) ? null : text(book);
  if (main === null || !main.includes('workbook')) {
    if (by.has('xl/workbook.bin')) throw new Unread(WHY.binary);
    if (text('mimetype')?.includes('opendocument.spreadsheet')) throw new Unread(WHY.open);
    throw new Unread(WHY.other);
  }
  const own = links(book);
  const part = (kind: string): string => { const to = own.find((x) => x.kind === kind)?.to; return (to && text(to)) || ''; };

  const shared: string[] = [];
  let [now, aside] = ['', false];
  for (const t of tagsOf(part('sharedStrings'))) {
    if (t.name === 'si') {
      if (t.end || t.lone) shared.push(coded(now));
      now = '';
    } else if (t.name === 'rPh') aside = !t.end && !t.lone;
    else if (t.name === 't' && t.end && !aside) now += t.text;
  }
  // 칸의 꼴 번호마다 날짜인가
  const styles = part('styles');
  const codes = new Map(list(styles, 'numFmt').map((x) => [Number(attr(x, 'numFmtId')), isDate(attr(x, 'formatCode') ?? '')]));
  const days: boolean[] = [];
  let inside = false;
  for (const t of tagsOf(styles)) {
    if (t.name === 'cellXfs') inside = !t.end && !t.lone;
    else if (inside && t.name === 'xf' && !t.end) { const id = Number(attr(t.attrs, 'numFmtId')); days.push(codes.get(id) ?? dated(id)); }
  }
  const from1904 = list(main, 'workbookPr').some((x) => /^(?:1|true)$/.test(attr(x, 'date1904') ?? ''));

  return list(main, 'sheet').flatMap((x): Grid[] => {
    const link = own.find((l) => l.id === attr(x, 'id'));
    // 차트만 있는 시트에는 칸이 없다
    if (!link || link.kind !== 'worksheet') return [];
    const xml = text(link.to);
    if (xml === null) return [];
    const rows: GridRow[] = [];
    const merges: Merge[] = [];
    let [y, col, kind, style, value]: [number, number, string, number, string] = [-1, -1, '', 0, ''];
    let cells: string[] = [];
    for (const t of tagsOf(xml)) {
      if (t.name === 'row') {
        if (!t.end) [y, col, cells] = [(Number(attr(t.attrs, 'r')) || y + 2) - 1, -1, []];
        if ((t.end || t.lone) && cells.some(Boolean)) rows.push({ at: y, cells: Array.from(cells, (s) => s ?? '') });
      } else if (t.name === 'c') {
        if (!t.end) {
          col = cellAt(attr(t.attrs, 'r'))?.[0] ?? col + 1;
          [kind, style, value] = [attr(t.attrs, 't') ?? 'n', Number(attr(t.attrs, 's')) || 0, ''];
        }
        if (!t.end || !value) continue;
        const v = Number(value);
        cells[col] = (kind === 's' ? shared[v] ?? '' : kind === 'inlineStr' || kind === 'str' ? coded(value) : kind === 'b' ? (v ? 'TRUE' : 'FALSE') : kind === 'd' ? value.slice(0, 10) : kind === 'n' && days[style] && Number.isFinite(v) ? dateText(v, from1904) : kind === 'n' ? number(value) : value).trim();
      } else if (t.name === 'rPh') aside = !t.end && !t.lone;
      else if (t.end && (t.name === 'v' || (t.name === 't' && !aside))) value += t.text;
      else if (t.name === 'mergeCell' && !t.end) {
        const [a, b] = (attr(t.attrs, 'ref') ?? '').split(':').map(cellAt);
        if (a && b) merges.push([a[0], a[1], b[0], b[1]]);
      }
    }
    return [{ name: attr(x, 'name') ?? '', rows, merges }];
  });
}

// ───────────────────────── CSV ─────────────────────────

/** 나눔표로 나눈 글(RFC 4180: 따옴표로 싼 칸에는 나눔표와 줄 바꿈이 들 수 있고 따옴표는 둘로 적는다) */
export function splitTable(text: string, mark: string): GridRow[] {
  const rows: GridRow[] = [];
  let cells: string[] = [];
  let at = 0;
  const done = (): void => {
    if (cells.some(Boolean)) rows.push({ at, cells });
    cells = [];
    at++;
  };
  for (let i = 0; i <= text.length; ) {
    let cell = '';
    if (text[i] === '"') {
      for (i++; i < text.length; i++) {
        if (text[i] !== '"') cell += text[i];
        else if (text[i + 1] === '"') cell += text[i++];
        else break;
      }
      i++;
    }
    const from = i;
    while (i < text.length && text[i] !== mark && text[i] !== '\n' && text[i] !== '\r') i++;
    cells.push((cell + text.slice(from, i)).trim());
    if (text[i] === mark && i < text.length) { i++; continue; }
    done();
    if (text[i] === '\r' && text[i + 1] === '\n') i++;
    i++;
  }
  return rows;
}
const MARKS = [',', ';', '\t', '|'] as const;
/** 글자 표를 적지 않은 글: UTF-8이 아니면 그 말의 옛 글자 표들로 */
const OLD = ['euc-kr', 'shift_jis', 'gb18030', 'windows-1252'] as const;
function texts(b: Uint8Array): string[] {
  const read = (code: string, strict = true): string[] => { try { return [new TextDecoder(code, { fatal: strict }).decode(b)]; } catch { return []; } };
  if (b[0] === 0xff && b[1] === 0xfe) return read('utf-16le', false);
  if (b[0] === 0xfe && b[1] === 0xff) return read('utf-16be', false);
  const own = read('utf-8');
  return own.length ? own : OLD.flatMap((x) => read(x));
}
/** 글자 표와 나눔표를 알 수 없으므로, 그렇게 읽은 표 가운데 rate가 가장 큰 것(같으면 칸이 많은 것, 앞의 것)을 쓴다 */
function readCsv(b: Uint8Array, rate: (g: Grid) => number): Grid[] {
  if (b.subarray(0, 4096).includes(0) && !(b[0]! >= 0xfe && b[1]! >= 0xfe)) throw new Unread(WHY.other);
  let best: { grid: Grid; key: readonly [number, number] } | null = null;
  for (const raw of texts(b)) {
    if (/^\s*<(?:!doctype html|html|table|\?xml)/i.test(raw)) throw new Unread(WHY.page);
    // 엑셀의 첫 줄 「sep=;」는 나눔표를 말하는 것이지 표의 줄이 아니다
    const told = /^sep=(.)\r?\n/i.exec(raw);
    const body = told ? raw.slice(told[0].length) : raw;
    for (const mark of told ? [told[1]!] : MARKS) {
      const rows = splitTable(body, mark);
      if (told) for (const r of rows) r.at++;
      const grid: Grid = { name: '', rows, merges: [] };
      const key = [rate(grid), rows.slice(0, 50).reduce((n, r) => n + r.cells.filter(Boolean).length - 1, 0)] as const;
      if (!best || key[0] > best.key[0] || (key[0] === best.key[0] && key[1] > best.key[1])) best = { grid, key };
    }
  }
  return best ? [best.grid] : [];
}

const has = (b: Uint8Array, s: string): boolean => {
  const want = [...s].flatMap((c) => [c.charCodeAt(0), 0]);
  outer: for (let i = b.indexOf(want[0]!); i >= 0; i = b.indexOf(want[0]!, i + 1)) {
    for (let k = 1; k < want.length; k++) if (b[i + k] !== want[k]) continue outer;
    return true;
  }
  return false;
};
/** 견본 파일 → 시트들. rate: 표가 그럴듯한 만큼(머리 글로 아는 말의 수). 읽지 못하면 Unread */
export function readTable(b: Uint8Array, rate: (g: Grid) => number): Grid[] {
  let out: Grid[];
  if (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) throw new Unread(has(b, 'EncryptedPackage') ? WHY.locked : WHY.old);
  if (b[0] === 0x50 && b[1] === 0x4b) {
    try {
      out = readXlsx(b);
    } catch (e) {
      throw e instanceof Unread ? e : new Unread(WHY.broken);
    }
  } else if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) throw new Unread(WHY.other);
  else out = readCsv(b, rate);
  out = out.filter((g) => g.rows.length);
  if (!out.length) throw new Unread(WHY.empty);
  return out;
}

/** 합친 칸을 펴서 읽는 칸의 글. own: 그 칸 자신이 합친 네모의 왼쪽 위거나 합치지 않은 칸 */
export function reader(g: Grid): (x: number, y: number) => { text: string; own: boolean } {
  const rows = new Map(g.rows.map((r) => [r.at, r.cells]));
  const cover = new Map<string, Merge>();
  // 넓게 합친 칸(온 줄을 합친 제목)도 줄의 너비까지만 편다
  const wide = widthOf(g);
  for (const m of g.merges) for (let y = m[1]; y <= Math.min(m[3], m[1] + 50); y++) for (let x = m[0]; x <= Math.min(m[2], wide - 1); x++) cover.set(`${x},${y}`, m);
  return (x, y) => {
    const m = cover.get(`${x},${y}`);
    return { text: rows.get(m ? m[1] : y)?.[m ? m[0] : x] ?? '', own: !m || (m[0] === x && m[1] === y) };
  };
}
export const widthOf = (g: Grid): number => g.rows.reduce((n, r) => Math.max(n, r.cells.length), 0);
