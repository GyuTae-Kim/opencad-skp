/**
 * 307차 — 파일 글자 인코딩 견딤(재발 막기).
 * SketchUp 2020 이하 CString의 좁은 글(길이 앞에 0xFF 0xFFFE가 없는 글)은 latin-1로만 읽었다. 한국어 Windows(시스템 코드 페이지 CP949)에서
 * 쓴 좁은 글은 「°Å½Ç ¼ö³³Àå」 꼴로 깨져 모델 트리·태그 목록·장면 탭·재질 목록·정보 탭·속성·찾기에 그대로 나왔다.
 * 고침(src/mfcstream.ts narrowKorean): 0x80 이상 바이트가 모두 KS X 1001 짝이고 한글 음절이 하나 이상이며 euc-kr fatal로 풀릴 때만 CP949,
 * 아니면 latin-1 그대로 — 서유럽(CP1252) 이름·Shift-JIS·GB2312·Big5·ASCII·UTF-16 글은 결과가 바뀌지 않는다.
 * 표본 바이트는 iconv로 뽑아 바이트 배열로 적었고, 시험 안에서 TextDecoder로 다시 대조한다(표본 자체 검사).
 * 합성 모형: 시험용 MFC 쓰개(tests/mfcwrite.ts)가 쓴 UTF-16 CString을 좁은 CString으로 바꿔 끼운다 — MFC 흐름에는 기록 길이가 없어 바꿔 끼워도
 * 뒤가 그대로 읽힌다(같은 모형의 UTF-16 파일과 견줌).
 */
import { describe, expect, it } from 'vitest';
import { createDoc } from '../../src/app/doc';
import { searchTree } from '../../src/app/search';
import { nodeDefinition, nodeName } from '../../src/app/tree';
import { readSkpHeader } from '../../src/header';
import { skpToScene } from '../../src/index';
import { readMfcModel } from '../../src/mfcmodel';
import { MfcStream } from '../../src/mfcstream';
import { mfcFile, move13, mv, squareEntities, type MfcSpec } from '../mfcwrite';

const hex = (h: string): number[] => (h.match(/../g) ?? []).map((x) => parseInt(x, 16));
const latin1 = (b: readonly number[]): string => String.fromCharCode(...b);
const codes = (s: string): number[] => [...s].map((c) => c.charCodeAt(0));
const decodeAs = (label: string, b: readonly number[]): string => new TextDecoder(label, { fatal: true }).decode(new Uint8Array(b));
/** 좁은 CString: 길이(u8) + 바이트 */
const narrowCs = (b: readonly number[]): number[] => [b.length, ...b];
/** 넓은 CString: FF FE FF + 길이 + UTF-16LE */
const wideCs = (s: string): number[] => {
  const out = [0xff, 0xfe, 0xff, s.length];
  for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i) & 0xff, s.charCodeAt(i) >> 8);
  return out;
};

