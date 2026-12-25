/**
 * 600차: 업체의 견본 표를 읽어(src/convert/tableread.ts) 머리 글마다 재단 의뢰표의 칸을 맞추는 셈(src/app/orderwords.ts)
 * 답은 손으로 적은 것이다. 지은 엑셀 파일 수백 개와 견준 것은 README가 말한다. 화면은 tests/app/orderview599.test.ts
 */
import { describe, expect, it } from 'vitest';
import { findHead, guess, sampleColumns, settle } from '../../src/app/orderwords';
import { dateText, type Grid, readTable, Unread } from '../../src/convert/tableread';
import { buildZip } from '../../src/convert/zip';

const bytes = (s: string): Uint8Array => new TextEncoder().encode(s);
const zip = async (files: Record<string, string>): Promise<Uint8Array> => new Uint8Array(await (await buildZip(Object.entries(files).map(([name, s]) => ({ name, data: bytes(s) })))).arrayBuffer());
const rate = (g: Grid): number => findHead(g)?.worth ?? 0;
const said = (g: ReturnType<typeof guess>['guess']): string => (!g ? '모름' : 'sure' in g ? g.sure : `? ${g.ask.join(' ')}`);
const read = (b: Uint8Array): string[] => { const g = readTable(b, rate)[0]!; const at = findHead(g); return at ? [`${g.rows[at.row]!.at}${at.two ? ' 두 줄' : ''}`, ...sampleColumns(g, at).map((c) => `${c.head}: ${said(c.guess)}${c.value ? ` (${c.value})` : ''}`)] : []; };

