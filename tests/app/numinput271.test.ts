// @vitest-environment jsdom
/**
 * 271차: 숫자 입력 견딤 감사 — 사용자가 치거나 붙여 넣는 숫자(측정값 칸의 길이·각도 — units.ts parseLength·parseAngle, 범위 막대는 브라우저가 수로 준다).
 * 기준: (가) 잘못 읽어 엉뚱한 값으로 넣지 않는다 — 읽지 못하면 거절하고 이미 있는 「읽지 못했습니다」 글(받는 꼴의 예시)로 알린다,
 * (나) 거절한 뒤 앞 값·장면이 그대로이고 칸에서 다시 칠 수 있으며 거절 안내가 화면 읽기에 닿는다(aria-invalid·role=status),
 * (다) 같은 글은 화면 언어(다섯)마다 같은 값 — 쉼표만 언어를 따르고(독일어는 소수 쉼표) 그 언어 사전의 예시 글과 맞는다,
 * (라) 앱이 보인 값 글(formatLength·fmtNum)을 그대로 붙여 넣으면 같은 값으로 읽는다.
 * 글 꼴(.runtime/r271/progress.md 표): 언어 꼴(1.234,5 · 2,5 · 1,234.5 · 빈칸·좁은 빈칸·작은따옴표 천 단위), 기호(U+2212 빼기·대시·전각 빼기·앞의 +·앞의 =·~),
 * 수 꼴(지수·Infinity·NaN·0x·.5·5.·5..5·분수·피트인치·단위만·단위 섞기), 값 범위(0·음수·아주 큰 수·아주 많은 자리), 붙여넣기 꼴(앞뒤 빈칸·탭·줄바꿈·보이지 않는 글자).
 * 시험 글의 특수 글자는 모두 이스케이프 글로 쓴다(공용 규칙 15번 — 날 글자 0).
 * 고친 것(units.ts 읽기 한 곳 — signed·commas): V1 작은따옴표 천 단위(스위스 1'234.5)를 1피트 234.5인치로 읽어 6 m 넘게 엉뚱한 값으로 넣던 것,
 * V2 반올림 표시가 붙은 음수(측정 띠 축 성분 「~ -12 mm」 — 반올림 표시가 부호 앞)를 읽지 못하던 것,
 * V3 독일어 화면에서 천 단위 쉼표 뒤에 소수점이 오는 글(정보 탭 범위 크기·좌표 — fmtNum은 화면 언어와 상관없이 ko-KR 꼴 「1,234.568」)을 읽지 못하던 것.
 * 실제 앱(imekeys265 꼴 — 가짜 WebGL2·가짜 그림 틀, 예제 모형)의 측정값 칸에도 붙여 넣어 본다. it마다 측정 도구를 켜고 끄며 앞 it의 상태에 기대지 않는다.
 */
