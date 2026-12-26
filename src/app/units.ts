/**
 * 모형 단위로 길이·면적·부피·각도 글 만들기(순수 함수). SketchUp의 모형 정보 › 단위 규칙을 따른다.
 *   - decimal: 길이 단위로 소수 precision자리, architectural: 피트 + 인치 + 분수(precision n = 1/2^n 인치),
 *     fractional: 인치 + 분수, engineering: 소수 피트.
 *   - 반올림된 값은 SketchUp처럼 앞에 "~ "를 붙인다. 장면 좌표가 float32라 정확한 길이도 2368.800012 mm처럼 오므로
 *     값의 상대 1e-6(또는 부른 쪽의 절대 허용치)보다 크게 다를 때만 반올림으로 본다.
 *   - 미터계 기호는 한 칸 띄우고("12 mm"), 피트·인치 기호는 붙인다(1' 2 3/8").
 *   - suppressUnits(단위 숨김)는 decimal 형식에서만 기호를 숨긴다(SketchUp도 다른 형식에서는 무시한다).
 * 규칙은 비공개 참조 뷰어의 단위 표기 코드에서 옮겼다. 입력은 mm, mm², mm³, 도.
 */

import type { SkpUnitsMeta } from '../meta';

/**
 * 모형 표시 단위(해석기 meta.units와 같은 꼴). lengthPrecision은 decimal·engineering이면 소수 자리,
 * architectural·fractional이면 분모 2^n. 면적·부피 단위가 없으면 길이 단위의 제곱·세제곱(551차 — 2020 이하 파일을 읽을 때(mfcmodel.ts)와 같게).
 */
export type UnitsDisplay = SkpUnitsMeta;
export type LengthUnitName = SkpUnitsMeta['lengthUnit'];
export type LengthFormat = SkpUnitsMeta['lengthFormat'];

export interface FormatOptions {
  /** 반올림 표시(~)를 할지(기본 true) */
  approx?: boolean;
  /** 반올림으로 보지 않을 절대 허용치(mm, mm², mm³, 도) */
  tolerance?: number;
}

const MM_PER: Record<LengthUnitName, number> = { inch: 25.4, feet: 304.8, yard: 914.4, mm: 1, cm: 10, m: 1000 };
const LENGTH_SYMBOL: Record<LengthUnitName, string> = { inch: '"', feet: "'", yard: 'yd', mm: 'mm', cm: 'cm', m: 'm' };
/** 기호를 붙여 쓰는 단위(12" · 3') */
const ATTACHED = new Set<LengthUnitName>(['inch', 'feet']);
const METRIC = new Set<LengthUnitName>(['mm', 'cm', 'm']);

const ALIASES: Record<string, LengthUnitName> = {
  in: 'inch',
  inch: 'inch',
  inches: 'inch',
  '"': 'inch',
  ft: 'feet',
  foot: 'feet',
  feet: 'feet',
  "'": 'feet',
  yd: 'yard',
  yard: 'yard',
  yards: 'yard',
  mm: 'mm',
  millimeter: 'mm',
  millimeters: 'mm',
  millimetre: 'mm',
  cm: 'cm',
  centimeter: 'cm',
  centimeters: 'cm',
  centimetre: 'cm',
  m: 'm',
  meter: 'm',
  meters: 'm',
  metre: 'm',
};

const VOLUME_EXTRA: Record<string, { per: number; symbol: string }> = {
  liter: { per: 1e6, symbol: 'L' },
  l: { per: 1e6, symbol: 'L' },
  us_gallon: { per: 3785411.784, symbol: 'gal' },
  gallon: { per: 3785411.784, symbol: 'gal' },
};

/** 파일에 단위 설정이 없을 때 */
export const DEFAULT_UNITS: UnitsDisplay = Object.freeze({
  lengthUnit: 'mm',
  lengthFormat: 'decimal',
  lengthPrecision: 0,
  anglePrecision: 1,
  areaUnit: null,
  areaPrecision: null,
  volumeUnit: null,
  volumePrecision: null,
  suppressUnits: false,
}) as UnitsDisplay;

