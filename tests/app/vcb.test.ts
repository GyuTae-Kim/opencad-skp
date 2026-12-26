// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Vcb, vcbStartKey, type VcbKind } from '../../src/app/vcb';
import { DEFAULT_UNITS, parseAngle, parseLength, usesDecimalComma, type UnitsDisplay } from '../../src/app/units';

const ARCH: UnitsDisplay = { ...DEFAULT_UNITS, lengthUnit: 'inch', lengthFormat: 'architectural', lengthPrecision: 3 };
const CM: UnitsDisplay = { ...DEFAULT_UNITS, lengthUnit: 'cm' };
const ENG: UnitsDisplay = { ...DEFAULT_UNITS, lengthUnit: 'feet', lengthFormat: 'engineering', lengthPrecision: 2 };
/** 못 읽은 값 알림(245차 — 받는 꼴의 예시를 든 글, WCAG 3.3.3. 전에는 「길이를 읽지 못했습니다」·「각도를 읽지 못했습니다」뿐 — 예시가 들어가는지는 inputerror245) */
const BAD_LENGTH = '길이를 읽지 못했습니다 — 수로 치세요(예: 1200 · 1.2 m · 5\'6")';
const BAD_ANGLE = '각도를 읽지 못했습니다 — 도나 경사로 치세요(예: 30 · 22.5° · 1:6)';

afterEach(() => {
  document.body.replaceChildren();
});