/** 표본(iconv로 뽑은 바이트) — want: 'text'면 원래 글로, 'latin1'이면 지금처럼 latin-1 그대로 */
interface Sample {
  label: string;
  /** 표본 자체 검사에 쓰는 TextDecoder 이름(ASCII는 없음) */
  enc?: string;
  text: string;
  bytes: number[];
  want: 'text' | 'latin1';
}
const SAMPLES: Sample[] = [
  { label: 'CP949 거실 수납장', enc: 'euc-kr', text: '거실 수납장', bytes: hex('b0c5bdc720bcf6b3b3c0e5'), want: 'text' },
  { label: 'CP949 한 음절', enc: 'euc-kr', text: '문', bytes: hex('b9ae'), want: 'text' },
  { label: 'CP949 자모·곱하기 기호', enc: 'euc-kr', text: 'ㄱ자 선반 1800×600', bytes: hex('a4a1c0da20bcb1b9dd2031383030a1bf363030'), want: 'text' },
  { label: 'CP949 앞 ASCII', enc: 'euc-kr', text: 'W600 서랍 셋', bytes: [...codes('W600 '), ...hex('bcadb6f820bcc2')], want: 'text' },
  { label: 'Shift-JIS 収納棚', enc: 'shift_jis', text: '収納棚', bytes: hex('8efb945b9249'), want: 'latin1' },
  { label: 'GB2312 收纳柜', enc: 'gbk', text: '收纳柜', bytes: hex('cad5c4c9b9f1'), want: 'latin1' },
  { label: 'Big5 收納櫃', enc: 'big5', text: '收納櫃', bytes: hex('a6acafc7c264'), want: 'latin1' },
  { label: 'CP1252 Küche Möbel', enc: 'windows-1252', text: 'Küche Möbel', bytes: hex('4bfc636865204df662656c'), want: 'text' },
  { label: 'CP1252 Größe', enc: 'windows-1252', text: 'Größe', bytes: codes('Größe'), want: 'text' },
  { label: 'CP1252 Ägypten Tür', enc: 'windows-1252', text: 'Ägypten Tür', bytes: codes('Ägypten Tür'), want: 'text' },
  { label: 'CP1252 Señor Café', enc: 'windows-1252', text: 'Señor Café', bytes: codes('Señor Café'), want: 'text' },
  { label: 'CP1252 Øresund À la carte', enc: 'windows-1252', text: 'Øresund À la carte', bytes: codes('Øresund À la carte'), want: 'text' },
  { label: 'CP1252 25°C Éclair', enc: 'windows-1252', text: '25°C Éclair', bytes: codes('25°C Éclair'), want: 'text' },
  { label: 'CP1252 Crème brûlée · Maß ½', enc: 'windows-1252', text: 'Crème brûlée · Maß ½', bytes: codes('Crème brûlée · Maß ½'), want: 'text' },
  // 0x96(–)은 latin-1로 C1 제어 글자 — 지금과 같게(표 21: 바꾸면 지금 결과가 바뀜)
  { label: 'CP1252 0x96 줄표', enc: 'windows-1252', text: 'Design – Küche', bytes: [...codes('Design '), 0x96, ...codes(' Küche')], want: 'latin1' },
  { label: 'ASCII', text: 'Cabinet_01 (W=600)', bytes: codes('Cabinet_01 (W=600)'), want: 'text' },
];

describe('(가)(마) CString 좁은 글 표본 — 풀린 이름 표', () => {
  it('표본 자체 검사: 바이트가 그 인코딩으로 원래 글이 된다', () => {
    const bad = SAMPLES.filter((s) => s.enc && decodeAs(s.enc, s.bytes) !== s.text).map((s) => s.label);
    expect(bad, '표본 바이트가 틀림').toEqual([]);
  });

  it('한국어 Windows(CP949) 좁은 글은 한국어로, 서유럽·일본어·중국어·ASCII 좁은 글과 UTF-16 글은 지금과 같게', () => {
    const rows: string[] = [];
    const bad: string[] = [];
    const check = (label: string, cs: number[], want: string): void => {
      // 뒤에 표지 바이트 하나를 두어 읽은 바이트 수(자리)가 같은지도 본다
      const s = new MfcStream(new Uint8Array([...cs, 0x2a]), 0, 10);
      const got = s.cstr();
      rows.push(`${label} → ${got}`);
      if (got !== want) bad.push(`${label}: 기대 ${JSON.stringify(want)} · 받음 ${JSON.stringify(got)}`);
      if (s.pos !== cs.length) bad.push(`${label}: 읽은 바이트 ${s.pos} ≠ ${cs.length}`);
    };
    for (const smp of SAMPLES) check(`좁은 ${smp.label}`, narrowCs(smp.bytes), smp.want === 'text' ? smp.text : latin1(smp.bytes));
    // (마) UTF-16 글은 같은 길
    for (const t of ['거실 수납장', 'Küche Möbel', '収納棚', 'abc']) check(`UTF-16 ${t}`, wideCs(t), t);
    // (마) ASCII 좁은 글은 바이트 하나 다르지 않게(latin-1과 같음)
    for (const t of ['End-Of-Version-Map', 'CSketchUpModel', 'UnitsOptions', 'Layer0', '']) check(`ASCII ${t || '(빈 글)'}`, narrowCs(codes(t)), latin1(codes(t)));
    // 남는 오판 틈은 표에만 적는다(°± 같은 두 바이트) — 시험으로 고정하지 않음
    expect(bad, `어긴 것 ${bad.length}개 — 풀린 이름 표:\n${rows.join('\n')}`).toEqual([]);
  });
});