/** 558차: 화면 글과 같은 단위를 기호 없이 수로 적을 때(컴포넌트 목록 CSV) — 그 단위가 몇 mm인지와 단위 이름(12' 3 1/2" 꼴 문서는 인치) */
export function plainUnit(d: UnitsDisplay): { per: number; name: string } {
  const unit: LengthUnitName = d.lengthFormat === 'decimal' ? d.lengthUnit : d.lengthFormat === 'engineering' ? 'feet' : 'inch';
  return { per: MM_PER[unit], name: unit === 'inch' ? 'in' : unit === 'feet' ? 'ft' : LENGTH_SYMBOL[unit] };
}

/** 장면 좌표 한 단위가 몇 mm인지(Scene3d.units) */
export function mmPerSceneUnit(units: string | undefined): number {
  return units === 'inch' ? 25.4 : units === 'm' ? 1000 : 1;
}

/**
 * 507차: 장면 좌표(정보 탭 범위·그리기 축 원점, 아래 띠 「점」)를 적을 소수 자리 — 한 눈금이 0.1 mm를 넘지 않게(mm 1 · inch 3 · m 4).
 * 전에는 장면 단위와 상관없이 1자리라, 같은 모형도 미터 모형이면 0.1 m·인치 모형이면 2.5 mm 눈금이었다(0.75 in 판이 「0.8」)
 */
export const coordDigits = (units: string | undefined): number => 1 + Math.ceil(Math.log10(mmPerSceneUnit(units)));

export function lengthUnitOf(name: unknown): LengthUnitName {
  if (typeof name !== 'string') return 'mm';
  return ALIASES[name.trim().toLowerCase()] ?? 'mm';
}

/** meta.units(모르는 꼴이어도 안전하게) → 표시 단위. lengthLabel은 옛 meta.lengthUnit('mm'·'cm'·'m'·'ft'·'inch') */
export function readUnits(v: unknown, lengthLabel?: string | null): UnitsDisplay {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);
  const str = (x: unknown): string | null => (typeof x === 'string' && x ? x : null);
  const fmt = o.lengthFormat;
  const lengthFormat: LengthFormat = fmt === 'architectural' || fmt === 'engineering' || fmt === 'fractional' ? fmt : 'decimal';
  const unit = str(o.lengthUnit) ?? lengthLabel ?? null;
  const lengthUnit = unit ? lengthUnitOf(unit) : DEFAULT_UNITS.lengthUnit;
  return {
    lengthUnit,
    lengthFormat,
    lengthPrecision: num(o.lengthPrecision) ?? (METRIC.has(lengthUnit) ? 0 : lengthFormat === 'decimal' || lengthFormat === 'engineering' ? 2 : 3),
    anglePrecision: num(o.anglePrecision) ?? 1,
    areaUnit: str(o.areaUnit),
    areaPrecision: num(o.areaPrecision),
    volumeUnit: str(o.volumeUnit),
    volumePrecision: num(o.volumePrecision),
    suppressUnits: o.suppressUnits === true,
  };
}

function precisionOf(value: number | null | undefined, fallback: number): number {
  if (value === null || value === undefined) return fallback;
  return Number.isFinite(value) && value >= 0 ? Math.min(Math.floor(value), 6) : fallback;
}

/**
 * 소수 digits자리 글(-0은 0). 308차: 1e21 넘는 값은 toFixed가 지수 꼴(「1e+21 mm」)이라 Intl로 편다(정보 탭 fmtNum과 같은 자릿수 —
 * 위도·경도·시간대 글도 이것으로). 439차: 수 아닌 값(NaN·±Infinity)은 「NaN」·「∞」 대신 「—」(fmtNum과 같은 관례)
 */
export function decimalText(value: number, digits: number): string {
  if (!Number.isFinite(value)) return '—';
  const text = Math.abs(value) < 1e21 ? value.toFixed(digits) : value.toLocaleString('en-US', { useGrouping: false, minimumFractionDigits: digits, maximumFractionDigits: digits });
  return /^-0(\.0*)?$/.test(text) ? text.slice(1) : text;
}

/**
 * 531차: 속성 값의 수 → 글. 선택 탭 속성 칸에서 홀로 있는 값(entity.ts attributeText)·목록 안·점과 벡터 성분(해석 워커 scene-meta.ts attrValueMeta)이
 * 같은 값이면 같은 글이다(전에는 홀로 유효 숫자 12자리 — 1234567890123.4가 「1234567890120」, 목록은 날 String — 「[0.30000000000000004]」, 점은 1e-9 반올림).
 * 정수 자리는 줄이지 않고(1e15 넘는 값은 자리 그대로) 끝 잡음(이진 소수가 남긴 끝자리)만 유효 숫자 15자리(double이 늘 되살리는 십진 자릿수 — C DBL_DIG)에서 걷는다.
 * 지수 꼴 없이 편다(위 decimalText와 같게 — 1e21 이상, 1e-6 밑). 1e-6 밑은 소수 15자리까지라 0 둘레 계산 잡음(회전 행렬의 ±2.2e-16 등 — 1의 ulp 언저리)은 0이다.
 * 수가 아닌 값(NaN·±Infinity)은 String
 */