describe('측정값 칸 글 읽기(parseLength → mm)', () => {
  it('단위가 없으면 모형 단위: 십진은 길이 단위, 건축·분수는 인치, 공학은 피트', () => {
    expect(parseLength('1200')).toBe(1200);
    expect(parseLength('120', CM)).toBe(1200);
    expect(parseLength('10', ARCH)).toBeCloseTo(254, 9);
    expect(parseLength('2', ENG)).toBeCloseTo(609.6, 9);
  });

  it('단위를 붙여도 되고, 소수 쉼표·앞의 빼기(반대쪽)를 읽는다', () => {
    expect(parseLength('1200mm', ARCH)).toBe(1200);
    expect(parseLength('1.2 m')).toBe(1200);
    expect(parseLength('120 cm')).toBe(1200);
    expect(parseLength('1,5 m')).toBe(1500);
    expect(parseLength('-300')).toBe(-300);
    expect(parseLength('48in')).toBeCloseTo(1219.2, 9);
    expect(parseLength('4ft')).toBeCloseTo(1219.2, 9);
  });

  it('피트·인치·분수(건축 단위 꼴)', () => {
    expect(parseLength("5'")).toBeCloseTo(1524, 9);
    expect(parseLength('5\'6"')).toBeCloseTo(1676.4, 9);
    expect(parseLength('5\' 6 1/2"')).toBeCloseTo(1689.1, 9);
    expect(parseLength('5\'-6"')).toBeCloseTo(1676.4, 9);
    expect(parseLength('6 1/2"')).toBeCloseTo(165.1, 9);
    expect(parseLength('3/4', ARCH)).toBeCloseTo(19.05, 9);
  });

  // 615차: 붙은 숫자를 나눠 15/16"를 1 5/16", 11/2를 1 1/2로 읽었다
  it('분수: 1/2 ~ 63/64과, 그 앞에 0 ~ 24를 띄우거나 -로 붙인 것이 모두 적힌 대로다', () => {
    const wrong: string[] = [];
    let seen = 0;
    /** want: 64분의 몇 인치인가 */
    const see = (t: string, want: number, d = ARCH): void => { seen++; const got = parseLength(t, d); if (got === null || Math.abs(got - (want * 25.4) / 64) > 1e-9) wrong.push(`${t} → ${got === null ? got : got / 25.4}`); };
    for (const den of [2, 4, 8, 16, 32, 64]) for (let n = 1; n < den; n += 2) {
      const part = (64 / den) * n;
      for (const t of [`${n}/${den}`, `${n}/${den}"`, `${n} / ${den} in`, `-0 ${n}/${den}`.slice(1)]) see(t, part);
      for (let w = 0; w <= 24; w++) {
        for (const t of [`${w} ${n}/${den}`, `${w}-${n}/${den}"`]) see(t, 64 * w + part);
        if (w < 12) for (const t of [`5' ${w} ${n}/${den}"`, `5'-${w}-${n}/${den}"`, `5'${w} ${n}/${den}`, `5 ft ${w} ${n}/${den} in`]) see(t, 64 * (60 + w) + part);
      }
      see(`5'${n}/${den}"`, 64 * 60 + part);
      see(`5' ${n}/${den}"`, 64 * 60 + part);
    }
    // 위가 아래보다 큰 분수
    for (const [t, want] of [['11/2', 5.5], ['23/4 in', 5.75], ['5\'11/2"', 65.5], ['35/8', 4.375]] as const) see(t, 64 * want);
    expect(wrong).toEqual([]);
    expect(seen).toBe(63 * (4 + 25 * 2 + 12 * 4 + 2) + 4);
    expect(parseLength('12/3 mm')).toBe(4);
    // 분수 앞의 소수, 0으로 나눔, 빼기로도 읽히는 것
    for (const t of ['1.5/2', '1.5 1/2', '1 1/0', '6 - 1/2', '1/2/3', '1/2 3', '3 1 1/2']) expect(parseLength(t, ARCH), t).toBeNull();
  });

  // 615차: 숫자를 나눠 읽으며 되짚어 길이의 제곱으로 느렸다(2.6초). 붙여 넣으면 화면이 멈췄다
  it('4만 자의 글도 바로 읽거나 거절한다', () => {
    const n = 40_000;
    for (const [t, want] of [['0'.repeat(n), 0], ['0'.repeat(n) + ' mm', 0], ['1'.repeat(n) + '!', null], ['1'.repeat(n) + ' feet', null], ['1'.repeat(n) + '/2', null], [`1${' '.repeat(n)}!`, null], [`1${' '.repeat(n)}mm`, 1], [`5'${' '.repeat(2000)}!`, null], ['.1'.repeat(n / 2), null]] as const) expect(parseLength(t), `${t.slice(0, 4)}… ${t.slice(-4)}`).toBe(want);
    for (const [t, want] of [['0'.repeat(n), 0], ['1'.repeat(n) + '!', null], [`1${' '.repeat(n)}1`, null], [`1${' '.repeat(n)}°`, 1]] as const) expect(parseAngle(t), `각도 ${t.slice(0, 4)}… ${t.slice(-4)}`).toBe(want);
  }, 2000);

  it('쉼표: 세 자리 묶음은 천 단위 구분, 그 밖은 소수 쉼표 — 소수 쉼표 언어는 늘 소수점', () => {
    expect(parseLength('1,500')).toBe(1500);
    expect(parseLength('1,500 mm')).toBe(1500);
    expect(parseLength('12,345.5')).toBe(12345.5);
    expect(parseLength('1,234,567')).toBe(1234567);
    expect(parseLength('1,5')).toBe(1.5);
    expect(parseLength('12,3456')).toBe(12.3456);
    expect(parseLength('-1,500')).toBe(-1500);
    expect(parseLength('1,500', DEFAULT_UNITS, true)).toBe(1.5);
    expect(parseLength('1,5 m', DEFAULT_UNITS, true)).toBe(1500);
    expect(usesDecimalComma('de')).toBe(true);
    for (const l of ['ko', 'en', 'ja', 'zh-CN']) expect(usesDecimalComma(l), l).toBe(false);
    // 빈 lang·null은 실행 환경의 기본 지역을 따른다(Node는 셸의 LC_ALL·LANG — 500차 실측 `LC_ALL=de_DE.UTF-8`이면 de-DE·「1,5」).
    // 전에는 false로 못 박아 소수 쉼표 지역 셸에서 이 시험만 실패했다(339차 판단 거리). 기본 지역 이름을 적어 부른 값과 같은지만 본다.
    const host = new Intl.NumberFormat().resolvedOptions().locale;
    for (const l of ['', null]) expect(usesDecimalComma(l), String(l)).toBe(usesDecimalComma(host));
  });

  it('칸에 보이던 반올림 표시(~)는 건너뛴다', () => {
    expect(parseLength('~ 2852 mm')).toBe(2852);
    expect(parseLength('~1.5 m')).toBe(1500);
  });

  it('못 읽는 글은 null', () => {
    for (const t of ['', ' ', 'abc', '.', '1/0', '12 xyz', '--3', '1..2', '1,500,5', '~']) expect(parseLength(t), t).toBeNull();
  });
});