/** 같은 모형을 이름 글자만 바꿔 쓴다 */
interface Names {
  model: string;
  desc: string;
  mat: string;
  tag: string;
  def: string;
  defDesc: string;
  inst: string;
  text: string;
  dict: string;
  key: string;
  val: string;
  page: string;
  pageDesc: string;
}
const KO: Names = {
  model: '거실 모형',
  desc: '모형 설명',
  mat: '원목 무늬',
  tag: '가구 태그',
  def: '거실 수납장',
  defDesc: '서랍 셋',
  inst: '문짝',
  text: '치수 메모',
  dict: '정보',
  key: '메모',
  val: '단면 가',
  page: '거실 장면',
  pageDesc: '서랍 셋',
};
/** KO 이름의 CP949 바이트(iconv) */
const KO_BYTES: Record<string, string> = {
  '거실 모형': 'b0c5bdc720b8f0c7fc',
  '모형 설명': 'b8f0c7fc20bcb3b8ed',
  '원목 무늬': 'bff8b8f120b9abb4cc',
  '가구 태그': 'b0a1b1b820c5c2b1d7',
  '거실 수납장': 'b0c5bdc720bcf6b3b3c0e5',
  '서랍 셋': 'bcadb6f820bcc2',
  문짝: 'b9aec2a6',
  '치수 메모': 'c4a1bcf620b8deb8f0',
  정보: 'c1a4bab8',
  메모: 'b8deb8f0',
  '단면 가': 'b4dcb8e920b0a1',
  '거실 장면': 'b0c5bdc720c0e5b8e9',
};
const DE: Names = {
  model: 'Küche Möbel',
  desc: 'À la carte',
  mat: 'Señor Café',
  tag: 'Größe',
  def: 'Ägypten Tür',
  defDesc: 'Crème brûlée',
  inst: 'Tür',
  text: '25°C Éclair',
  dict: 'Øresund',
  key: 'Maß',
  val: 'Möbel ½',
  page: 'Küche',
  pageDesc: 'Crème brûlée',
};
const JA: Names = { ...DE, def: '収納棚' };
const JA_BYTES: Record<string, string> = { 収納棚: '8efb945b9249' };

/** SketchUp 6 파일은 머리에 모형 속성(ModelProperties Name)이 없다 */
const swapNames = (n: Names, schemas: 'v6' | 'v15', skip: readonly string[] = []): string[] =>
  allNames(n).filter((t) => !skip.includes(t) && !(schemas === 'v6' && t === n.model && !Object.entries(n).some(([k, v]) => k !== 'model' && v === t)));

function spec(n: Names, schemas: 'v6' | 'v15'): MfcSpec {
  const sq = squareEntities();
  return {
    schemas,
    ...(schemas === 'v6' ? {} : { name: n.model }),
    description: n.desc,
    materials: [{ name: n.mat, color: [200, 150, 100] }],
    layers: [{ name: 'Layer0' }, { name: n.tag, hidden: true, color: [10, 20, 30] }],
    definitions: [{ name: n.def, description: n.defDesc, entities: squareEntities() }],
    root: squareEntities({
      faces: [{ ...sq.faces![0]!, front: 0 }],
      instances: [{ def: 0, xform: move13(20, 0, 0), name: n.inst, layer: 1 }],
      texts: [{ text: n.text, leader: 2, at: { vertex: 0 }, leaderVec: [0, 0, 5] }],
    }),
    rootAttrs: [[n.dict, [[n.key, mv.str(n.val)]]]],
    pages: [{ name: n.page, description: n.pageDesc, flags: 0x21, camera: { eye: [10, 0, 0], target: [0, 0, 0], up: [0, 0, 1], fov: 40 }, layers: [1] }],
  };
}