export function attrNumberText(v: number): string {
  if (!Number.isFinite(v)) return String(v);
  if (Number.isInteger(v) || Math.abs(v) >= 1e15) return Math.abs(v) < 1e21 ? String(v) : v.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 0 });
  const r = Number(v.toPrecision(15));
  if (Math.abs(r) >= 1e-6) return String(r);
  const s = r.toFixed(15).replace(/\.?0+$/, '');
  return s === '-0' ? '0' : s;
}

/**
 * 550차: 속성 사전의 길이 값(파일은 인치)·점 성분 → 모형 단위 글(SketchUp Length#to_s도 모형 단위로 적는다). 꼴·자릿수는 같은 탭의 크기 줄과 같고(formatLength),
 * 그 자릿수면 반올림되는 값은 줄이지 않고 저장한 값을 그 단위로 적는다(531차 원칙 — attrNumberText 꼴. 건축·분수 꼴은 인치, 공학 꼴은 피트).
 * 단위를 숨긴 모형에서도 단위를 붙인다(열쇠 이름은 파일 글이라 단위가 없으면 길이인지 수인지 가를 길이 없다).
 * 전에는 장면 단위로 바꾼 수만이라 cm 모형의 10인치가 「254」였다
 */
export function attrLengthText(mm: number, d: UnitsDisplay): string {
  const text = formatLength(mm, { ...d, suppressUnits: false });
  if (!text.startsWith('~')) return text;
  const unit: LengthUnitName = d.lengthFormat === 'decimal' ? d.lengthUnit : d.lengthFormat === 'engineering' ? 'feet' : 'inch';
  return `${attrNumberText(mm / MM_PER[unit])}${ATTACHED.has(unit) ? '' : ' '}${LENGTH_SYMBOL[unit]}`;
}

/** 장면 값의 상대 정밀도(float32 유효 24비트 ≈ 6e-8, 점에서 계산한 길이·면적은 몇 ulp를 더 잃는다) */
export const RELATIVE_TOLERANCE = 1e-6;

/**
 * 548차: 장면 점에서 센 길이의 잡음(mm — FormatOptions.tolerance로 넘긴다). 장면 좌표는 float32라 두 점 거리의 잡음은 거리가 아니라 좌표 크기를 따른다
 * (축마다 끝점 하나에 |좌표| × 2^-24, 두 점·세 축이면 2√3배 ≈ 2^-22) — 전에는 값의 상대 1e-6만 보아 원점에서 12 m 떨어진 0.1 m 벽 두께가 줄자·모서리 길이에서
 * 「~ 0.10 m」(같은 화면의 파일 치수는 「0.10 m」), 돌려 놓은 그룹의 0이어야 할 성분이 「~ 0.00 m」였다. 100 m부터는 묶음이 원점을 따로 두므로(scene.ts
 * LARGE_COORD_INCH) 더 키우지 않는다(많아야 0.024 mm — 참 반올림의 「~」는 남는다)
 */
export function coordNoise(mmPerUnit: number, ...points: readonly (readonly number[])[]): number {
  let far = 0;
  for (const p of points) for (const v of p) far = Math.max(far, Math.abs(v));
  return Math.min(1e5, far * mmPerUnit) * 2 ** -22;
}

/** 548차: 각도 c-a·c-b의 잡음(도): 점 잡음 ÷ 짧은 팔(두 팔이라 2배) */
export function angleNoise(mmPerUnit: number, c: readonly number[], a: readonly number[], b: readonly number[]): number {
  const arm = (p: readonly number[]): number => Math.hypot(p[0]! - c[0]!, p[1]! - c[1]!, p[2]! - c[2]!) * mmPerUnit;
  return ((coordNoise(mmPerUnit, c, a, b) * 2) / Math.min(arm(a), arm(b))) * (180 / Math.PI);
}