describe('측정값 칸(Vcb)', () => {
  const make = (onSubmit = vi.fn((_value: number, _kind: VcbKind): string | null => null)) => {
    const onClearGuides = vi.fn();
    const returnFocus = vi.fn();
    const vcb = new Vcb({ onSubmit, onClearGuides, returnFocus });
    document.body.append(vcb.el);
    vcb.show(true);
    return { vcb, onSubmit, onClearGuides, returnFocus };
  };
  const key = (el: Element, k: string): KeyboardEvent => {
    const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true });
    el.dispatchEvent(e);
    return e;
  };

  it('숫자·소수점·쉼표·빼기(수정 키 없이)만 칸을 연다', () => {
    for (const k of ['0', '7', '.', ',', '-']) expect(vcbStartKey({ key: k, ctrlKey: false, metaKey: false, altKey: false }), k).toBe(true);
    for (const k of ['a', 'Enter', 'F', 'Escape', '+']) expect(vcbStartKey({ key: k, ctrlKey: false, metaKey: false, altKey: false }), k).toBe(false);
    expect(vcbStartKey({ key: '1', ctrlKey: true, metaKey: false, altKey: false })).toBe(false);
  });

  it('지금 길이를 보이고, 친 첫 글자부터 입력해 Enter로 넣는다(모형 단위 → mm)', () => {
    const { vcb, onSubmit, returnFocus } = make();
    vcb.setUnits(CM);
    vcb.setLive('60 cm');
    expect(vcb.input.value).toBe('60 cm');
    expect(vcb.input.inputMode).toBe('');
    vcb.begin('9');
    expect(document.activeElement).toBe(vcb.input);
    expect(vcb.input.value).toBe('9');
    vcb.input.value = '90';
    // 입력 중에는 지금 길이로 덮지 않는다
    vcb.setLive('61 cm');
    expect(vcb.input.value).toBe('90');
    vcb.el.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(onSubmit).toHaveBeenCalledWith(900, 'length');
    expect(returnFocus).toHaveBeenCalledTimes(1);
    expect(vcb.editing).toBe(false);
    expect(vcb.input.value).toBe('61 cm');
  });

  it('단위·종류와 상관없이 글 자판(inputmode 없음): 소수 자판에 없을 수 있는 앞의 −(반대쪽)·경사 1:6·단위 글자를 친다', () => {
    const { vcb, onSubmit } = make();
    for (const u of [DEFAULT_UNITS, CM, ENG, ARCH]) {
      vcb.setUnits(u);
      for (const kind of ['length', 'angle'] as const) {
        vcb.setKind(kind);
        expect(vcb.input.getAttribute('inputmode'), `${u.lengthFormat} ${u.lengthUnit} ${kind}`).toBeNull();
        expect(vcb.input.inputMode).toBe('');
      }
    }
    // 손가락 기기는 커서가 없어 다 잰 결과의 방향으로 넣으므로, 반대쪽은 앞의 −로만 친다
    vcb.setUnits(DEFAULT_UNITS);
    vcb.setKind('length');
    vcb.begin('-');
    vcb.input.value = '-300';
    vcb.submit();
    expect(onSubmit).toHaveBeenLastCalledWith(-300, 'length');
    vcb.begin('1');
    vcb.input.value = '1.2 m';
    vcb.submit();
    expect(onSubmit).toHaveBeenLastCalledWith(1200, 'length');
    vcb.setKind('angle');
    vcb.begin('-');
    vcb.input.value = '-1:12';
    vcb.submit();
    expect(onSubmit.mock.lastCall?.[0]).toBeCloseTo((-Math.atan2(1, 12) * 180) / Math.PI, 12);
    expect(onSubmit.mock.lastCall?.[1]).toBe('angle');
    vcb.begin('1');
    vcb.input.value = '1:6';
    vcb.submit();
    expect(onSubmit.mock.lastCall?.[0]).toBeCloseTo((Math.atan2(1, 6) * 180) / Math.PI, 12);
  });

  it('못 읽거나 넣지 못하면 알림(입력은 그대로), Esc는 입력만 그만둔다(창으로 보내지 않음)', () => {
    const { vcb, returnFocus } = make(vi.fn(() => '커서를 잴 방향으로 옮긴 뒤 치세요'));
    vcb.setLive('100 mm');
    vcb.begin('x');
    vcb.submit();
    const msg = vcb.el.querySelector<HTMLElement>('.vcb-msg')!;
    expect(msg.hidden).toBe(false);
    expect(msg.textContent).toBe(BAD_LENGTH);
    expect(vcb.input.hasAttribute('aria-invalid')).toBe(true);
    vcb.input.value = '250';
    vcb.submit();
    expect(msg.textContent).toBe('커서를 잴 방향으로 옮긴 뒤 치세요');
    expect(vcb.input.value).toBe('250');
    const outside = vi.fn();
    window.addEventListener('keydown', outside);
    const e = key(vcb.input, 'Escape');
    window.removeEventListener('keydown', outside);
    expect(e.defaultPrevented).toBe(true);
    expect(outside).not.toHaveBeenCalled();
    expect(vcb.input.value).toBe('100 mm');
    expect(msg.hidden).toBe(true);
    expect(returnFocus).toHaveBeenCalledTimes(1);
  });

  it('잘못된 값이면 칸이 aria-invalid="true"(빈 글은 ARIA에서 false라 화면 읽기에 전해지지 않음 — 161차), 글을 고치거나 Esc·넣음·종류 바꿈·숨김이면 뺀다', () => {
    const { vcb, onSubmit } = make(vi.fn((value: number, _kind: VcbKind): string | null => (value === 0 ? '0이 아닌 길이를 치세요' : null)));
    const msg = vcb.el.querySelector<HTMLElement>('.vcb-msg')!;
    const invalid = (): string | null => vcb.input.getAttribute('aria-invalid');
    // 설명은 칸 옆 알림 글(role=status)
    expect(vcb.input.getAttribute('aria-describedby')).toBe(msg.id);
    expect(msg.getAttribute('role')).toBe('status');
    expect(invalid()).toBeNull();
    // 못 읽는 글
    vcb.begin('x');
    vcb.submit();
    expect(msg.textContent).toBe(BAD_LENGTH);
    expect(invalid()).toBe('true');
    // 글을 고치면 알림과 함께 뺀다
    vcb.input.dispatchEvent(new Event('input'));
    expect(invalid()).toBeNull();
    // 보이던 지금 값 그대로(친 것이 없음)
    vcb.setLive('100 mm');
    vcb.input.value = '100 mm';
    vcb.submit();
    expect(msg.textContent).toBe('길이를 치세요');
    expect(invalid()).toBe('true');
    // Esc는 입력을 그만두고 뺀다
    key(vcb.input, 'Escape');
    expect(invalid()).toBeNull();
    // 읽었지만 넣지 못한 까닭(측정 도구가 돌려준 글)
    vcb.begin('0');
    vcb.submit();
    expect(onSubmit).toHaveBeenLastCalledWith(0, 'length');
    expect(msg.textContent).toBe('0이 아닌 길이를 치세요');
    expect(invalid()).toBe('true');
    // 넣으면 없음
    vcb.begin('2');
    vcb.input.value = '250';
    vcb.submit();
    expect(onSubmit).toHaveBeenLastCalledWith(250, 'length');
    expect(invalid()).toBeNull();
    // 각도기로 바꾸면 뺀다, 각도도 같은 규칙
    vcb.begin('x');
    vcb.submit();
    expect(invalid()).toBe('true');
    vcb.setKind('angle');
    expect(invalid()).toBeNull();
    vcb.begin('x');
    vcb.submit();
    expect(msg.textContent).toBe(BAD_ANGLE);
    expect(invalid()).toBe('true');
    // 칸이 숨으면(측정 끝) 뺀다
    vcb.show(false);
    expect(invalid()).toBeNull();
    expect(msg.hidden).toBe(true);
  });

  it('보이던 지금 길이를 그대로 넣으면(칸만 누르고 Enter) 넣지 않고 알린다', () => {
    const { vcb, onSubmit } = make();
    vcb.setLive('~ 3728 mm');
    vcb.input.dispatchEvent(new Event('focus'));
    expect(vcb.editing).toBe(true);
    vcb.submit();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(vcb.el.querySelector<HTMLElement>('.vcb-msg')!.textContent).toBe('길이를 치세요');
  });

  it('쉼표는 화면 언어를 따른다(한국어 1,500 = 천오백, 독일어 1,5 = 1.5)', () => {
    const { vcb, onSubmit } = make();
    const lang = document.documentElement.lang;
    try {
      document.documentElement.lang = 'ko';
      vcb.begin('1');
      vcb.input.value = '1,500';
      vcb.submit();
      expect(onSubmit).toHaveBeenLastCalledWith(1500, 'length');
      document.documentElement.lang = 'de';
      vcb.begin('1');
      vcb.input.value = '1,500';
      vcb.submit();
      expect(onSubmit).toHaveBeenLastCalledWith(1.5, 'length');
      // 각도도 같은 쉼표 규칙(독일어 22,5 = 22.5°)
      vcb.setKind('angle');
      vcb.begin('2');
      vcb.input.value = '22,5';
      vcb.submit();
      expect(onSubmit).toHaveBeenLastCalledWith(22.5, 'angle');
    } finally {
      document.documentElement.lang = lang;
    }
  });

  it('건축·분수 단위도 같은 글 자판, 안내점이 있으면 지우기 단추', () => {
    const { vcb, onClearGuides } = make();
    vcb.setUnits(ARCH);
    expect(vcb.input.inputMode).toBe('');
    const clear = vcb.el.querySelector<HTMLButtonElement>('.vcb-clear')!;
    expect(clear.hidden).toBe(true);
    vcb.setGuides(3);
    expect(clear.hidden).toBe(false);
    // 244차(WCAG 2.5.3): 이름은 보이는 글(「안내점 3」 — 따로 단 이름 없음), 무엇을 하는지는 풀이(title). 전에는 풀이가 이름이라 영어·중국어·독일어에서 보이는 글을 품지 않았다(labelname244)
    expect(clear.hasAttribute('aria-label')).toBe(false);
    expect(clear.textContent).toBe('안내점 3');
    expect(clear.title).toBe('안내점 3개 지우기');
    clear.click();
    expect(onClearGuides).toHaveBeenCalledTimes(1);
    expect(clear.hidden).toBe(true);
    // 숨기면 입력을 그만두고 begin은 아무것도 하지 않는다
    vcb.show(false);
    vcb.begin('5');
    expect(document.activeElement).not.toBe(vcb.input);
  });

  it('안내선이 있으면 그 수, 안내점과 함께면 모두 지우기', () => {
    const { vcb } = make();
    const clear = vcb.el.querySelector<HTMLButtonElement>('.vcb-clear')!;
    vcb.setGuides(0, 2);
    expect(clear.hidden).toBe(false);
    expect(clear.textContent).toBe('안내선 2');
    expect(clear.title).toBe('안내선 2개 지우기');
    vcb.setGuides(1, 2);
    expect(clear.textContent).toBe('안내 3');
    expect(clear.title).toBe('안내점 1개와 안내선 2개 지우기');
    // 244차: 이름은 보이는 글(풀이 「안내점 1개와 안내선 2개 지우기」는 보이는 「안내 3」을 품지 않았다 — 다섯 언어 모두)
    expect(clear.hasAttribute('aria-label')).toBe(false);
    vcb.setGuides(0, 0);
    expect(clear.hidden).toBe(true);
  });

  it('고른 안내가 있으면 그 하나를 지우는 단추(없으면 숨김 — 휴대폰 검사는 보이는 단추만 잰다)', () => {
    const onDeleteGuide = vi.fn();
    const vcb = new Vcb({ onSubmit: () => null, onClearGuides: vi.fn(), onDeleteGuide });
    document.body.append(vcb.el);
    vcb.show(true);
    const del = vcb.el.querySelector<HTMLButtonElement>('.vcb-del')!;
    expect(del.hidden).toBe(true);
    expect(vcb.selectedShown).toBe(false);
    vcb.setSelected('line');
    expect(del.hidden).toBe(false);
    expect(del.getAttribute('aria-label')).toBe('고른 안내선 지우기');
    expect(del.title).toBe('고른 안내선 지우기 (Delete)');
    vcb.setSelected('point');
    expect(del.getAttribute('aria-label')).toBe('고른 안내점 지우기');
    del.click();
    expect(onDeleteGuide).toHaveBeenCalledTimes(1);
    expect(del.hidden).toBe(true);
    vcb.setSelected(null);
    expect(vcb.selectedShown).toBe(false);
  });

  it('키보드로 누른 안내 수 ✕·휴지통이 숨으면 초점을 측정 띠 안은 되돌리기(반대 동작)로, 밖은 3D 보기로(150차 — 문서로 빠지지 않게)', () => {
    const canvas = document.createElement('canvas');
    canvas.tabIndex = 0;
    const onClearGuides = vi.fn();
    const onDeleteGuide = vi.fn();
    const vcb = new Vcb({ onSubmit: () => null, onClearGuides, onDeleteGuide, view: () => canvas });
    // 측정 도구 조각이 붙이는 되돌리기(mountUndo 꼴 — 휴지통 앞, 지운 뒤에는 되돌릴 것이 있어 보임. 띠 밖에서는 CSS로 숨음)
    const undo = document.createElement('button');
    undo.className = 'vcb-btn vcb-undo';
    vcb.el.insertBefore(undo, vcb.el.querySelector('.vcb-del'));
    const clear = vcb.el.querySelector<HTMLButtonElement>('.vcb-clear')!;
    const del = vcb.el.querySelector<HTMLButtonElement>('.vcb-del')!;
    document.body.append(canvas, vcb.el);
    vcb.show(true);
    // 넓은 화면(칸이 3D 보기 오른쪽 아래 — 띠 밖): 안내 수 ✕·휴지통 → 3D 보기(jsdom은 focus fixup을 하지 않아 고치기 전에는 숨은 버튼에 초점이 남는다)
    vcb.setGuides(3);
    clear.focus();
    clear.click();
    expect(onClearGuides).toHaveBeenCalledTimes(1);
    expect(clear.hidden).toBe(true);
    expect(document.activeElement).toBe(canvas);
    vcb.setSelected('point');
    del.focus();
    del.click();
    expect(onDeleteGuide).toHaveBeenCalledTimes(1);
    expect(del.hidden).toBe(true);
    expect(document.activeElement).toBe(canvas);
    // 측정 띠 안(휴대폰·좁은 창): 지운 안내를 되살리는 되돌리기로
    const bar = document.createElement('div');
    bar.className = 'measure-bar';
    document.body.append(bar);
    bar.append(vcb.el);
    vcb.setGuides(2, 1);
    clear.focus();
    clear.click();
    expect(document.activeElement).toBe(undo);
    vcb.setSelected('line');
    del.focus();
    del.click();
    expect(document.activeElement).toBe(undo);
    // 되돌리기가 숨었으면 3D 보기로(그 버튼에서 친 키로 숨어도 — 숨기는 줄에서 본다)
    undo.hidden = true;
    vcb.setSelected('line');
    del.focus();
    vcb.setSelected(null);
    expect(document.activeElement).toBe(canvas);
    // 초점이 그 버튼에 없으면(입력 칸·문서) 그대로
    vcb.setGuides(1);
    vcb.input.focus();
    vcb.setGuides(0);
    expect(document.activeElement).toBe(vcb.input);
    vcb.input.blur();
    vcb.setSelected('point');
    vcb.setSelected(null);
    expect(document.activeElement).toBe(document.body);
  });

  it('각도기: 라벨·안내가 각도로 바뀌고, 도·경사(1:6)를 읽어 넘긴다(글 자판 그대로)', () => {
    const { vcb, onSubmit } = make();
    vcb.setUnits(ARCH);
    expect(vcb.input.inputMode).toBe('');
    vcb.setLive('120 mm');
    vcb.setKind('angle');
    expect(vcb.kind).toBe('angle');
    expect(vcb.el.querySelector('.vcb-label')?.textContent).toBe('각도');
    expect(vcb.el.querySelector('.vcb-btn')?.getAttribute('aria-label')).toBe('각도 넣기');
    // 각도도 글 자판(경사 1:6의 :·앞의 −), 앞 도구의 길이 글은 지운다
    expect(vcb.input.inputMode).toBe('');
    expect(vcb.input.value).toBe('');
    vcb.setLive('45.0°');
    vcb.input.dispatchEvent(new Event('focus'));
    vcb.submit();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(vcb.el.querySelector<HTMLElement>('.vcb-msg')!.textContent).toBe('각도를 치세요');
    vcb.input.value = '30';
    vcb.submit();
    expect(onSubmit).toHaveBeenLastCalledWith(30, 'angle');
    vcb.begin('1');
    vcb.input.value = '1:6';
    vcb.submit();
    expect(onSubmit.mock.lastCall?.[0]).toBeCloseTo((Math.atan(1 / 6) * 180) / Math.PI, 12);
    vcb.begin('x');
    vcb.submit();
    expect(vcb.el.querySelector<HTMLElement>('.vcb-msg')!.textContent).toBe(BAD_ANGLE);
    // 줄자로 돌아오면 길이 칸(자판은 그대로 글 자판)
    vcb.setKind('length');
    expect(vcb.el.querySelector('.vcb-label')?.textContent).toBe('길이');
    expect(vcb.input.inputMode).toBe('');
    expect(vcb.el.querySelector<HTMLElement>('.vcb-msg')!.hidden).toBe(true);
  });
});