import { appendFileSync, writeFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, measureAxes, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { fmtNum, fmtPt } from '../../src/app/format';
import { applyMessage } from '../../src/app/measure';
import { DEFAULT_UNITS, formatLength, parseAngle, parseLength, usesDecimalComma, type UnitsDisplay } from '../../src/app/units';
import { Vcb } from '../../src/app/vcb';
import { catalogs } from '../../site/i18n.mjs';
import { SkpViewerApp } from '../../src/app/app';

/** 화면 언어 다섯(ko 원문 + 사전 넷) */
const LANGS = ['ko', 'en', 'ja', 'zh-CN', 'de'] as const;
type Lang = (typeof LANGS)[number];
/** 그 언어 화면에서 칸이 쉼표를 소수점으로 읽는지(vcb.ts submit과 같은 판정) */
const comma = (l: Lang): boolean => usesDecimalComma(l);

const U = (o: Partial<UnitsDisplay>): UnitsDisplay => ({ ...DEFAULT_UNITS, ...o });
const MM = DEFAULT_UNITS;
const ARCH = U({ lengthUnit: 'inch', lengthFormat: 'architectural', lengthPrecision: 3 });
/** 돌려 읽기에 쓰는 단위 꼴(SketchUp 모형 정보 › 단위 — 십진 여섯·건축·분수·공학·단위 숨김) */
const UNITS: readonly UnitsDisplay[] = [
  MM,
  U({ lengthPrecision: 3 }),
  U({ lengthUnit: 'cm', lengthPrecision: 1 }),
  U({ lengthUnit: 'm', lengthPrecision: 3 }),
  U({ lengthUnit: 'inch', lengthPrecision: 2 }),
  U({ lengthUnit: 'feet', lengthPrecision: 2 }),
  U({ lengthUnit: 'yard', lengthPrecision: 2 }),
  ARCH,
  U({ lengthUnit: 'inch', lengthFormat: 'fractional', lengthPrecision: 4 }),
  U({ lengthUnit: 'feet', lengthFormat: 'engineering', lengthPrecision: 2 }),
  U({ lengthPrecision: 1, suppressUnits: true }),
];
/** 돌려 읽는 길이(mm — 아주 작은 것부터 267차 끝값 쪽 3e14까지) */
const VALUES = [0.001, 1, 12.3456, 1234.5678, 2368.800012, 1000000.37, 123456789.123, 300000000000000.5];

/** 로그·시험 이름에 넣는 글(특수 글자는 이스케이프 꼴, 긴 글은 앞만) */
const esc = (t: string): string => {
  const e = (t.length > 40 ? t.slice(0, 12) : t).replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
  return t.length > 40 ? `${e}...(${t.length})` : e;
};

/** [무리, 글, 뜻(같은 값을 뜻하는 ASCII 글 — null이면 거절만 맞음), 독일어 화면의 뜻(다르면)] */
type Row = readonly [group: string, text: string, meaning: string | null, de?: string | null];
const MAXDIGITS = BigInt(Number.MAX_VALUE).toString();
const LONG_DIGITS = '1'.repeat(10_000);
const LONG_FRACTION = `0.${'1'.repeat(9_998)}`;
const LONG_TAIL = `${'1'.repeat(9_999)}!`;
const ROWS: readonly Row[] = [
  ['(1) 언어 꼴', '1.234,5', '1234.5'],
  ['(1) 언어 꼴', '2,5', '2.5'],
  ['(1) 언어 꼴', '1,234.5', '1234.5'],
  ['(1) 언어 꼴', '1,234', '1234', '1.234'],
  ['(1) 언어 꼴', '1,250 m', '1250 m', '1.25 m'],
  ['(1) 언어 꼴', '12,345.678', '12345.678'],
  ['(1) 언어 꼴', '1\u00a0234,5', '1234.5'],
  ['(1) 언어 꼴', '1\u202f234.5', '1234.5'],
  ['(1) 언어 꼴', '1 234', '1234'],
  ['(1) 언어 꼴', '12\u00a0mm', '12mm'],
  ['(1) 언어 꼴', '12\u202fmm', '12mm'],
  ['(2) 기호', '\u22125', '-5'],
  ['(2) 기호', '\u20135', '-5'],
  ['(2) 기호', '\u20145', '-5'],
  ['(2) 기호', '\uff0d5', '-5'],
  ['(2) 기호', '+5', '5'],
  ['(2) 기호', '=5', '5'],
  ['(2) 기호', '~5', '5'],
  ['(2) 기호', '~ 1235 mm', '1235mm'],
  ['(2) 기호', '-~5', '-5'],
  ['(2) 기호', '\uff15', '5'],
  ['(3) 수 꼴', '1e3', '1000'],
  ['(3) 수 꼴', '1E-3', '0.001'],
  ['(3) 수 꼴', '1e400', null],
  ['(3) 수 꼴', 'Infinity', null],
  ['(3) 수 꼴', '-Infinity', null],
  ['(3) 수 꼴', 'NaN', null],
  ['(3) 수 꼴', '0x10', '16'],
  ['(3) 수 꼴', '.5', '0.5'],
  ['(3) 수 꼴', '5.', '5'],
  ['(3) 수 꼴', '5..5', null],
  ['(3) 수 꼴', '1/2', '0.5'],
  ['(3) 수 꼴', '3 1/2"', '3.5"'],
  ['(3) 수 꼴', "5'6\"", '66"'],
  ['(3) 수 꼴', "5' 6 1/2\"", '66.5"'],
  ['(3) 수 꼴', 'mm', null],
  ['(3) 수 꼴', '5 mm', '5mm'],
  ['(3) 수 꼴', '5MM', '5mm'],
  ['(3) 수 꼴', '5 cm', '50mm'],
  ['(4) 값 범위', '0', '0'],
  ['(4) 값 범위', '-300', '-300'],
  ['(4) 값 범위', '999999999999999', '999999999999999'],
  ['(4) 값 범위', '1000000000000000', null],
  ['(4) 값 범위', MAXDIGITS, null],
  ['(4) 값 범위', '0.12345678901234567890', '0.12345678901234567890'],
  ['(4) 값 범위', LONG_DIGITS, null],
  ['(4) 값 범위', LONG_FRACTION, LONG_FRACTION],
  ['(4) 값 범위', LONG_TAIL, null],
  ['(5) 붙여넣기', ' 1200 ', '1200'],
  ['(5) 붙여넣기', '\t1200\n', '1200'],
  ['(5) 붙여넣기', '1200\r\n', '1200'],
  ['(5) 붙여넣기', '1200\n800', null],
  ['(5) 붙여넣기', '\u200b1200', '1200'],
  ['(5) 붙여넣기', '12\u200b00', '1200'],
  ['(5) 붙여넣기', '1200\u200b', '1200'],
  ['(5) 붙여넣기', '\ufeff1200', '1200'],
  ['(5) 붙여넣기', '12\ufeff00', '1200'],
  ['(5) 붙여넣기', '\u20601200', '1200'],
];
/** V1(고침): 작은따옴표 천 단위(스위스) — 피트·인치(인치 표시 없는 세 자리 인치)로 읽으면 엉뚱한 값 */
const SWISS: readonly Row[] = [
  ['(1) 작은따옴표 천 단위', "1'234.5", '1234.5'],
  ['(1) 작은따옴표 천 단위', "1'234", '1234'],
  ['(1) 작은따옴표 천 단위', "1'000", '1000'],
  ['(1) 작은따옴표 천 단위', "12'345.5", '12345.5'],
  ['(1) 작은따옴표 천 단위', "1'234,5", '1234.5'],
  ['(1) 작은따옴표 천 단위', "-1'234.5", '-1234.5'],
];

/** 읽기 셋: 길이(십진 mm 모형 — 단위 없는 글은 mm)·길이(건축 모형 — 단위 없는 글은 인치)·각도 */
const READS: readonly { name: string; read: (t: string, c: boolean) => number | null }[] = [
  { name: '길이 mm 모형', read: (t, c) => parseLength(t, MM, c) },
  { name: '길이 건축 모형', read: (t, c) => parseLength(t, ARCH, c) },
  { name: '각도', read: (t, c) => parseAngle(t, c) },
];

/** (가): 읽은 값은 거절(null)이거나, 뜻(같은 값의 ASCII 글)을 같은 언어·같은 읽기로 읽은 값 */
function rowsOk(rows: readonly Row[]): void {
  // 568차: 어긋난 것만 모아 한 번 단언한다(맞는 것까지 expect.soft를 부르면 수천 번이라 5초)
  const bad: string[] = [];
  for (const l of LANGS)
    for (const [g, t, m, de] of rows) {
      const meaning = l === 'de' && de !== undefined ? de : m;
      for (const r of READS) {
        const got = r.read(t, comma(l));
        const want = meaning === null ? null : r.read(meaning, comma(l));
        if (got !== null && got !== want) bad.push(`${g} ${esc(t)} · ${l} · ${r.name} → ${got} (뜻 ${want})`);
      }
    }
  expect(bad).toEqual([]);
}

/** 정보 탭 범위 크기·좌표 글(fmtNum·fmtPt — 소수 3자리, ko-KR 천 단위 쉼표)과 그 글이 보이는 값 */
const NUMS = [12.5, 999.999, 1234.5678, 2000, 1234567.891, 0.001, -1234.5];
const POINT = [1234.5678, -2000.25, 0.5];
const numPairs = (): [string, number][] => [
  ...NUMS.map((v): [string, number] => [fmtNum(v, 3), Number(v.toFixed(3))]),
  ...fmtPt(POINT).split(', ').map((t, i): [string, number] => [t, Number(POINT[i]!.toFixed(3))]),
];
/**
 * 천 단위 쉼표 뒤에 소수점이 오는 글(307차까지 정보 탭 fmtNum 꼴 「1,234.568」 — 308차부터 fmtNum은 쉼표 없이 쓰지만
 * 영어 꼴 글을 다른 곳에서 붙여 넣으면 칸은 그대로 보인 값으로 읽는다)과 그 값
 */
const GROUPED: [string, number][] = [
  ['1,234.568', 1234.568],
  ['1,234,567.891', 1234567.891],
  ['-1,234.5', -1234.5],
  ['-2,000.25', -2000.25],
];

/** 측정값 칸의 못 읽은 값 글(한국어 원문 — vcb.ts KIND_TEXT.bad를 칸에서 읽는다) */
function badText(kind: 'length' | 'angle'): string {
  const v = new Vcb({ onSubmit: () => null, onClearGuides: () => undefined });
  document.body.append(v.el);
  try {
    v.show(true);
    if (kind === 'angle') v.setKind('angle');
    v.begin('');
    v.input.value = 'abc';
    v.submit();
    return v.el.querySelector('.vcb-msg')?.textContent ?? '';
  } finally {
    v.el.remove();
  }
}
/** 못 읽은 값 글 끝 괄호 안 예시(「예: 1200 · 1.2 m · 5'6"」 — 언어마다 머리 낱말·괄호 꼴이 다르다) */
function examples(text: string): string[] {
  const m = /[(\uff08]([^()\uff08\uff09]*)[)\uff09]$/.exec(text);
  return m ? m[1]!.split(' \u00b7 ').map((x) => x.replace(/^\D*(?=\d)/, '').trim()) : [];
}

describe('271차: 순수 함수 — 글 꼴 × 화면 언어 다섯', () => {
  it('(ㄱ) 표: 글 꼴마다 쉼표 꼴 둘(독일어만 소수 쉼표)·읽기 셋의 지금 값(차수 기록 — R271_REPORT) — NaN·Infinity가 나오지 않고 1만 자 글도 바로 끝난다', () => {
    expect(LANGS.filter((l) => comma(l)), '소수 쉼표 언어').toEqual(['de']);
    const lines: string[] = [];
    const t0 = performance.now();
    let slow = 0;
    for (const [g, t] of [...ROWS, ...SWISS]) {
      const cells = READS.map((r) =>
        [false, true]
          .map((c) => {
            const s = performance.now();
            const v = r.read(t, c);
            slow = Math.max(slow, performance.now() - s);
            expect.soft(v === null || Number.isFinite(v), `${g} ${esc(t)} ${r.name} 쉼표 ${c}`).toBe(true);
            return v === null ? '거절' : String(Number(v.toPrecision(10)));
          })
          .join(' / '),
      );
      lines.push(`${g} | ${esc(t)} | ${cells.join(' | ')}`);
    }
    // 차수 기록용(R271_REPORT에 W 안 .runtime 경로를 줄 때만 — CI는 쓰지 않음, dragdrop270 꼴. 글 | mm 모형 · 건축 모형 · 각도, 칸마다 「쉼표 천 단위 / 소수 쉼표」)
    const out = process.env.R271_REPORT;
    if (out) writeFileSync(out, `R271_TABLE 가장 긴 한 번 ${slow.toFixed(1)} ms · 모두 ${(performance.now() - t0).toFixed(0)} ms\n${lines.join('\n')}\n`);
    expect(slow, '글 하나 읽기 — 멈춤 없음').toBeLessThan(2_000);
  });

  it('(가) 엉뚱한 값 없음: 언어 꼴·기호·수 꼴·값 범위·붙여넣기 꼴 글은 거절이거나 그 뜻의 값(2,5는 25가 아님 · 1e3은 1이 아님 · 5\'6"는 5가 아님 · Infinity는 거절)', () => {
    rowsOk(ROWS);
  });

  it('V1 (가) 고침: 작은따옴표 천 단위(스위스 1\'234.5 · 1\'000)를 1피트 234.5인치·1피트로 읽어 엉뚱한 값으로 넣지 않고 거절한다(다섯 언어 · 길이 둘 · 각도)', () => {
    rowsOk(SWISS);
    for (const l of LANGS) for (const [, t] of SWISS) expect.soft(parseLength(t, MM, comma(l)), `${l} ${t}`).toBeNull();
  });

  it('이미 되던 꼴 그대로: 쉼표 소수(독일어만 1,500 = 1.5)·U+2212 빼기·피트인치·분수, 보인 값 글 돌려 읽기(양수·반올림 표시 없는 음수, fmtNum은 쉼표 없는 글과 쉼표를 천 단위로 읽는 언어)', () => {
    for (const l of LANGS) {
      const c = comma(l);
      expect.soft(parseLength('2,5', MM, c), `${l} 2,5`).toBe(parseLength('2.5'));
      expect.soft(parseAngle('22,5', c), `${l} 22,5`).toBe(parseAngle('22.5'));
      expect.soft(parseLength('1,500', MM, c), `${l} 1,500`).toBe(parseLength(c ? '1.5' : '1500'));
      expect.soft(parseLength('\u22121200', MM, c), `${l} U+2212`).toBe(parseLength('-1200'));
      expect.soft(parseAngle('\u221230', c), `${l} U+2212 각도`).toBe(parseAngle('-30'));
      for (const [t, w] of [["5'6\"", '66'], ["5' 6 1/2\"", '66.5'], ["5'-6\"", '66'], ['6 1/2"', '6.5'], ['3/4', '0.75'], ["5'10", '70']] as const)
        expect.soft(parseLength(t, ARCH, c), `${l} ${t}`).toBe(parseLength(w, ARCH));
      for (const d of UNITS)
        for (const v of VALUES)
          for (const x of [v, -v]) {
            const text = formatLength(x, d);
            if (text.startsWith('~ -')) continue; // V2(반올림 표시가 붙은 음수)
            const got = parseLength(text, d, c);
            expect.soft(got !== null && formatLength(got, d) === text.replace(/^~ /, ''), `${l} ${d.lengthFormat} ${d.lengthUnit} p${d.lengthPrecision} ${esc(text)} → ${got}`).toBe(true);
          }
      for (const [t, v] of numPairs()) {
        // 독일어 화면의 쉼표 든 글: 소수점도 있으면 V3, 쉼표만(2,000)이면 칸이 소수 쉼표로 읽는다(쳐 넣은 1,250 m = 1.25 m를 지킴 — 남은 일: 표시 꼴)
        if (c && t.includes(',')) continue;
        expect.soft(parseLength(t, MM, c), `${l} fmtNum ${t}`).toBe(v);
      }
    }
    expect(parseLength('1,250 m', MM, true), '독일어 1,250 m').toBe(parseLength('1.25 m'));
    expect(parseLength('1.234,5 mm', MM, true), '독일어 화면 언어 꼴 1.234,5 — 거절(numform236)').toBeNull();
  });

  it('V2 (라) 고침: 반올림 표시가 붙은 음수(formatLength 「~ -12 mm」 — 측정 띠 축 성분 dx·dy·dz)를 그대로 다시 읽는다(다섯 언어 · 단위 꼴 열하나)', () => {
    let n = 0;
    for (const l of LANGS)
      for (const d of UNITS)
        for (const v of VALUES) {
          const text = formatLength(-v, d);
          if (!text.startsWith('~ -')) continue;
          n++;
          const got = parseLength(text, d, comma(l));
          expect.soft(got !== null && formatLength(got, d) === text.slice(2), `${l} ${d.lengthFormat} ${d.lengthUnit} p${d.lengthPrecision} ${esc(text)} → ${got}`).toBe(true);
        }
    expect(n, '반올림 표시가 붙은 음수 글').toBeGreaterThan(0);
    const m: Parameters<typeof measureAxes>[0] = { kind: 'tape', a: [0, 0, 0], b: [1234.5678, -12.3456, -0.4], distance: 0, dx: 1234.5678, dy: -12.3456, dz: -0.4 };
    const parts = measureAxes(m, MM, 1)!
      .split(' \u00b7 ')
      .map((p) => p.replace(/^d[xyz] /, ''));
    expect(parts.some((p) => p.startsWith('~ -')), `축 성분 ${parts.join(' | ')}`).toBe(true);
    for (const l of LANGS) for (const p of parts) expect.soft(parseLength(p, MM, comma(l)), `${l} 축 성분 ${esc(p)}`).toBe(parseLength(p.replace(/^~ /, ''), MM, comma(l)));
    // 각도도 같은 머리 읽기(반올림 표시 → 부호)
    for (const l of LANGS) expect.soft(parseAngle('~ -30.5\u00b0', comma(l)), `${l} 각도`).toBe(parseAngle('-30.5', comma(l)));
  });

  it('V3 (라)(다) 고침: 독일어 화면(소수 쉼표)에서도 천 단위 쉼표 뒤에 소수점이 오는 글(정보 탭 범위 크기·좌표 — fmtNum 「1,234.568」)을 보인 값으로 읽는다', () => {
    // 308차: fmtNum이 쉼표 없이 쓰므로 307차까지의 꼴을 글로 둔다(GROUPED) — fmtNum 글 돌려 읽기는 위 it(쉼표 없음 — 다섯 언어 모두)
    const pairs = GROUPED;
    expect(pairs.length, '쉼표와 소수점이 함께 든 글').toBeGreaterThan(0);
    for (const [t, v] of pairs)
      for (const s of [t, `${t} mm`]) for (const l of LANGS) expect.soft(parseLength(s, MM, comma(l)), `${l} ${s}`).toBe(v);
  });

  it('(다) 못 읽은 값 글의 예시(다섯 언어 사전 값)는 그 언어 화면에서 칸이 읽고 언어마다 같은 값', () => {
    for (const kind of ['length', 'angle'] as const) {
      const ko = badText(kind);
      const read = (t: string, l: Lang): number | null => (kind === 'angle' ? parseAngle(t, comma(l)) : parseLength(t, MM, comma(l)));
      const want = examples(ko).map((t) => read(t, 'ko'));
      expect(want.length, `${kind} 예시`).toBeGreaterThan(0);
      expect(want.every((v) => v !== null), `${kind} 예시 ${examples(ko).join(' | ')}`).toBe(true);
      for (const l of LANGS) {
        const text = l === 'ko' ? ko : catalogs[l]![ko]!;
        expect.soft(examples(text).map((t) => read(t, l)), `${l} ${kind} 예시 ${examples(text).join(' | ')}`).toEqual(want);
      }
    }
  });
});

// ───────────────────────── 실제 앱(imekeys265 꼴) ─────────────────────────

/** 가짜 그림 틀: 쌓아 두고 frame()이 그때 쌓인 것을 한 번씩 돌린다(던진 것은 모아 끝에 본다) */
const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
const frameErrors: unknown[] = [];
function frame(): void {
  const due = [...frames.values()];
  frames.clear();
  const t = performance.now();
  for (const cb of due)
    try {
      cb(t);
    } catch (e) {
      frameErrors.push(e);
    }
}

/** 번역층·다시 그리기를 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
async function settle(): Promise<void> {
  let changed = false;
  const watch = new MutationObserver(() => {
    changed = true;
  });
  watch.observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  try {
    for (let quiet = 0, end = Date.now() + 5_000; quiet < 4 && Date.now() < end; ) {
      changed = false;
      await new Promise((r) => setTimeout(r, 0));
      quiet = changed ? 0 : quiet + 1;
    }
  } finally {
    watch.disconnect();
  }
}

/** 조건이 설 때까지(마감 5초 — 공용 규칙 13번) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  viewer: { dispose(): void } | null;
  measureTool: { mode: string | null; dispose(): void } | null;
  vcb: { el: HTMLElement; input: HTMLInputElement; editing: boolean; begin(first?: string): void; submit(): void; setLive(text: string): void };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  toggleMeasure(on?: boolean): void;
  submitValue(value: number, kind: string): string | null;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
/** 예제 모형 문서 */
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
let a: Inner;
/** 넣기(submitValue)가 받은 값 — 흉내 넣기는 받은 값만 적고 넣었다고 답한다(칸이 지금 값으로 돌아간다) */
const got: number[] = [];

/** 칸 Esc(입력 그만두기 — 지금 값으로) */
function pressEsc(): void {
  a.vcb.input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, cancelable: true, composed: true }));
}