/** 보인 값이 반올림된 것이면 "~ " (tolerance는 보인 단위) */
function approxMark(value: number, shown: number, tolerance = 0): string {
  const limit = Math.max(1e-9, Math.abs(value) * RELATIVE_TOLERANCE, Number.isFinite(tolerance) ? tolerance : 0);
  return Math.abs(shown - value) > limit ? '~ ' : '';
}

interface FractionParts {
  sign: string;
  whole: number;
  numerator: number;
  den: number;
  shown: number;
}

function fractionParts(inches: number, precision: number): FractionParts {
  const denominator = 2 ** precisionOf(precision, 3);
  const units = Math.round(Math.abs(inches) * denominator);
  const whole = Math.floor(units / denominator);
  let numerator = units - whole * denominator;
  let den = denominator;
  while (numerator > 0 && numerator % 2 === 0) {
    numerator /= 2;
    den /= 2;
  }
  return { sign: inches < 0 && units > 0 ? '-' : '', whole, numerator, den, shown: (Math.sign(inches) * units) / denominator };
}

/** 445차: 정수 인치·피트도 decimalText로 — 1e21 넘으면 템플릿 글이 지수 꼴(「1e+21"」)이라 편다 */
function fractionText(p: FractionParts): string {
  const fraction = p.numerator ? `${p.numerator}/${p.den}` : '';
  const whole = decimalText(p.whole, 0);
  if (!fraction) return whole;
  if (p.whole === 0) return fraction;
  return `${whole} ${fraction}`;
}

/** 길이(mm) → 모형 단위 글 */
export function formatLength(mm: number, d: UnitsDisplay = DEFAULT_UNITS, o: FormatOptions = {}): string {
  if (!Number.isFinite(mm)) return '';
  const approx = o.approx !== false;
  const tolerance = Number(o.tolerance) || 0;
  if (d.lengthFormat === 'architectural' || d.lengthFormat === 'fractional') {
    const inches = mm / 25.4;
    const parts = fractionParts(inches, d.lengthPrecision);
    const mark = approx ? approxMark(inches, parts.shown, tolerance / 25.4) : '';
    if (d.lengthFormat === 'fractional') return `${mark}${parts.sign}${fractionText(parts)}"`;
    const feet = Math.floor(parts.whole / 12);
    const rest = { ...parts, whole: parts.whole - feet * 12 };
    if (feet === 0) return `${mark}${parts.sign}${fractionText(rest)}"`;
    const feetText = decimalText(feet, 0);
    if (rest.whole === 0 && rest.numerator === 0) return `${mark}${parts.sign}${feetText}'`;
    return `${mark}${parts.sign}${feetText}' ${fractionText(rest)}"`;
  }
  const unit: LengthUnitName = d.lengthFormat === 'engineering' ? 'feet' : d.lengthUnit;
  const value = mm / MM_PER[unit];
  const digits = precisionOf(d.lengthPrecision, METRIC.has(unit) ? 0 : 2);
  const text = decimalText(value, digits);
  const mark = approx ? approxMark(value, Number(text), tolerance / MM_PER[unit]) : '';
  if (d.suppressUnits && d.lengthFormat === 'decimal') return `${mark}${text}`;
  const symbol = LENGTH_SYMBOL[unit];
  return ATTACHED.has(unit) ? `${mark}${text}${symbol}` : `${mark}${text} ${symbol}`;
}

/**
 * 240차: 가상 커서 자리 글 틀(네 언어 사전 열쇠) — 「추정 이름: X 좌표, Y 좌표, Z 좌표」. 측정 도구 자리 글(measure.ts keyAtText)과
 * 고르기 도구 후보 글(keypick.ts keyCandidateText — 코어 candidate 틀 대신)이 함께 쓴다. 이름 뒤 쌍점은 언어마다 사전 값이 정하고
 * (중국어 「：」 — 같은 알림 칸·상태 줄 묶음의 사전 다수 꼴, 232차), 좌표 꼴은 코어 점 글(keysnap point)과 같은 수 꼴이라 네 언어 값도 그 꼴로 끝난다.
 * 자리 밖에 한글이 없는 틀이지만 자리 밖 글자가 좌표 꼴(': X '·', Y '·', Z ')이라 화면 번역층은 좌표 꼴 글만 잡는다 — 그 글은 번역층 밖 알림 칸에만 넣는다
 */
export const KEY_AT_TEXT = '{0}: X {1}, Y {2}, Z {3}';

