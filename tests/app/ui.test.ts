import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { computeFrame, defaultCamera, projectToScreen, type CameraState } from 'opencad-viewer3d/camera';
import { keyAction } from '../../src/app/keys';
import {
  LAYOUT_KEY,
  PANEL_WIDTH_DEFAULT,
  PANEL_WIDTH_MAX,
  PANEL_WIDTH_MIN,
  SHEET_DEFAULT,
  clampPanelWidth,
  clampSheetFraction,
  readLayout,
  storeLayout,
} from '../../src/app/layout';
import { THEME_CHOICES, applyThemeChoice, themeChoiceOf } from '../../src/app/theme';
import { cameraForBox, keepViewOnHeightChange } from '../../src/app/view';

describe('Esc 차례·열기 키', () => {
  const base = { hasDoc: true };
  it('측정 중: 점이 있으면 뷰어가 지우고, 없으면(두 번째 Esc) 측정을 끈다', () => {
    expect(keyAction({ ...base, key: 'Escape', measureMode: true, measurePoints: 2 })).toEqual({ kind: 'viewer' });
    expect(keyAction({ ...base, key: 'Escape', measureMode: true, measurePoints: 0 })).toEqual({ kind: 'measureOff' });
    expect(keyAction({ ...base, key: 'Escape', measureMode: false, measurePoints: 0 })).toEqual({ kind: 'clearSelection' });
  });

  it('여는 중이면 Esc로 취소, Ctrl/⌘+O는 문서가 없어도 열기', () => {
    expect(keyAction({ key: 'Escape', busy: true })).toEqual({ kind: 'cancelOpen' });
    expect(keyAction({ key: 'o', ctrl: true })).toEqual({ kind: 'open' });
    expect(keyAction({ key: 'O', meta: true })).toEqual({ kind: 'open' });
    expect(keyAction({ key: 'o', ctrl: true, alt: true })).toBeNull();
    expect(keyAction({ key: 'o', ctrl: true, editable: true })).toBeNull();
    expect(keyAction({ key: 'o' })).toBeNull();
  });
});

describe('테마 고르기', () => {
  it('시스템 설정 따르기로 되돌리면 기억을 지운다', () => {
    expect(THEME_CHOICES.map((c) => c.choice)).toEqual(['system', 'light', 'dark']);
    expect(themeChoiceOf(null)).toBe('system');
    expect(themeChoiceOf('dark')).toBe('dark');
    expect(applyThemeChoice('system', true)).toEqual({ stored: null, theme: 'dark' });
    expect(applyThemeChoice('system', false)).toEqual({ stored: null, theme: 'light' });
    expect(applyThemeChoice('light', true)).toEqual({ stored: 'light', theme: 'light' });
  });
});

describe('패널 크기', () => {
  it('폭은 240~720px, 창 폭의 70% 이하', () => {
    expect(clampPanelWidth(100, 1400)).toBe(PANEL_WIDTH_MIN);
    expect(clampPanelWidth(5000, 3000)).toBe(PANEL_WIDTH_MAX);
    expect(clampPanelWidth(600, 800)).toBe(560);
    expect(clampPanelWidth(NaN, 1400)).toBe(PANEL_WIDTH_DEFAULT);
    expect(clampPanelWidth(400.4, 1400)).toBe(400);
  });

  it('시트 높이는 120px 이상, 3D 보기 80px 이상 남게', () => {
    expect(clampSheetFraction(0.05, 600)).toBeCloseTo(120 / 600);
    expect(clampSheetFraction(0.99, 600)).toBeCloseTo(0.85);
    expect(clampSheetFraction(0.99, 400)).toBeCloseTo(0.8);
    expect(clampSheetFraction(0.5, 600)).toBe(0.5);
    expect(clampSheetFraction(NaN, 600)).toBe(SHEET_DEFAULT);
    expect(clampSheetFraction(0.5, 0)).toBe(SHEET_DEFAULT);
  });

  it('기억하고 읽기(깨진 값·못 쓰는 저장소를 견딘다)', () => {
    const m = new Map<string, string>();
    const s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    storeLayout({ panelWidth: 420, sheet: 0.6 }, s);
    expect(readLayout(s)).toEqual({ panelWidth: 420, sheet: 0.6 });
    m.set(LAYOUT_KEY, '{bad');
    expect(readLayout(s)).toEqual({});
    m.set(LAYOUT_KEY, JSON.stringify({ panelWidth: 'x', sheet: 0.3 }));
    expect(readLayout(s)).toEqual({ sheet: 0.3 });
    const broken = {
      getItem: () => {
        throw new Error('막힘');
      },
      setItem: () => {
        throw new Error('막힘');
      },
    };
    expect(readLayout(broken)).toEqual({});
    expect(() => storeLayout({ sheet: 0.5 }, broken)).not.toThrow();
  });
});