/** 측정값 칸을 비우고 글을 붙여 넣은 뒤 Enter → 넣은 값(넣기를 부르지 않았으면 null)·알림 글·칸 글·aria-invalid·초점·입력 중 */
function put(text: string): { value: number | null; msg: string; shown: string; invalid: string | null; focused: boolean; editing: boolean } {
  got.length = 0;
  const v = a.vcb;
  v.begin('');
  v.input.value = text;
  v.input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' }));
  v.submit();
  frame();
  const msg = v.el.querySelector<HTMLElement>('.vcb-msg')!;
  return { value: got.length ? got[0]! : null, msg: msg.hidden ? '' : (msg.textContent ?? ''), shown: v.input.value, invalid: v.input.getAttribute('aria-invalid'), focused: document.activeElement === v.input, editing: v.editing };
}

/** 줄자를 켜고(측정값 칸) 일을 한 뒤 칸·화면 언어·줄자를 되돌린다 — mock이면 넣기를 흉내(받은 값만 적음), 아니면 실제 넣기 */
async function measuring(mock: boolean, f: () => void): Promise<void> {
  a.toggleMeasure(true);
  await settle();
  const spy = mock
    ? vi.spyOn(a, 'submitValue').mockImplementation((value: number) => {
        got.push(value);
        return null;
      })
    : null;
  const lang = document.documentElement.lang;
  try {
    f();
  } finally {
    spy?.mockRestore();
    document.documentElement.lang = lang;
    a.vcb.begin('');
    pressEsc();
    a.toggleMeasure(false);
    await settle();
  }
  expect([frameErrors, uncaught]).toEqual([[], []]);
}