/** 단위를 숨긴 모형에서도 복사·도움말에는 단위를 붙인 글(decimal 숫자 글만 바꾼다) */
export function withLengthUnit(text: string, d: UnitsDisplay = DEFAULT_UNITS): string {
  const value = text.trim();
  if (d.lengthFormat !== 'decimal' || !/^(~ )?-?\d+([.,]\d+)?$/.test(value)) return value;
  const symbol = LENGTH_SYMBOL[d.lengthUnit];
  return ATTACHED.has(d.lengthUnit) ? `${value}${symbol}` : `${value} ${symbol}`;
}

function powerUnit(name: string | null, power: 2 | 3, lengthUnit: LengthUnitName): { per: number; symbol: string } {
  const raw = typeof name === 'string' ? name.trim().toLowerCase() : '';
  if (power === 3 && VOLUME_EXTRA[raw]) return VOLUME_EXTRA[raw]!;
  const stem = raw.replace(/^(square|sq|cubic|cu)[_\s-]*/, '').replace(/[23²³]$/, '');
  // 551차: 전에는 적히지 않은 단위를 m·ft로 봐서 cm 모형의 작은 부피가 「~ 0.00 m³」였고, 같은 모형의 2020 이하 파일(cm³)과도 달랐다
  const base: LengthUnitName = ALIASES[stem] ?? lengthUnit;
  const symbols: Record<LengthUnitName, string> = { inch: 'in', feet: 'ft', yard: 'yd', mm: 'mm', cm: 'cm', m: 'm' };
  return { per: MM_PER[base] ** power, symbol: `${symbols[base]}${power === 2 ? '²' : '³'}` };
}

function formatPower(value: number, power: 2 | 3, d: UnitsDisplay, o: FormatOptions): string {
  if (!Number.isFinite(value)) return '';
  const unit = powerUnit(power === 2 ? d.areaUnit : d.volumeUnit, power, d.lengthUnit);
  const digits = precisionOf(power === 2 ? d.areaPrecision : d.volumePrecision, 2);
  const scaled = value / unit.per;
  const text = decimalText(scaled, digits);
  const mark = o.approx === false ? '' : approxMark(scaled, Number(text), (Number(o.tolerance) || 0) / unit.per);
  return `${mark}${text} ${unit.symbol}`;
}

/** 면적(mm²) → 모형 단위 글 */
export function formatArea(mm2: number, d: UnitsDisplay = DEFAULT_UNITS, o: FormatOptions = {}): string {
  return formatPower(mm2, 2, d, o);
}

/** 부피(mm³) → 모형 단위 글 */
export function formatVolume(mm3: number, d: UnitsDisplay = DEFAULT_UNITS, o: FormatOptions = {}): string {
  return formatPower(mm3, 3, d, o);
}

/** 각도(도) → 글 */
export function formatAngle(deg: number, d: UnitsDisplay = DEFAULT_UNITS, o: FormatOptions = {}): string {
  if (!Number.isFinite(deg)) return '';
  const digits = precisionOf(d.anglePrecision, 1);
  const text = decimalText(deg, digits);
  const mark = o.approx === false ? '' : approxMark(deg, Number(text), Number(o.tolerance) || 0);
  return `${mark}${text}°`;
}

/** 형식 이름(정보 탭용) */
export function unitsLabel(d: UnitsDisplay): string {
  const fmt = { decimal: '십진', architectural: '건축(피트·인치·분수)', engineering: '공학(소수 피트)', fractional: '분수 인치' }[d.lengthFormat];
  if (d.lengthFormat === 'decimal') {
    const name = { inch: '인치', feet: '피트', yard: '야드', mm: 'mm', cm: 'cm', m: 'm' }[d.lengthUnit];
    return `${name} · ${fmt} · 소수 ${precisionOf(d.lengthPrecision, 0)}자리`;
  }
  if (d.lengthFormat === 'engineering') return `${fmt} · 소수 ${precisionOf(d.lengthPrecision, 2)}자리`;
  return `${fmt} · 1/${2 ** precisionOf(d.lengthPrecision, 3)}"`;
}