/** UTF-16 CString(FF FE FF 길이 + UTF-16LE)을 좁은 CString(길이 + 바이트)으로 모두 바꿔 끼운다. 한 번도 없던 이름은 missing */
function narrowed(file: Uint8Array, swaps: [string, number[]][]): { bytes: Uint8Array; missing: string[] } {
  let b = Array.from(file);
  const missing: string[] = [];
  for (const [text, raw] of swaps) {
    const pat = wideCs(text);
    const out: number[] = [];
    let hits = 0;
    for (let i = 0; i < b.length; ) {
      if (pat.every((v, k) => b[i + k] === v)) {
        out.push(...narrowCs(raw));
        i += pat.length;
        hits++;
      } else out.push(b[i++]!);
    }
    if (!hits) missing.push(text);
    b = out;
  }
  return { bytes: new Uint8Array(b), missing };
}

const allNames = (n: Names): string[] => [...new Set(Object.values(n))].filter((t) => /[^\x00-\x7f]/.test(t));

/** 화면에 나오는 이름들(모형 읽기 결과) */
function names(bytes: Uint8Array): Record<string, unknown> {
  const { model, materials } = readMfcModel(bytes, readSkpHeader(bytes)!);
  return {
    모형이름: model.name,
    설명: model.description,
    재질: [...materials.values()].map((m) => m.name),
    태그: (model.tags ?? []).map((t) => t.name),
    정의: [...model.definitions.values()].map((d) => [d.name, d.description ?? '']),
    인스턴스: model.root.instances.map((i) => i.name ?? ''),
    글: (model.root.texts ?? []).map((t) => t.text),
    속성: model.root.attrs,
    장면: (model.pages ?? []).map((p) => [p.name, p.description]),
  };
}

/** 해석 결과의 꼴: 글(값·이름 열쇠)을 지우고 수·차례만 — 형상·변환·태그 보이기·장면 카메라 */
function shape(v: unknown): unknown {
  if (typeof v === 'string') return '·';
  if (v === null || typeof v !== 'object') return v;
  if (ArrayBuffer.isView(v)) return Array.from(v as unknown as ArrayLike<number>);
  if (v instanceof Map) return [...v].map(shape);
  if (v instanceof Set) return [...v].map(shape);
  if (Array.isArray(v)) return v.map(shape);
  return Object.entries(v).map(([k, x]) => [/[^\x00-\x7f]/.test(k) ? '·' : k, shape(x)]);
}
const sceneJson = (bytes: Uint8Array): string =>
  JSON.stringify(skpToScene(bytes, { name: '거실', outline: true }), (_k, x: unknown) => (ArrayBuffer.isView(x) ? Array.from(x as unknown as ArrayLike<number>) : x instanceof Map ? [...x] : x instanceof Set ? [...x] : x));