describe('측정값 칸 각도 읽기(parseAngle → 도)', () => {
  it('도(기호를 붙여도 된다)·경사 높이:밑변·앞의 빼기·반올림 표시', () => {
    expect(parseAngle('34.1')).toBeCloseTo(34.1, 12);
    expect(parseAngle('34.1°')).toBeCloseTo(34.1, 12);
    expect(parseAngle(' 90 deg ')).toBe(90);
    expect(parseAngle('~ 45.0°')).toBe(45);
    expect(parseAngle('-30')).toBe(-30);
    expect(parseAngle('−30')).toBe(-30);
    expect(parseAngle('1:6')).toBeCloseTo((Math.atan2(1, 6) * 180) / Math.PI, 12);
    expect(parseAngle('6:12')).toBeCloseTo(26.565051177, 8);
    expect(parseAngle('1:0')).toBe(90);
    expect(parseAngle('-1:1')).toBeCloseTo(-45, 12);
  });

  it('쉼표: 소수 쉼표 언어는 소수점, 아니면 세 자리 묶음만 천 단위(점이 없으면 소수점)', () => {
    expect(parseAngle('22,5')).toBe(22.5);
    expect(parseAngle('22,5', true)).toBe(22.5);
    expect(parseAngle('1,080')).toBe(1080);
    expect(parseAngle('1,080', true)).toBeCloseTo(1.08, 12);
    expect(parseAngle('1,5:6', true)).toBeCloseTo((Math.atan2(1.5, 6) * 180) / Math.PI, 12);
  });

  it('못 읽는 글은 null', () => {
    for (const t of ['', 'abc', '0:0', '1:2:3', '12 mm', '1/2', ':6', '--5']) expect(parseAngle(t), t).toBeNull();
  });
});