/**
 * 측정값 칸(VCB)에 친 길이 글 → mm(못 읽으면 null). SketchUp 측정값 칸처럼 단위를 붙여 칠 수 있고, 단위가 없으면 모형 단위로 읽는다
 * (십진 → 길이 단위, 건축·분수 → 인치, 공학 → 피트). 받는 꼴: 1200 · 1200mm · 1.2 m · 120 cm · 1,5(소수 쉼표 — 점이 없을 때) ·
 * 5' · 5'6" · 5' 6 1/2" · 5'-6" · 6 1/2" · 3/4" · 48in · 4ft. 앞의 −는 반대 방향, 앞의 ~(칸에 보이던 반올림 표시)는 건너뛴다.
 * 쉼표: decimalComma(소수 쉼표를 쓰는 언어 — usesDecimalComma)면 소수점이다. 아니면 세 자리 묶음(1,500 · 12,345.5)은 천 단위 구분으로
 * 빼고(1,500을 1.5로 읽어 천 배 짧은 안내점을 찍지 않게), 그 밖의 쉼표(1,5)는 점이 없을 때 소수점으로 읽는다(commas).
 * 271차: 작은따옴표 천 단위(스위스 1'234.5 — 인치 표시 없는 세 자리 인치)는 피트·인치로 읽지 않고 거절한다(전에는 1피트 234.5인치 = 6261.1 mm로 넣었다).
 * 615차: 수와 분수는 사이를 띄우거나 `-`로 이었을 때만 함께 읽는다(6 1/2" · 6-1/2"). 전에는 붙은 숫자를 나눠 15/16"를 1 5/16", 11/2를 1 1/2로 읽었다. 「6 - 1/2」는 빼기로도 읽혀 받지 않는다.
 * 분수 앞의 수는 정수다(1.5/2와 1.5 1/2는 못 읽은 값)
 */
