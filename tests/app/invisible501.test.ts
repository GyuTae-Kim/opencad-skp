// @vitest-environment jsdom
/**
 * 501차: 490차 남은 거리 목록의 「보이지 않는 글자 이름 셋」(343차 결정 거리)·「제목 가둠 글자」(343차 판단 거리)·「`?` AltGr 자판」(344차 판단 거리)을 근거로 풀었다.
 * ③ `?`를 AltGr·Option으로 치는 자판 — W3C UI Events KeyboardEvent key Values §2.2(AltGr는 Shift처럼 글자를 고르는 glyph modifier key)·MDN getModifierState 표
 *    (Windows AltGraph = Alt와 Ctrl 함께, Mac = Option): 그렇게 친 `?`도 key가 '?'라 바로 가기 안내를 연다(고침 — keys.ts). Ctrl만·⌘는 글자 고르기가 아니라 그대로 거르고, 글 칸은 글.
 * ①(나) 구성 찾기 — W3C Character Model: String Matching §2.9(「find」 기능에는 더한 같음이 맞음)·Firefox 82 「find-in-page ignore non-matching default-ignorable characters」:
 *    이름·찾는 글 모두에서 기본 무시 글자(Unicode Default_Ignorable_Code_Point — U+00AD·U+200B·U+2060·U+FEFF·가둠 글자 등)를 건너뛴다(고침 — search.ts; 맞는 것이 늘기만).
 * ①(가) 최근 문서 — 같은 문서 §3.2.2.1(식별자는 접지 않고 견줌)·§2.6(U+200C는 페르시아어 뜻을 바꿈): 보이지 않는 글자만 다른 이름은 다른 파일 — 지금 그대로(가드).
 * ①(다) 그림 저장 이름 — 글로 읽히는 근거 못 찾음 → 결정(12-11 — 원칙: 보이는 글자가 없는 이름은 빈 이름과 같게 대신 이름 model — 282차 규칙, U+FEFF뿐인 이름은 이미 그랬음).
 * ② 문서 제목 가둠 글자 — W3C i18n 「How to use Unicode controls for bidi text」(마크업을 못 쓰는 title 안에서는 가둠 제어 글자): 지금 그대로(가드).
 * 보이지 않는 글자는 이 파일에 날 글자로 넣지 않는다(이스케이프 글 — ci-guard 15번).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi, type MockInstance } from 'vitest';
import { keyAction, type KeyInput } from '../../src/app/keys';
import { searchOutline } from '../../src/app/search';
import type { OutlineRow } from '../../src/app/doc';
import { safeFileStem } from '../../src/app/exportimage';
import { nameOfRecentId, recentId } from '../../src/app/recent';
import { isolateText } from '../../src/app/filetext';
import { SkpViewerApp } from '../../src/app/app';

/** [무엇, 키 입력(문서 밖·안 둘 다 봄), 바로 가기 안내인지] */
const KEYS: readonly [string, KeyInput, boolean][] = [
  ['Shift+/ — 미국 자판', { key: '?', shift: true }, true],
  ['윈도 AltGr로 친 ? — Ctrl+Alt 깃발', { key: '?', ctrl: true, alt: true }, true],
  ['Mac Option으로 친 ? — Alt 깃발', { key: '?', alt: true }, true],
  ['Ctrl+? — Ctrl만(글리프 수정 키 아님)', { key: '?', ctrl: true, shift: true }, false],
  ['⌘+? — Meta', { key: '?', meta: true, shift: true }, false],
  ['⌘+Option+? — Meta와 함께', { key: '?', meta: true, alt: true }, false],
  ['글 칸에서 AltGr로 친 ? — 글', { key: '?', ctrl: true, alt: true, editable: true }, false],
];

/** [무엇, 이름, 찾는 글, 찾음] — 윗단계 목록 찾기(나무 찾기와 같은 접기) */
const FINDS: readonly [string, string, string, boolean][] = [
  ['이름 속 U+00AD를 건너뜀', 'a\u00adb', 'ab', true],
  ['이름 속 U+200B를 건너뜀', 'Wall\u200bCab', 'wallcab', true],
  ['이름 속 U+2060을 건너뜀', 'Do\u2060or', 'door', true],
  ['이름 속 U+FEFF를 건너뜀', 'Sh\ufeffelf', 'shelf', true],
  ['찾는 글 속 U+200B(복사해 넣음)를 건너뜀', 'Shelf', 'sh\u200belf', true],
  ['찾는 글 앞끝 FSI·뒤끝 PDI(343차 그대로)', '선반', '\u2068선반\u2069', true],
  ['페르시아어 U+200C 이름을 같은 글로', 'می\u200cخواهم', 'می\u200cخواهم', true],
  ['대조 — 들어 있는 글', 'Cabinet', 'cab', true],
  ['대조 — 다른 글', 'Cabinet', 'door', false],
  ['보이지 않는 글자뿐인 찾는 글은 빈 찾기와 같음(목록 전체 — 찾은 줄 0)', 'a\u200bb', '\u200b', false],
];

/** [무엇, 줄기(확장자 뺀 이름), 그림 저장 줄기] */
const STEMS: readonly [string, string, string][] = [
  ['U+200B 하나', '\u200b', 'model'],
  ['U+200B·U+200D·U+00AD', '\u200b\u200d\u00ad', 'model'],
  ['U+2060 둘', '\u2060\u2060', 'model'],
  ['U+FEFF 하나(전에도 model)', '\ufeff', 'model'],
  ['빈 이름', '', 'model'],
  ['보이는 글자 속 U+200B는 그대로(식별자)', 'a\u200bb', 'a\u200bb'],
  ['대조 — 보통 이름', '선반 1', '선반 1'],
];