describe('222차: 고치지 않고 Enter를 거듭해 같은 알림이 나오면 알림 칸만 한 프레임 비웠다 다시 넣는다(role=status는 같은 글로 바뀌면 다시 알리지 않음 — WCAG 4.1.3), 칸이 스스로 거두는 알림은 다시 넣지 않는다', () => {
  /** 다음 프레임 목록(requestAnimationFrame — 시험이 넘긴다) */
  const frames = new Map<number, FrameRequestCallback>();
  let ids = 0;
  const flush = (): void => {
    const list = [...frames.values()];
    frames.clear();
    for (const cb of list) cb(0);
  };
  beforeEach(() => {
    frames.clear();
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => (frames.set(++ids, cb), ids));
    vi.stubGlobal('cancelAnimationFrame', (id: number) => void frames.delete(id));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('못 읽은 값·넣지 못한 값·친 것이 없음을 거듭 Enter하면 비웠다 다음 프레임에(칸은 보이고 aria-invalid 그대로) — 종류 바꿈·Esc로 거두면 다시 넣지 않고, 글을 고친 뒤는 곧바로', () => {
    const vcb = new Vcb({ onSubmit: vi.fn(() => '커서를 잴 방향으로 옮긴 뒤 치세요'), onClearGuides: vi.fn(), returnFocus: vi.fn() });
    document.body.append(vcb.el);
    vcb.show(true);
    const msg = vcb.el.querySelector<HTMLElement>('.vcb-msg')!;
    vcb.setLive('100 mm');
    vcb.begin('x');
    vcb.submit();
    expect([msg.textContent, msg.hidden, frames.size]).toEqual([BAD_LENGTH, false, 0]);
    // 고치지 않고 Enter 거듭: 같은 알림 — 비우고 다음 프레임에 다시(고치기 전에는 글이 그대로라 읽히지 않았다)
    vcb.submit();
    expect([msg.textContent, msg.hidden, vcb.input.getAttribute('aria-invalid'), frames.size]).toEqual(['', false, 'true', 1]);
    flush();
    expect(msg.textContent).toBe(BAD_LENGTH);
    // 읽었지만 넣지 못한 까닭(측정 도구가 돌려준 글)도 처음은 곧바로, 거듭은 같은 꼴
    vcb.input.value = '250';
    vcb.submit();
    expect([msg.textContent, frames.size]).toEqual(['커서를 잴 방향으로 옮긴 뒤 치세요', 0]);
    vcb.submit();
    expect([msg.textContent, frames.size]).toEqual(['', 1]);
    // 비운 사이 칸이 스스로 거두면(각도기로 바꿈) 그 프레임도 거둔다 — 각도 칸에 길이 알림을 다시 넣지 않는다
    vcb.setKind('angle');
    flush();
    expect([msg.textContent, msg.hidden, frames.size]).toEqual(['', true, 0]);
    // 거둔 뒤 같은 틀린 글은 곧바로(앞 글은 빈 글), 글을 고치면(input — 거둠) 다시 곧바로
    vcb.begin('x');
    vcb.submit();
    expect([msg.textContent, frames.size]).toEqual([BAD_ANGLE, 0]);
    vcb.input.dispatchEvent(new Event('input'));
    expect(msg.hidden).toBe(true);
    vcb.submit();
    expect([msg.textContent, msg.hidden, frames.size]).toEqual([BAD_ANGLE, false, 0]);
    // 친 것이 없음(「각도를 치세요」)도 거듭은 같은 꼴, 비운 사이 Esc(입력 그만두기)로 거두면 다시 넣지 않는다
    vcb.input.value = '';
    vcb.submit();
    expect([msg.textContent, frames.size]).toEqual(['각도를 치세요', 0]);
    vcb.submit();
    expect([msg.textContent, frames.size]).toEqual(['', 1]);
    vcb.cancel();
    flush();
    expect([msg.textContent, msg.hidden, vcb.input.hasAttribute('aria-invalid'), frames.size]).toEqual(['', true, false, 0]);
  });
});