export function parseLength(text: string, d: UnitsDisplay = DEFAULT_UNITS, decimalComma = false): number | null {
  const [sign, rest] = signed(
    String(text ?? '')
      .trim()
      .toLowerCase()
      .replace(/[″“”]/g, '"')
      .replace(/[′‘’]/g, "'"),
  );
  const s = commas(rest, decimalComma);
  if (!s || /^\d{1,3}'\d{3}(?:\.\d*)?$/.test(s)) return null;
  // 442차: 지수 꼴(1.5e+01·1e-7 — 정보 탭 값 글이 아주 작은·큰 수를 보이는 꼴)도 읽는다(전에는 「e+01」이 단위 자리에 맞지 않아 못 읽은 값)
  const NUM = String.raw`(?:(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?)`;
  // 615차: 분수가 든 것(앞의 정수 · 분자 · 분모)이나 수 하나. 저마다 숫자를 끝까지 읽어, 글이 길어도 걸음은 길이에 비례한다
  const MIXED = String.raw`(?:(?:(\d+)(?: |-))?(\d+) ?/ ?(\d+)|(${NUM}))`;
  const mixed = ([whole, n, m, num]: readonly (string | undefined)[]): number | null => (m === undefined ? Number(num ?? 0) : Number(m) > 0 ? Number(whole ?? 0) + Number(n) / Number(m) : null);
  let mm: number | null = null;
  const fi = new RegExp(`^(${NUM}) ?(?:'|ft|feet|foot) ?(?:- ?)?(?:${MIXED} ?)?(?:"|in|inch|inches)?$`).exec(s);
  if (fi) {
    const inches = mixed(fi.slice(2));
    if (inches === null) return null;
    mm = (Number(fi[1]) * 12 + inches) * 25.4;
  } else {
    const nu = new RegExp(`^${MIXED} ?([a-z]+|"|')?$`).exec(s);
    const value = nu && mixed(nu.slice(1));
    if (!nu || value === null) return null;
    let unit: LengthUnitName;
    if (nu[5]) {
      const u = ALIASES[nu[5]];
      if (!u) return null;
      unit = u;
    } else unit = d.lengthFormat === 'decimal' ? d.lengthUnit : d.lengthFormat === 'engineering' ? 'feet' : 'inch';
    mm = value! * MM_PER[unit];
  }
  return Number.isFinite(mm) && Math.abs(mm) < 1e15 && !underflow(s) ? sign * mm : null;
}

/**
 * 측정값 칸(각도기)에 친 각도 글 → 도(못 읽으면 null). SketchUp 각도기처럼 도(34.1 · 34.1° · 34.1deg)나
 * 경사(높이:밑변 — 1:6은 atan(1/6) ≈ 9.46°)로 친다. 앞의 −는 반대쪽으로 돌기, 앞의 ~(칸에 보이던 반올림 표시)는 건너뛴다.
 * 쉼표는 parseLength와 같다: decimalComma면 소수점, 아니면 세 자리 묶음은 천 단위 구분, 그 밖의 쉼표는 점이 없을 때 소수점.
 */
export function parseAngle(text: string, decimalComma = false): number | null {
  const [sign, s] = signed(
    String(text ?? '')
      .trim()
      .toLowerCase(),
  );
  if (!s) return null;
  const num = (t: string): number | null => {
    const v = commas(t.trim(), decimalComma);
    return /^(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/.test(v) ? Number(v) : null; // 442차: 지수 꼴도(parseLength NUM과 같음)
  };
  let deg: number | null;
  const slope = /^([^:]+):([^:]+)$/.exec(s);
  if (slope) {
    const rise = num(slope[1]!);
    const run = num(slope[2]!);
    if (rise === null || run === null || (rise === 0 && run === 0)) return null;
    deg = (Math.atan2(rise, run) * 180) / Math.PI;
  } else deg = num(s.replace(/\s*(?:°|º|deg|degrees?)$/, ''));
  return deg !== null && Number.isFinite(deg) && Math.abs(deg) < 1e9 && !underflow(s) ? sign * deg : null;
}

/** 442차: 0 아닌 가수가 지수로 0이 되는 수(1e-400 — 배정밀도 밑으로 잦아듦)가 글에 있는지 — 「0」이 아니라 못 읽은 값으로 둔다(295차 기대 그대로) */
function underflow(s: string): boolean {
  // 615차: 숫자를 한 번에 끝까지 읽는다. 전에는 숫자의 가운데마다 다시 시작해 길이의 제곱으로 느렸다
  return (s.match(/[\d.]+(?:e[-+]?\d+)?/g) ?? []).some((t) => t.includes('e') && Number(t) === 0 && /[1-9]/.test(t.split('e')[0]!));
}

/**
 * 길이·각도 글 머리(271차 — parseLength·parseAngle 한 곳): 앞의 반올림 표시(~)와 부호(−·-는 반대 방향)를 뗀다 → [부호, 나머지].
 * 칸·측정 글은 반올림 표시가 부호 앞이라(formatLength 「~ -12 mm」 — 측정 띠 축 성분 dx·dy·dz) 전에는 그 글을 다시 붙여 넣으면 읽지 못했다.
 * 295차: 전각 ASCII 꼴(U+FF01~FF5E — 한국어·일본어 입력기의 전각 숫자·마침표·쉼표·빼기·단위 글자·따옴표)은 반각으로 읽는다(전에는 뜻이 분명한 「１２．５」를 못 읽은 값으로 버렸다)
 */
function signed(s: string): [number, string] {
  // 615차: 잇단 띄어쓰기는 하나로. 읽는 식마다 띄어쓰기를 여러 길로 나눠 보아, 긴 빈칸이 든 글에서 화면이 멈췄다
  s = s.replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/\s+/g, ' ');
  const m = /^(?:~\s*)?([-+−]?)\s*(?:~\s*)?/.exec(s)!;
  return [m[1] && m[1] !== '+' ? -1 : 1, s.slice(m[0].length)];
}

/**
 * 쉼표 풀기(parseLength·parseAngle 한 곳): decimalComma면 소수점이되, 세 자리 묶음 뒤에 소수점이 오는 글(정보 탭 범위 크기·좌표 — fmtNum은 화면 언어와 상관없이
 * ko-KR 꼴 「1,234.568」)은 천 단위로 뺀다(271차 — 전에는 독일어 화면에서 그 글을 읽지 못했다). 아니면 세 자리 묶음은 천 단위, 그 밖의 쉼표는 점이 없을 때 소수점
 */
function commas(s: string, decimalComma: boolean): string {
  if ((decimalComma ? /^\d{1,3}(?:,\d{3})+\./ : /^\d{1,3}(?:,\d{3})+(?![\d,])/).test(s)) s = s.replace(/^[\d,]+/, (m) => m.replace(/,/g, ''));
  return s.includes('.') ? s : s.replace(/,/g, '.');
}

/** 이 언어가 소수점으로 쉼표를 쓰는지(독일어 등 — 측정값 칸이 1,5를 1.5로 읽는다) */
export function usesDecimalComma(lang: string | null | undefined): boolean {
  try {
    return new Intl.NumberFormat(lang || undefined).formatToParts(1.5).find((p) => p.type === 'decimal')?.value === ',';
  } catch {
    return false;
  }
}