describe('시트를 열고 닫을 때 확대해 둔 보기 지키기', () => {
  const sphere = { center: [0, 0, 0], radius: 50 };
  const cam = (projection: CameraState['projection']): CameraState => ({ ...defaultCamera(), target: [3, -2, 1], distance: 40, projection });

  for (const projection of ['perspective', 'orthographic'] as const)
    it(`위쪽에 보이던 점은 같은 자리에 남는다(${projection})`, () => {
      const W = 390;
      const H0 = 700;
      const H1 = 380;
      const c0 = cam(projection);
      const f0 = computeFrame(c0, W, H0, sphere);
      // 대상점 깊이 면 위, 화면 위쪽(가운데 위 100px)에 보이는 점
      const b = f0.basis;
      const wpp = (2 * c0.distance * Math.tan(c0.fovY / 2)) / H0;
      const p: [number, number, number] = [c0.target[0] + b.up[0] * 250 * wpp, c0.target[1] + b.up[1] * 250 * wpp, c0.target[2] + b.up[2] * 250 * wpp];
      const s0 = projectToScreen(f0, p)!;
      expect(s0[1]).toBeLessThan(H1);
      const c1 = keepViewOnHeightChange(c0, H0, H1);
      const s1 = projectToScreen(computeFrame(c1, W, H1, sphere), p)!;
      expect(s1[0]).toBeCloseTo(s0[0], 3);
      expect(s1[1]).toBeCloseTo(s0[1], 3);
      // 다시 닫으면 처음 카메라
      const c2 = keepViewOnHeightChange(c1, H1, H0);
      expect(c2.distance).toBeCloseTo(c0.distance, 9);
      for (let a = 0; a < 3; a++) expect(c2.target[a]).toBeCloseTo(c0.target[a]!, 9);
    });

  it('높이가 그대로거나 0이면 그대로', () => {
    const c = cam('perspective');
    expect(keepViewOnHeightChange(c, 500, 500)).toBe(c);
    expect(keepViewOnHeightChange(c, 0, 500)).toBe(c);
  });

  it('범위에 맞춰 보는 카메라는 방향을 지킨다', () => {
    const c = cam('perspective');
    const f = cameraForBox(c, { min: [0, 0, 0], max: [2, 2, 2] }, 1.5);
    expect(f.yaw).toBe(c.yaw);
    expect(f.pitch).toBe(c.pitch);
    expect(f.target).toEqual([1, 1, 1]);
    expect(cameraForBox(c, { min: [0, 0, 0], max: [2, 2, 2] }, NaN).target).toEqual([1, 1, 1]);
  });
});

describe('다른 언어의 긴 글이 휴대폰 폭에서 잘리거나 겹치지 않게(31차 — 스타일 규칙)', () => {
  const css = readFileSync(resolve(__dirname, '../../src/app/styles.css'), 'utf8');
  /** 선택자 하나의 첫 규칙 본문 */
  const rule = (sel: string): string => css.match(new RegExp(`(?:^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`))?.[1] ?? '';

  it('도구 막대 메뉴는 화면 폭 안에 두고, 긴 항목은 다음 항목에 겹치지 않고 줄을 바꿔 높아진다(한 줄이면 32px 그대로)', () => {
    expect(rule('.menu')).toMatch(/max-width:\s*calc\(100vw - 16px\)/);
    expect(rule('.menu-item')).toMatch(/min-height:\s*32px/);
    expect(rule('.menu-item')).not.toMatch(/(^|\s)height:\s*32px/);
  });

  it('잠글 방향 고르기 단추는 독일어처럼 긴 이름을 자르지 않고 두 줄로(한 줄이면 띠 단추와 같은 38px)', () => {
    const r = rule('.mb-lockpick');
    expect(r).toMatch(/white-space:\s*normal/);
    expect(r).toMatch(/min-height:\s*38px/);
    expect(r).not.toMatch(/overflow:\s*hidden/);
  });
});