describe('(가)(나) 합성 모형 — 옛 판 좁은 글 파일과 같은 모형의 UTF-16 파일', () => {
  for (const schemas of ['v6', 'v15'] as const) {
    it(`SketchUp ${schemas === 'v6' ? '6' : '2015'}: 한국어 Windows 좁은 글(CP949) 이름이 모델 트리·태그·장면·재질·정보·속성에 한국어로, 해석은 인코딩과 상관없이 같다`, () => {
      const wide = mfcFile(spec(KO, schemas));
      const { bytes, missing } = narrowed(
        wide,
        swapNames(KO, schemas).map((t) => [t, hex(KO_BYTES[t]!)]),
      );
      expect(missing, '바꿔 끼울 이름이 파일에 없음(시험 틀)').toEqual([]);
      expect(bytes.length).toBeLessThan(wide.length);
      const bad: string[] = [];
      const a = names(bytes);
      const b = names(wide);
      for (const k of Object.keys(b)) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) bad.push(`(가) ${k}: 좁은 글 ${JSON.stringify(a[k])} · UTF-16 ${JSON.stringify(b[k])}`);
      // (나) 형상·변환·태그 보이기·장면 카메라는 글자와 상관없이 같다(글을 지운 꼴)
      if (JSON.stringify(shape(skpToScene(bytes, { outline: true }))) !== JSON.stringify(shape(skpToScene(wide, { outline: true })))) bad.push('(나) 해석 결과의 꼴이 다름');
      // 고친 뒤에는 장면 전체(이름까지)가 UTF-16 파일과 같다
      if (sceneJson(bytes) !== sceneJson(wide)) bad.push('(가) 장면 전체(이름 포함)가 UTF-16 파일과 다름');
      expect(bad, `어긴 것 ${bad.length}개:\n${bad.join('\n')}`).toEqual([]);
    });
  }

  it('오판 견줌: 서유럽(CP1252) 좁은 글 이름은 지금처럼(UTF-16 파일과 같게), Shift-JIS 좁은 글은 한국어로 잘못 풀지 않고 latin-1 그대로', () => {
    const bad: string[] = [];
    const deWide = mfcFile(spec(DE, 'v15'));
    const de = narrowed(
      deWide,
      allNames(DE).map((t) => [t, codes(t)]),
    );
    expect(de.missing).toEqual([]);
    const a = names(de.bytes);
    const b = names(deWide);
    for (const k of Object.keys(b)) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) bad.push(`서유럽 ${k}: 좁은 글 ${JSON.stringify(a[k])} · UTF-16 ${JSON.stringify(b[k])}`);
    const jaWide = mfcFile(spec(JA, 'v15'));
    const ja = narrowed(jaWide, [
      ['収納棚', hex(JA_BYTES['収納棚']!)],
      ...swapNames(JA, 'v15', ['収納棚']).map((t): [string, number[]] => [t, codes(t)]),
    ]);
    expect(ja.missing).toEqual([]);
    const def = (names(ja.bytes)['정의'] as string[][])[0]![0];
    if (def !== latin1(hex(JA_BYTES['収納棚']!))) bad.push(`Shift-JIS 정의 이름: ${JSON.stringify(def)}(latin-1 그대로여야 함)`);
    expect(bad, `어긴 것 ${bad.length}개:\n${bad.join('\n')}`).toEqual([]);
  });
});

describe('(다) 찾기 칸·모델 트리 — 고친 이름으로 찾는다', () => {
  it('좁은 글(CP949) 파일에서 「수납」·「문짝」·「가구 태그」로 찾고, 트리 이름·재질 목록이 한국어', () => {
    const { bytes } = narrowed(
      mfcFile(spec(KO, 'v15')),
      allNames(KO).map((t) => [t, hex(KO_BYTES[t]!)]),
    );
    const d = createDoc('거실.skp', bytes.length, { scene: skpToScene(bytes, { name: '거실', outline: true }), ms: 1 });
    const t = d.tree;
    const bad: string[] = [];
    if (!t) bad.push('모델 트리 없음');
    else {
      const rows = (q: string): string[] => searchTree(t, q).nodes.map((n) => `${nodeName(t, n)} | ${nodeDefinition(t, n)}`);
      if (!rows('수납').some((r) => r.includes('거실 수납장'))) bad.push(`「수납」 찾기: ${JSON.stringify(rows('수납'))}`);
      if (!rows('문짝').some((r) => r.startsWith('문짝'))) bad.push(`「문짝」 찾기: ${JSON.stringify(rows('문짝'))}`);
      if (!searchTree(t, '가구 태그').total) bad.push('「가구 태그」(태그) 찾기 0');
    }
    const mats = d.materials.map((m) => m.name);
    if (!mats.includes('원목 무늬')) bad.push(`재질 목록: ${JSON.stringify(mats)}`);
    expect(bad, `어긴 것 ${bad.length}개:\n${bad.join('\n')}`).toEqual([]);
  });
});
