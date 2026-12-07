// @vitest-environment jsdom
/**
 * 400차(399차 북쪽 각 꼴 — 기본값이 아닐 때만 그리는 행인데 글은 고정 자리로 반올림해 기본값 글로 보이는 자리): 재질 정보 「불투명도」.
 * 재질을 고르면 반투명(α < 0.999 — 재질 목록 「투명」 칩·닫힌 묶음·라벨 가림과 같은 문턱)일 때만 「불투명도」 행을 그리는데
 * 글은 정수 %(Math.round(α × 100))라, α 0.995~0.999 재질이 「100 %」(불투명 기본값 글 — 행이 있으니 반투명인데 글은 불투명)로,
 * 0 < α < 0.005 재질이 「0 %」로 보였다.
 * 고침(format.ts opacityText): 100 %·0 %에서 0.5 % 안이면 유효 숫자 둘까지 자리를 늘린다(6자리까지 — 399차·267차 꼴). 보통 값은 정수 % 그대로.
 * 예제 모형 문서 하나(createDoc)의 재질 색 α만 바꿔 selectionEntity의 행을 읽는다(앱은 세우지 않음).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { skpToScene } from '../../src/index';
import { createDoc, selectionEntity, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';

let doc: SkpDoc;

beforeAll(() => {
  const bytes = sampleSkpBytes(undefined, (s) => s);
  doc = createDoc(SAMPLE_NAME, bytes.length, { scene: skpToScene(bytes, { name: SAMPLE_NAME, outline: true }), ms: 1 });
});

/** 첫 재질의 α를 a로 두고 그 재질을 골라 「불투명도」 행 글(행이 없으면 undefined) */
function opacityRow(a: number): string | undefined {
  const m = doc.materials[0]!;
  m.color[3] = a;
  doc.selection = { kind: 'material', name: m.name };
  return selectionEntity(doc).extra?.find((r) => r.label === '불투명도')?.value;
}

describe('400차: 재질 「불투명도」 행 — 100 %·0 % 가까운 반투명 값의 반올림', () => {
  it('예제 모형에 재질이 있다(시험 입력 확인)', () => {
    expect(doc.materials.length).toBeGreaterThan(0);
  });

  it('100 %에서 0.5 % 안인 반투명 값은 「100 %」가 아니라 유효 숫자 둘까지', () => {
    const cases: [number, string][] = [
      [0.996, '99.6 %'],
      [0.997, '99.7 %'],
      [0.998, '99.8 %'],
      [0.9985, '99.85 %'],
      [0.9989, '99.89 %'],
      [0.99899, '99.9 %'],
    ];
    expect(cases.map(([a]) => [a, opacityRow(a)])).toEqual(cases);
  });

  it('0 %에서 0.5 % 안인 값은 「0 %」가 아니라 유효 숫자 둘까지(6자리까지)', () => {
    const cases: [number, string][] = [
      [0.004, '0.4 %'],
      [0.001, '0.1 %'],
      [0.0001, '0.01 %'],
      [0.000001, '0.0001 %'],
    ];
    expect(cases.map(([a]) => [a, opacityRow(a)])).toEqual(cases);
  });

  it('보통 값(0.6~99.4 %)은 옛 글(정수 %) 그대로', () => {
    const got: [number, string | undefined][] = [];
    const want: [number, string][] = [];
    for (let i = 6; i <= 994; i++) {
      const a = i / 1000;
      got.push([a, opacityRow(a)]);
      want.push([a, `${Math.round(a * 100)} %`]);
    }
    expect(got).toEqual(want);
  });

  it('불투명(α ≥ 0.999)이면 행이 없다 — 문턱 그대로', () => {
    const alphas = [0.999, 0.9995, 1];
    expect(alphas.map((a) => [a, opacityRow(a)])).toEqual(alphas.map((a) => [a, undefined]));
  });

  it('자기 확인: 옛 글(정수 %)은 위 반투명 값을 「100 %」·「0 %」로 냈다', () => {
    for (const a of [0.996, 0.997, 0.998, 0.9985, 0.9989, 0.99899]) expect(`${Math.round(a * 100)} %`, `${a}`).toBe('100 %');
    for (const a of [0.004, 0.001, 0.0001, 0.000001]) expect(`${Math.round(a * 100)} %`, `${a}`).toBe('0 %');
  });
});