describe('휴대폰 점검(43차 — 스타일 규칙)', () => {
  const css = readFileSync(resolve(__dirname, '../../src/app/styles.css'), 'utf8');
  const part = css.slice(css.lastIndexOf('/*', css.indexOf('휴대폰 점검(43차)'))).replace(/\/\*[\s\S]*?\*\//g, '');
  /** 43차에 덧붙인 곳에서 그 선택자(쉼표로 이은 목록 안이어도)가 받는 규칙 본문을 모두 */
  const bodies = (sel: string): string =>
    [...part.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter((m) => m[1]!.split(',').map((s) => s.trim()).includes(sel))
      .map((m) => m[2])
      .join(';');

  it('맨 끝에 있어 앞 규칙(손가락 기기 메뉴 항목 높이 40px 고정 등)을 덮는다', () => {
    expect(css.indexOf('휴대폰 점검(43차)')).toBeGreaterThan(css.lastIndexOf('@media (pointer: coarse) {', css.indexOf('휴대폰 점검(43차)')));
    expect(css.slice(css.indexOf('휴대폰 점검(43차)'))).toContain('@media (pointer: coarse) {');
  });

  it('카메라 띠 단추 줄은 모자라면 줄을 바꾼다(320px 휴대폰에서 걷는 동안 닫기가 화면 밖으로 나가지 않게)', () => {
    const r = bodies('.cam-bar .mb-acts');
    expect(r).toMatch(/flex-wrap:\s*wrap/);
    expect(r).toMatch(/flex-shrink:\s*1/);
    expect(r).toMatch(/min-width:\s*0/);
  });

  it('측정 띠 안 측정값 칸은 6em 아래로 줄지 않고 뒤 단추가 다음 줄로(영어 320px에서 칸이 22px로 줄어 친 값이 안 보이던 것)', () => {
    expect(bodies('.measure-bar .vcb')).toMatch(/flex-wrap:\s*wrap/);
    expect(bodies('.measure-bar .vcb-input')).toMatch(/flex:\s*1 1 6em/);
    expect(bodies('.measure-bar .vcb-input')).toMatch(/min-width:\s*6em/);
  });

  /** 13px 탭 글의 폭(Chrome에서 잰 값 — 굵은 글(고른 탭)은 1~3px 넓어 넉넉히 3을 더함). 이름을 바꾸면 다시 잰다 */
  const TAB_WIDTH: Record<string, number> = {
    '태그·재질': 49, 구성: 23, 선택: 23, 정보: 23,
    'Tags & Materials': 91, Structure: 51, Selection: 50, Info: 24,
    'タグ・マテリアル': 103, 構成: 26, 選択: 26, 情報: 26,
    'Tag · Material': 75, Struktur: 45, Auswahl: 45,
    '标签·材质': 59, 结构: 26, 选择: 26, 信息: 26,
  };
  /** 언어마다 탭 넷이 한 줄(room px)에 드는지(pad = 한쪽 안쪽 여백, min = 최소 폭) */
  const tabsFit = (room: number, pad: number, min: number): [string, boolean][] =>
    ['ko', 'en', 'ja', 'de', 'zh-CN'].map((lang) => {
      const d = lang === 'ko' ? {} : (JSON.parse(readFileSync(resolve(`site/locales/${lang}.json`), 'utf8')) as Record<string, string>);
      const names = ['태그·재질', '구성', '선택', '정보'].map((k) => d[k] ?? k);
      expect(names.filter((n) => TAB_WIDTH[n] === undefined), `${lang}: 재지 않은 탭 이름`).toEqual([]);
      return [lang, names.reduce((sum, n) => sum + Math.max(min, TAB_WIDTH[n]! + 2 * pad), 3) <= room];
    });
  const FIT = ['ko', 'en', 'ja', 'de', 'zh-CN'].map((lang) => [lang, true]);

  it('좁은 화면의 패널 탭은 폭을 나눠 갖고 모자라면 두 줄로(영어 "Information" 같은 고른 탭이 가로 스크롤 밖으로 숨지 않게)', () => {
    expect(bodies('.ptabs')).toMatch(/flex-wrap:\s*wrap/);
    expect(bodies('.ptabs')).toMatch(/overflow-x:\s*visible/);
    // 551차: 이름 폭부터 준다 — 똑같이 나누면(flex 1 1 0) 390px에서도 첫 탭 이름이 탭 안에서 두 줄이었다. 320px 화면의 탭 줄은 272px(닫기 단추를 뺀 폭)
    const narrow = /\n {2}\.ptab \{\n([^}]*)\n {2}\}/.exec(css)![1]!;
    expect(narrow).toMatch(/flex:\s*1 1 auto;/);
    expect(tabsFit(272, Number(/padding:\s*(\d+)px;/.exec(narrow)![1]), 0)).toEqual(FIT);
    expect(bodies('.ptab')).toMatch(/height:\s*auto/);
  });

  it('550차: 넓은 화면의 오른쪽 패널(처음 폭 330)에서도 탭 넷이 어느 언어든 한 줄에 든다(전에는 영어·독일어의 넷째 탭이 둘째 줄로)', () => {
    const tab = /\n\.ptab \{([^}]*)\}/.exec(css)![1]!;
    const pad = Number(/padding:\s*0 (\d+)px/.exec(tab)![1]);
    const min = Number(/min-width:\s*(\d+)px/.exec(tab)?.[1] ?? 0);
    expect(tabsFit(281, pad, min)).toEqual(FIT);
  });

  it('550차: 이름·값 줄의 값은 파일 글의 줄 바꿈을 그대로 둔다(전에는 여러 줄 속성 글·설명이 한 줄로 붙었다)', () => {
    expect(css).toMatch(/\n\.prop-row \.v \{[^}]*\n {2}white-space: pre-wrap;/);
  });

  it('손가락 기기: 메뉴·언어 목록·패널 줄·탭·시트 단추는 높이 44px(WCAG 2.5.5), 메뉴 항목은 높이를 못 박지 않는다', () => {
    for (const sel of ['.menu-item', '.language-list button', '.prow', '.ptab', '.btn', '.mini-btn', '.seg-btn', '.ml-copy-btn']) expect(bodies(sel), sel).toMatch(/min-height:\s*44px/);
    for (const sel of ['.menu-item', '.mini-btn', '.seg-btn', '.ml-copy-btn']) expect(bodies(sel), sel).toMatch(/(^|[;\s])height:\s*auto/);
    expect(bodies('.icon-btn')).toMatch(/min-width:\s*44px/);
    expect(bodies('.icon-btn')).toMatch(/(^|[;\s])height:\s*44px/);
  });

  it('나무 줄 안의 작은 표적(펼치기·보이기 체크)은 24px 넘게(WCAG 2.5.8 — 줄 표적과 붙어 있다), 시트 손잡이는 24px', () => {
    expect(bodies(".prow.pick > input[type='checkbox']")).toMatch(/width:\s*24px[\s\S]*height:\s*24px/);
    expect(bodies('.trow .twisty')).toMatch(/position:\s*relative/);
    expect(bodies('.trow .twisty::after')).toMatch(/inset:\s*-13px -3px/);
    expect(bodies('.resizer')).toMatch(/flex-basis:\s*24px/);
    expect(bodies('.resizer')).toMatch(/margin-top:\s*-10px/);
    expect(bodies('.resizer::after')).toMatch(/top:\s*14px/);
  });

  it('3D 보기를 덮는 막대의 단추는 보이는 크기 그대로 막대 안쪽 여백까지 누르기 자리를 넓힌다(이웃과 겹치지 않게 틈의 반까지)', () => {
    // inset은 padding 상자에서 재므로 테두리 1px 단추는 1px 더: 테두리 밖 위아래 3px(38 → 44)·옆 1px(2px 틈의 반)
    for (const sel of ['.titlebar .tbtn', '.language-trigger', '.toolbar .tbtn', '.vcb-btn', '.mb-btn', '.scene-play']) {
      expect(bodies(sel), sel).toMatch(/position:\s*relative/);
      expect(bodies(`${sel}::after`), sel).toMatch(/content:\s*''[\s\S]*inset:\s*-4px -2px/);
    }
    expect(bodies('.mb-btn::after')).toMatch(/inset:\s*-4px -3px\s*;?\s*$/);
    expect(bodies('.scene-play::after')).toMatch(/inset:\s*-3px -1px\s*;?\s*$/);
    // 장면 탭은 글을 줄이는 overflow 안이라 ::after가 잘린다 — 넓히지 않는다
    expect(bodies('.scene-tab::after')).toBe('');
  });

  it('320px 손가락 기기에서는 로고 옆 글을 숨긴다("O…"로 잘리지 않게)', () => {
    expect(part).toMatch(/@media \(max-width: 359\.98px\) \{\s*\.brand-text \{\s*display: none;/);
  });
});

describe('마우스 화면 누르는 칸 크기(169차 — WCAG 2.5.8, 스타일 규칙)', () => {
  const css = readFileSync(resolve(__dirname, '../../src/app/styles.css'), 'utf8');
  /** 선택자 하나의 맨 앞 줄 규칙(손가락 @media 밖 — 들여 쓴 규칙은 건너뜀) 본문에서 height·min-height 가운데 큰 값(px) */
  const mouseHeight = (sel: string): number => {
    const body = css.match(new RegExp(`(?:^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`))?.[1] ?? '';
    const px = (p: string): number => Number(body.match(new RegExp(`(?:^|[;\\s])${p}:\\s*(\\d+(?:\\.\\d+)?)px`))?.[1] ?? 0);
    return Math.max(px('height'), px('min-height'));
  };

  it('높이를 못 박은 버튼·줄은 마우스 화면에서도 24px 넘게 — 패널 아래 띠 최근 측정 줄의 복사 버튼은 줄이 틈 없이 쌓여 22px이면 위아래 버튼과 24px 원이 겹쳤다', () => {
    for (const sel of ['.tbtn', '.icon-btn', '.vcb-btn', '.mb-btn', '.menu-item', '.prow', '.mini-btn', '.ml-copy-btn']) expect(mouseHeight(sel), sel).toBeGreaterThanOrEqual(24);
  });
});

describe('글 간격을 넓혀도 글이 든 칸이 잘리거나 겹치지 않게(177차 — WCAG 1.4.12, 스타일 규칙)', () => {
  const css = readFileSync(resolve(__dirname, '../../src/app/styles.css'), 'utf8');
  /** 선택자 하나의 맨 앞 줄 규칙(손가락 @media 밖 — 들여 쓴 규칙은 건너뜀) 본문 */
  const rule = (sel: string): string => css.match(new RegExp(`(?:^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`))?.[1] ?? '';
  const px = (body: string, p: string): number => Number(body.match(new RegExp(`(?:^|[;\\s])${p}:\\s*(\\d+(?:\\.\\d+)?)px`))?.[1] ?? 0);

  it('높이를 못 박은 한 줄 글 칸은 줄 높이 1.5배에도 한 줄이 든다(글 크기 × 1.5 + 위아래 테두리 ≤ 높이)', () => {
    // [선택자, 규칙에 글 크기가 없을 때 물려받는 크기(body·측정값 칸 13px), 위아래 테두리 합(상태 막대는 content-box라 0)]
    const cells: [string, number, number][] = [
      ['.tbtn', 13, 2],
      ['.tgroup.seg .tbtn', 13, 2],
      ['.st-warn', 13, 0],
      ['.btn', 13, 2],
      ['.ptab', 13, 2],
      ['.search-input', 13, 2],
      ['.mb-btn', 13, 2],
      ['.vcb-input', 13, 2],
      ['.vcb-btn', 13, 2],
      ['.statusbar', 13, 0],
    ];
    // 298차(최소 글꼴 — fontsize298): 이 가운데 최소 글꼴에 잘리던 칸은 높이를 못 박지 않고 같은 값의 최소 높이로 늘어난다(한 줄이면 그 높이 그대로)
    const grows = ['.tbtn', '.tgroup.seg .tbtn', '.st-warn', '.search-input', '.vcb-input', '.vcb-btn', '.statusbar'];
    for (const [sel, inherited, border] of cells) {
      const body = rule(sel);
      const h = grows.includes(sel) ? px(body, 'min-height') : px(body, 'height');
      expect([h > 0, grows.includes(sel) ? px(body, 'height') : 0], sel).toEqual([true, 0]);
      expect((px(body, 'font-size') || inherited) * 1.5 + border, sel).toBeLessThanOrEqual(h);
    }
  });

  it('줄 바꿈 없는 버튼 줄의 작은 글 버튼(패널 버튼 줄·3D 누르기 방식)은 높이를 못 박지 않고 최소 높이만 — 한 줄이면 그대로, 글 간격으로 두 줄이 되면 높아진다', () => {
    // 고정 높이면 줄어든 버튼의 둘째 줄이 테두리 밖으로 넘쳐 아래 글과 겹쳤다(영어·일본어 선택 탭 버튼 줄은 기본 간격에서도)
    for (const [sel, min] of [['.mini-btn', 24], ['.seg-btn', 22]] as const) {
      expect(rule(sel), sel).toMatch(new RegExp(`min-height:\\s*${min}px`));
      expect(rule(sel), sel).not.toMatch(/(^|[;\s])height:\s*\d/);
    }
  });

  it('작은 버튼 안 아이콘은 글 앞 같은 줄(inline-block) — 전역 .ico 블록이면 글 위 줄로 쌓여 기본 화면에서도 24px 밖으로 넘쳤다', () => {
    // 아이콘 14px·vertical-align −2px은 줄 높이(12px × 1.45 = 17.4, 1.5배 18) 안 — 한 줄 + 테두리 2 = 19.4~20 ≤ 24
    expect(rule('.ico')).toMatch(/display:\s*block/);
    expect(rule('.mini-btn .ico')).toMatch(/display:\s*inline-block/);
    expect(rule('.mini-btn .ico')).toMatch(/vertical-align:\s*-2px/);
  });
});

describe('측정 띠 알림 영역(45차 — 앱 원본 규칙)', () => {
  const src = readFileSync(resolve(__dirname, '../../src/app/app.ts'), 'utf8');
  /** `const <이름> = h(` 호출 하나의 원본(괄호 짝까지) */
  const call = (name: string): string => {
    const at = src.indexOf(`const ${name} = h(`);
    expect(at).toBeGreaterThan(0);
    let depth = 0;
    for (let i = src.indexOf('(', at); i < src.length; i++) {
      if (src[i] === '(') depth++;
      else if (src[i] === ')' && --depth === 0) return src.slice(at, i + 1);
    }
    return '';
  };

  it('띠는 이름 붙은 묶음이고 알림 영역이 아니다(안의 결과 글·잠깐 알림·VCB 알림이 겹치지 않게)', () => {
    const bar = call('measureBar');
    expect(bar).toContain(`role: 'group', 'aria-label': '측정'`);
    expect(bar).not.toMatch(/role: '(status|alert|log)'|'aria-live'/);
  });

  it('결과 글은 알림 영역 하나(polite), 잠깐 알림은 따로 status', () => {
    expect(call('measureText')).toContain(`'aria-live': 'polite'`);
    expect(call('measureFlash')).toContain(`role: 'status'`);
  });

  it('고른 것 카드도 이름 붙은 묶음이고 알림 영역은 글 하나(단추 이름까지 읽히지 않게)', () => {
    const bar = call('selBar');
    expect(bar).toContain(`role: 'group', 'aria-label': '고른 것'`);
    expect(bar).not.toMatch(/role: '(status|alert|log)'|'aria-live'/);
    expect(call('selText')).toContain(`'aria-live': 'polite'`);
  });
});