/** [이름, 보이지 않는 글자만 다른 이름] — 같은 크기여도 다른 최근 문서 */
const IDS: readonly [string, string][] = [
  ['a.skp', 'a\u200b.skp'],
  ['box.skp', 'box\u00ad.skp'],
  ['문.skp', '문\u2060.skp'],
];

/** [무엇, 문서 이름, 제목에서 가두는지] */
const TITLES: readonly [string, string, boolean][] = [
  ['아랍어 이름', 'مرحبا.skp', true],
  ['히브리어 이름', 'שלום.skp', true],
  ['왼쪽 글자뿐인 이름', 'box.skp', false],
];

/** [무엇, 키 사건, 안내를 여는지, 그 사건의 수정 키 상태] — 처음 화면(문서 없음) 몸에서 */
const APP_KEYS: readonly [string, KeyboardEventInit, boolean, readonly string[]][] = [
  ['Shift+/', { key: '?', code: 'Slash', shiftKey: true }, true, ['Shift']],
  ['윈도 AltGr로 친 ?', { key: '?', code: 'Slash', ctrlKey: true, altKey: true }, true, ['AltGraph', 'Control', 'Alt']],
  ['Mac Option으로 친 ?', { key: '?', code: 'Slash', altKey: true }, true, ['Alt']],
  ['Ctrl+?', { key: '?', code: 'Slash', ctrlKey: true, shiftKey: true }, false, ['Control', 'Shift']],
];

describe('501차 ③ `?`를 AltGr·Option으로 치는 자판 — keyAction', () => {
  it.each(KEYS)('%s', (_what, k, help) => {
    for (const hasDoc of [false, true]) expect(keyAction({ ...k, hasDoc })?.kind === 'help', `문서 ${hasDoc ? '있음' : '없음'}`).toBe(help);
  });
});

describe('501차 ①(나) 구성 찾기는 기본 무시 글자를 건너뜀', () => {
  const row = (name: string): OutlineRow => ({ kind: 'group', name, tag: '' }) as unknown as OutlineRow;
  it.each(FINDS)('%s', (_what, name, q, found) => {
    expect(searchOutline([row(name)], q).total).toBe(found ? 1 : 0);
  });
});

describe('501차 ①(다) 보이는 글자가 없는 이름의 그림 저장 줄기는 대신 이름', () => {
  it.each(STEMS)('%s', (_what, stem, out) => {
    expect(safeFileStem(stem)).toBe(out);
  });
});

describe('501차 ①(가) 보이지 않는 글자만 다른 이름은 다른 최근 문서(가드)', () => {
  it.each(IDS)('%s', (a, b) => {
    expect(recentId(a, 10)).not.toBe(recentId(b, 10));
    expect(nameOfRecentId(recentId(b, 10))).toBe(b);
  });
});

describe('501차 ② 문서 제목의 가둠 글자(가드)', () => {
  it.each(TITLES)('%s', (_what, name, isolated) => {
    const t = isolateText(name);
    expect(t.startsWith('\u2068') && t.endsWith('\u2069')).toBe(isolated);
    expect(t.replace(/^\u2068|\u2069$/g, '')).toBe(name);
  });
  it('app.ts 문서 제목 줄은 isolateText로 이름을 가둠', () => {
    const src = readFileSync(resolve(__dirname, '../../src/app/app.ts'), 'utf8');
    expect(src).toContain('document.title = `${isolateText(d.name)} - ${APP_TITLE}`;');
  });
});

describe('501차 ③ 실제 앱 — 처음 화면 몸에서 친 ?', () => {
  let app: SkpViewerApp | null = null;
  let help: MockInstance | null = null;
  const timerSpies: MockInstance[] = [];
  beforeAll(async () => {
    // 공용 규칙 18번: 이 묶음이 건 앱 시계를 끝에 모두 끈다
    for (const host of new Set<object>([globalThis, window])) timerSpies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
    // 앱이 기다리지 않고 받는 탭 몸통 조각을 미리(ci-guard 5)
    await (await import('../../src/app/panel')).loadPanelTabs();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    vi.stubGlobal('matchMedia', (media: string) => ({ media, matches: false, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
    vi.stubGlobal('requestAnimationFrame', () => 0);
    vi.stubGlobal('cancelAnimationFrame', () => {});
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    app = new SkpViewerApp(root);
    app.mount();
    help = vi.spyOn(app as unknown as { openShortcuts(): void }, 'openShortcuts').mockImplementation(() => {});
  });
  afterAll(() => {
    help?.mockRestore();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    vi.unstubAllGlobals();
    for (const s of timerSpies.splice(0)) {
      for (const r of s.mock.results)
        if (r.type === 'return') {
          clearTimeout(r.value as ReturnType<typeof setTimeout>);
          clearInterval(r.value as ReturnType<typeof setInterval>);
        }
      s.mockRestore();
    }
  });
  it.each(APP_KEYS)('%s', (_what, init, opens, state) => {
    help!.mockClear();
    const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, composed: true, ...init });
    // jsdom의 getModifierState는 AltGraph를 모른다 — 그 사건의 수정 키 상태를 돌려주게 덮는다(altgr344 꼴)
    Object.defineProperty(e, 'getModifierState', { configurable: true, value: (k: string) => state.includes(k) });
    document.body.dispatchEvent(e);
    expect(help!.mock.calls.length, '바로 가기 안내를 연 수').toBe(opens ? 1 : 0);
    expect(e.defaultPrevented, '기본 동작 막음').toBe(opens);
  });
});