// 관계의 갈래는 주소의 끝만 본다
const REL = 'rel';
/** 다른 프로그램이 적는 버릇을 섞은 엑셀 파일: 접두사, 나눈 글과 후리가나, 빠진 주소, 날짜의 꼴, 합친 칸 */
const BOOK = {
  '_rels/.rels': `<Relationships><Relationship Id="a" Type="${REL}/officeDocument" Target="/xl/workbook.xml"/></Relationships>`,
  'xl/workbook.xml': '<?xml version="1.0"?><!-- <sheet name="x"/> --><x:workbook><x:workbookPr/><x:sheets><x:sheet name="A &amp; B" sheetId="1" r:id="r1"/></x:sheets></x:workbook>',
  'xl/_rels/workbook.xml.rels': `<Relationships><Relationship Target="worksheets/sheet1.xml" Type="${REL}/worksheet" Id="r1"/><Relationship Id="r2" Type="${REL}/sharedStrings" Target="sharedStrings.xml"/><Relationship Id="r3" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
  'xl/styles.xml': '<styleSheet><numFmts><numFmt numFmtId="170" formatCode="yyyy&quot;년&quot;"/><numFmt numFmtId="171" formatCode="0.0&quot;mm&quot;"/></numFmts><cellStyleXfs><xf numFmtId="14"/></cellStyleXfs><cellXfs><xf numFmtId="0"/><xf numFmtId="170"/><xf numFmtId="171"/></cellXfs></styleSheet>',
  'xl/sharedStrings.xml': '<sst><si><t>번호</t></si><si><r><t>엣</t></r><r><rPr><b/></rPr><t>지</t></r><rPh sb="0" eb="1"><t>フリ</t></rPh></si><si><t xml:space="preserve"> 품명_x000A_</t></si></sst>',
  'xl/worksheets/sheet1.xml':
    '<x:worksheet><x:sheetData><x:row r="1"><x:c r="A1" t="inlineStr"><x:is><x:t>한빛 재단 의뢰서</x:t></x:is></x:c><x:c r="D1" s="1"><x:v>46381</x:v></x:c></x:row>' +
    '<x:row r="3"><x:c r="A3" t="s"><x:v>0</x:v></x:c><x:c t="s"><x:v>2</x:v></x:c><x:c r="C3" t="s"><x:v>1</x:v></x:c></x:row>' +
    '<x:row><x:c r="C4" t="str"><x:v>상</x:v></x:c><x:c r="D4" t="inlineStr"><x:is><x:t>하</x:t></x:is></x:c></x:row>' +
    '<x:row r="5"><x:c r="A5"><x:v>1</x:v></x:c><x:c r="C5" s="2"><x:v>1.1000000000000001</x:v></x:c><x:c r="D5" t="b"><x:v>1</x:v></x:c></x:row></x:sheetData>' +
    '<x:mergeCells><x:mergeCell ref="A1:C1"/><x:mergeCell ref="C3:D3"/><x:mergeCell ref="A3:A4"/><x:mergeCell ref="B3:B4"/></x:mergeCells></x:worksheet>',
};

describe('600차: 견본 표 읽기', () => {
  it('엑셀 파일의 공유 문자열과 합친 칸, 날짜를 읽고 두 줄 머리를 잇는다', async () => {
    const b = await zip(BOOK);
    const g = readTable(b, rate)[0]!;
    expect([g.name, g.rows.map((r) => `${r.at}: ${r.cells.join('|')}`)]).toEqual(['A & B', ['0: 한빛 재단 의뢰서|||2026-12-25', '2: 번호|품명|엣지', '3: ||상|하', '4: 1||1.1|TRUE']]);
    expect(read(b)).toEqual(['2 두 줄', '번호: no (1)', '품명: name', '엣지 상: top (1.1)', '엣지 하: low (TRUE)']);
    expect([dateText(1, false), dateText(61, false), dateText(0.5, false), dateText(46381.75, false), dateText(1, true)]).toEqual(['1900-01-01', '1900-03-01', '12:00', '2026-12-25 18:00', '1904-01-02']);
  });
  it('CSV의 나눔표와 글자 표를 가려 읽고, 양옆의 빈 칸은 뺀다. 합친 칸이 없는 두 줄 머리도', () => {
    expect(read(bytes('\ufeff,작성,홍길동,,\r\n,No.;x,"폭, mm",비고,\r\n,1,"3""",,\r\n'))).toEqual(['1', 'No.;x: 모름 (1)', '폭, mm: ? sawWide wide (3")', '비고: note']);
    expect(read(bytes('sep=;\n번호;엣지;;결\n;상;하;\n1;O;;x'))).toEqual(['1 두 줄', '번호: no (1)', '엣지 상: top (O)', '엣지 하: low', '결: grain (x)']);
    // EUC-KR로 적은 「번호,수량」
    expect(read(Uint8Array.of(0xb9, 0xf8, 0xc8, 0xa3, 0x2c, 0xbc, 0xf6, 0xb7, 0xae))).toEqual(['0', '번호: no', '수량: count']);
    expect(read(bytes('가,나\n다,라'))).toEqual([]);
  });
  it('읽지 못하는 파일은 무엇인지 말한다', async () => {
    const why = (b: Uint8Array): string => { try { return `읽음 ${readTable(b, rate).length}`; } catch (e) { return e instanceof Unread ? e.why : `던짐 ${e}`; } };
    const old = [0xd0, 0xcf, 0x11, 0xe0];
    expect([Uint8Array.from(old), Uint8Array.from([...old, ...[...'EncryptedPackage'].flatMap((c) => [c.charCodeAt(0), 0])]), bytes('<!DOCTYPE html>'), bytes('%PDF-1'), bytes(' ,\n'), await zip({ mimetype: 'application/vnd.oasis.opendocument.spreadsheet' }), await zip({ 'xl/workbook.bin': 'x' }), (await zip(BOOK)).slice(0, 900)].map(why)).toEqual([
      '옛 형식의 엑셀 파일(XLS)입니다.', '암호가 걸린 파일입니다.', '표가 아니라 웹 문서입니다.', '표 파일이 아닙니다.', '글이 든 칸이 없습니다.', '오픈도큐먼트 표(ODS)입니다.', '이진 형식의 엑셀 파일(XLSB)입니다.', '파일이 깨져 있어 끝까지 읽지 못했습니다.',
    ]);
  });
});

describe('600차: 머리 글 맞추기', () => {
  it.each([
    ['no', '번호|No.|#|番号|序号|Teil-Nr.'], ['count', '수량(EA)|수 량|QTY.|Stück|枚数|张数'], ['thick', '두께(T)|THK|Stärke|板厚|厚度|판 두께'], ['mat', '자재명|Material|材質|材质'], ['sawLong', '재단길이(mm)|Zuschnittlänge|切断長さ|开料长度|재단치수(길이)'], ['wide', '완성폭|Finished width|仕上がり幅'],
    ['top', '엣지(상)|Top edge|Kante oben|上封边|위쪽 변 엣지'], ['longs', '긴 변 엣지 수'], ['tape', '엣지 재질|Kantenmaterial'], ['grain', '무늬 방향|Faserrichtung|木目方向'],
    // 앱이 정할 수 없는 말
    ['? sawLong long', '길이|L (mm)|Länge|長さ'], ['? sawLong sawWide long wide', '가로(W)|세로|Height|縦'], ['? sawLong sawWide', '재단 가로'], ['? top low', 'L1|Edge L2'], ['? left right', 'W1|단변2'], ['? tape longs shorts top low left right', '엣지|封边'], ['? mat', '색상'], ['? text', '의뢰인|납기일'], ['? unit', '단위'],
    // 아는 말이 섞였어도 다른 뜻
    ['모름', '길이 합계|엣지 두께|가로 × 세로|가로/세로|W×H×T|600|단가|바코드|결제|좌석|재단비|Teller|'],
  ])('%s', (want, l) => {
    expect(l.split('|').filter((s) => said(guess(s).guess) !== want)).toEqual([]);
  });
  it('하나를 고르면 그 때문에 하나만 남은 칸을 따라 정한다. 단위는 괄호에서 읽는다', () => {
    const cols = (s: string) => { const g: Grid = { name: '', rows: [{ at: 0, cells: s.split('|') }], merges: [] }; return sampleColumns(g, { row: 0, two: false }); };
    const after = (s: string, i: number, field: 'sawLong' | 'wide' | 'top' | 'tape'): unknown => { const l = cols(s); const picks = l.map(() => null as Parameters<typeof settle>[1][number]); picks[i] = field; return settle(l, picks, i); };
    expect([after('가로|세로|엣지', 0, 'sawLong'), after('길이|폭', 1, 'wide'), after('L1|L2|W1', 0, 'top'), after('상|하|우|엣지', 0, 'top'), after('엣지|가로', 0, 'tape')]).toEqual([['sawLong', 'sawWide', null], ['long', 'wide'], ['top', 'low', null], ['top', 'low', 'right', null], ['tape', null]]);
    // 길이가 없고 높이가 있는 표의 폭은 어느 쪽인지 모른다
    expect([cols('폭|높이'), cols('길이|폭|높이')].map((l) => l.map((c) => said(c.guess)))).toEqual([['? sawLong sawWide long wide', '? sawLong sawWide long wide'], ['? sawLong long', '? sawWide wide', '? sawLong sawWide long wide']]);
    expect(cols('길이(mm)|폭 [cm]|두께').map((c) => c.unit)).toEqual(['mm', 'cm', null]);
  });
});