/** 거절해야 하는 글(읽지 못함 — 엉뚱한 값 대신). 442차: 지수 꼴 `1e3`은 이제 그 뜻(1000 — 위 (가)의 「1e3은 1이 아님」)으로 읽으므로 지수 자리가 빈 `1e+`로 바꿈 */
const BAD = ['1e+', '1e400', 'Infinity', 'NaN', '0x10', '5..5', 'mm', '=5', '\u20135', '\u200b1200', '1.234,5'];

describe('271차: 실제 앱 — 측정값 칸에 붙여 넣기', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/exporter')]) await m;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    vi.stubGlobal('matchMedia', (media: string) => ({
      media,
      matches: media === '(prefers-reduced-motion: reduce)',
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => true,
    }));
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      frames.set(++frameId, cb);
      return frameId;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => void frames.delete(id));
    const gls = new WeakMap<HTMLCanvasElement, unknown>();
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string) {
      if (type === 'webgl2') {
        if (!gls.has(this)) gls.set(this, new FakeGL(this));
        return gls.get(this);
      }
      return type === '2d' ? fake2d() : null;
    } as typeof getContext;
    undo.push(() => (HTMLCanvasElement.prototype.getContext = getContext));
    if (typeof Element.prototype.scrollIntoView !== 'function') {
      Element.prototype.scrollIntoView = () => {};
      undo.push(() => Reflect.deleteProperty(Element.prototype, 'scrollIntoView'));
    }
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onError);
    undo.push(() => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onError);
    });
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    a = app as unknown as Inner;
    expect(await a.ensureViewer()).toBe(true);
    await until(() => !!a.measureTool, '측정 도구를 만드는 중');
    await a.setDoc(sampleDoc());
    frame();
    await settle();
  });
  afterAll(() => {
    a?.measureTool?.dispose();
    a?.viewer?.dispose();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
    frames.clear();
  });

  it('(나) 거절한 뒤 앞 값·장면이 그대로이고(넣기를 부르지 않음) 칸에서 다시 칠 수 있으며 거절 안내가 화면 읽기에 닿는다(aria-invalid·role=status) — 한국어·독일어 화면', async () => {
    await measuring(true, () => {
      const v = a.vcb;
      const msg = v.el.querySelector<HTMLElement>('.vcb-msg')!;
      expect([msg.getAttribute('role'), msg.getAttribute('aria-live'), v.input.getAttribute('aria-describedby')], '알림 칸').toEqual(['status', 'polite', msg.id]);
      const units = a.doc!.units;
      const live = formatLength(1234.5678, units);
      const bad = put('abc').msg;
      expect(bad.length, '못 읽은 값 글').toBeGreaterThan(0);
      for (const l of ['ko', 'de'] as const) {
        document.documentElement.lang = l;
        for (const t of BAD) {
          v.setLive(live);
          const r = put(t);
          expect.soft([r.value, r.msg, r.invalid, r.shown, r.focused, r.editing], `${l} ${esc(t)} 거절`).toEqual([null, bad, 'true', t, true, true]);
          // 다시 친다: 치면 알림·aria-invalid를 거두고, 넣으면 그 값이 들어가고 칸은 지금 값으로
          v.input.value = '1200';
          v.input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: '0' }));
          expect.soft([msg.hidden === true, v.input.getAttribute('aria-invalid')], `${l} ${esc(t)} 다시 침`).toEqual([true, null]);
          v.submit();
          expect.soft([got[0], v.editing, v.input.value], `${l} ${esc(t)} 다시 넣음 → 앞 값으로`).toEqual([parseLength('1200', units), false, live]);
        }
      }
      // 여러 줄 붙여넣기: 칸(type=text)은 값에서 줄바꿈을 지운다(규격의 값 다듬기) — jsdom 결과만 차수 기록에 적는다(실제 브라우저 붙여넣기는 확인 밖)
      v.begin('');
      v.input.value = '1200\n800';
      const out = process.env.R271_REPORT;
      if (out) appendFileSync(out, `R271_PASTE 여러 줄 1200\\n800 → 칸 글 ${esc(v.input.value)} → 넣기 ${put(v.input.value).value}\n`);
    });
  });

  it('(나) 0은 넣기가 거절(measure.ts applyMessage zero)하고 칸 글·측정 도구는 그대로', async () => {
    await measuring(false, () => {
      for (const t of ['0', '-0', '0 mm', '0.000']) {
        const r = put(t);
        expect.soft([r.msg, r.invalid, r.shown, r.editing, a.measureTool!.mode], esc(t)).toEqual([applyMessage('zero', false), 'true', t, true, 'tape']);
      }
    });
  });

  it('(라)(다) 칸이 보인 지금 값 글(formatLength)을 붙여 넣으면 같은 값이고, 쉼표 글과 사전 예시는 화면 언어(다섯)마다 그 언어 꼴로 읽는다', async () => {
    await measuring(true, () => {
      const units = a.doc!.units;
      const koBad = badText('length');
      for (const l of LANGS) {
        document.documentElement.lang = l;
        const c = comma(l);
        for (const v of VALUES)
          for (const x of [v, -v]) {
            const text = formatLength(x, units);
            if (text.startsWith('~ -')) continue; // V2(아래 it)
            a.vcb.setLive('');
            const r = put(text);
            expect.soft([r.value !== null && formatLength(r.value, units) === text.replace(/^~ /, ''), r.msg], `${l} ${esc(text)} → ${r.value}`).toEqual([true, '']);
          }
        const exs = examples(l === 'ko' ? koBad : catalogs[l]![koBad]!);
        expect(exs.length, `${l} 예시`).toBeGreaterThan(0);
        for (const t of ['2,5', '1,250 m', '1,234', ...exs]) {
          const want = parseLength(t, units, c);
          const r = put(t);
          expect.soft([want !== null, r.value, r.msg], `${l} ${esc(t)}`).toEqual([true, want, '']);
        }
      }
    });
  });

  it('V1 (가) 고침(실제 앱): 작은따옴표 천 단위 글(스위스 1\'234.5)을 붙여 넣으면 피트·인치로 넣지 않고 못 읽은 값 글로 거절한다', async () => {
    await measuring(true, () => {
      const bad = put('abc').msg;
      for (const l of LANGS) {
        document.documentElement.lang = l;
        for (const [, t] of SWISS) {
          const r = put(t);
          expect.soft([r.value, r.msg, r.invalid], `${l} ${t}`).toEqual([null, bad, 'true']);
        }
      }
    });
  });

  it('V2 (라) 고침(실제 앱): 측정 띠 축 성분 글(measureAxes 「dy ~ -12 mm」)을 붙여 넣으면 그 값(반대 방향)으로 넣는다', async () => {
    await measuring(true, () => {
      const units = a.doc!.units;
      const m: Parameters<typeof measureAxes>[0] = { kind: 'tape', a: [0, 0, 0], b: [1234.5678, -12.3456, 0], distance: 0, dx: 1234.5678, dy: -12.3456, dz: 0 };
      const parts = measureAxes(m, units, 1)!
        .split(' \u00b7 ')
        .map((p) => p.replace(/^d[xyz] /, ''))
        .filter((p) => p.startsWith('~ -'));
      expect(parts.length, '반올림 표시가 붙은 음수 축 성분').toBeGreaterThan(0);
      for (const l of LANGS) {
        document.documentElement.lang = l;
        for (const p of parts) {
          const r = put(p);
          expect.soft([r.value, r.msg], `${l} ${esc(p)}`).toEqual([parseLength(p.slice(2), units, comma(l)), '']);
        }
      }
    });
  });

  it('V3 (라) 고침(실제 앱): 독일어 화면에서 정보 탭 범위 크기·좌표 글(fmtNum 「1,234.568 mm」)을 붙여 넣으면 보인 값으로 넣는다', async () => {
    await measuring(true, () => {
      document.documentElement.lang = 'de';
      // 308차: 307차까지의 정보 탭 꼴(GROUPED — fmtNum은 이제 쉼표 없이)
      const pairs = GROUPED;
      expect(pairs.length, '쉼표와 소수점이 함께 든 글').toBeGreaterThan(0);
      for (const [t, v] of pairs) {
        const r = put(`${t} mm`);
        expect.soft([r.value, r.msg], `de ${t} mm`).toEqual([v, '']);
      }
    });
  });
});
