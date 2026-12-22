// @vitest-environment jsdom
/**
 * 336차 (A): 문맥 도움말 감사(WCAG 3.3.5 도움말 — AAA라 어김이 아닌 판단 거리, NC 322차와 같은 주제).
 * 인지 장애·3D 모형을 처음 보는 사람은 칸에 무엇을 넣을지(단위·받는 범위·예시·바꾸면 무엇이 달라지는지) 모르면 기본값을 그대로 두거나 잘못 넣는다.
 * (가) 칸 표(FIELDS — 소스 글 조각으로 고정): 측정값 칸(길이·각도)·구성 찾기 칸·단면 위치·시야각 막대·그림 저장 창 넷·태그 탭·구성 탭 보이기 체크·긴 값 칸
 *      (셈 밖: 숨은 파일 칸·화면 밖 복사 칸·메뉴 켬/끔 항목(단추)·코어 안·site-kit 언어 메뉴)
 * (나) 실제 앱에서 칸마다 접근 이름·설명·둘레 글에 무엇·단위·도움이 닿는지, 받는 범위가 넣기 전에 보이는지(범위 있는 칸은 막대 둘 — 끝이 범위,
 *      넘는 값을 오류 없이 끝 값으로 바꾸는 글 칸 0), 표 밖 칸이 생기면 어김
 * (다) placeholder만 도움인 칸 0(앱 안 placeholder 0) · (라) 도움 글이 사전 넷에 있고 한국어가 남지 않는다
 * (마) 고친 것 0 — 도움이 화면 어디에도 없어 이름만으로 넣을 값을 알 수 없는 칸이 없었다. 판단 거리 넷(㉠ 예시는 틀린 뒤 알림에만 ·
 *      ㉡ 손가락 기기 측정값 칸은 title이 뜨지 않음 · ㉢ 단면 위치 막대는 보이는 이름·값 글 없음 · ㉣ 측정값 칸 설명은 평소 빈 알림 칸)은 그 사실을 단언해 둔다.
 * 판정 표: .runtime/r336/help-table.md. 실제 앱(abbr330 꼴 — 가짜 WebGL2·그림 틀). 파일 끝에 시계·가짜를 되돌린다(공용 규칙 18·19번).
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { catalogs } from '../../site/i18n.mjs';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';
import { installLocalization } from '../../src/app/i18n';

const ROOT = resolve(__dirname, '../..');
const read = (f: string): string => readFileSync(join(ROOT, f), 'utf8');
const HANGUL = /[가-힣]/;
const LANGS = ['en', 'ja', 'zh-CN', 'de'] as const;

/** 어긴 것 목록(시험이 어긴 것 전체를 메시지로 낸다) */
function checker(): { see(what: string, ok: boolean): void; bad: string[] } {
  const bad: string[] = [];
  return { bad, see: (what, ok) => void (ok || bad.push(what)) };
}

type Verdict = '지킴' | '판단 거리' | '고침' | '결정 거리' | '셈 밖';
/** (가) 칸 표: [열쇠, 칸, 파일, 소스 조각, 단위 표시, 받는 범위, 도움 자리, 판정] */
const FIELDS: [key: string, field: string, file: string, snippet: string, unit: string, range: string, help: string, verdict: Verdict][] = [
  ['vcb-length', '측정값 칸 · 길이', 'src/app/vcb.ts', "length: { label: '길이', title: '길이를 치고 Enter: 시작점에서 그 길이에 안내점을 찍습니다'", '지금 값 글에 모형 단위', '없음(0은 알림 · 앞 −는 반대쪽)', '이름표 · title(마우스) · 단축키 창 · 키보드 측정 띠 안내 · 예시는 틀린 뒤 알림', '판단 거리'],
  ['vcb-angle', '측정값 칸 · 각도', 'src/app/vcb.ts', "angle: { label: '각도', title: '각도(도, 경사 1:6)를 치고 Enter: 중심을 지나 그 각도로 돈 안내선을 둡니다'", '지금 값 글 ° · title 도·경사', '없음(0°는 알림 · 앞 −는 반대쪽)', '이름표 · title(마우스) · 단축키 창 · 예시는 틀린 뒤 알림', '판단 거리'],
  ['search', '구성 찾기 칸', 'src/app/infotab.ts', "const find = '이름·정의·태그·재질·속성으로 찾기';", '—', '글', '이름표(무엇으로 찾는지) · 찾은 수 알림', '지킴'],
  ['sec-range', '단면 위치 막대', 'src/app/app.ts', "type: 'range', min: '0', max: '1000', step: '1', value: '500', 'aria-label': '단면 위치', title: '단면 위치(장면 범위 안)'", '화면 읽기 값 %(보이는 값 글 없음)', '0~1000 막대(끝 = 범위)', 'aria-label · title(마우스) · 끌면 곧 움직임', '판단 거리'],
  ['fov-range', '시야각 막대', 'src/app/app.ts', "type: 'range', min: '10', max: '120', step: '1', value: '35', 'aria-label': '시야각(도)', title: '세로 시야각(도)'", '이름 (도) · 보이는 값 글 °', '10~120 막대(끝 = 범위)', '보이는 이름 · 값 글 · 카메라 띠 안내', '지킴'],
  ['export-size', '그림 저장 · 크기', 'src/app/exporter.ts', "h('small', { 'data-i18n-skip': '' }, `${s.width} × ${s.height}`)", '이름에 화소 크기', '고르기 둘', '이름표 · 무리 이름 크기', '지킴'],
  ['export-transparent', '그림 저장 · 배경 투명(PNG)', 'src/app/exporter.ts', "check(this.opts.transparent, '배경 투명(PNG)'", '—', '켬/끔', '이름표', '지킴'],
  ['export-overlays', '그림 저장 · 글·치수·측정 넣기', 'src/app/exporter.ts', "check(this.opts.overlays, '글·치수·측정 넣기'", '—', '켬/끔', '이름표', '지킴'],
  // 561차: 축척 인쇄
  ['print-scale', '그림 저장 창 · 축척', 'src/app/printscale.ts', "h('select', { 'aria-label': '축척' })", '고르는 글 1:N', '종이에 맞춤 · 목록 · 직접', '이름표 · 아래 안내 줄', '지킴'],
  ['print-own', '그림 저장 창 · 축척 직접 넣기', 'src/app/printscale.ts', "'aria-label': '축척 직접 넣기'", '1:25 꼴', '수나 비(아니면 알림)', '이름표 · 「축척을 1:25처럼 적으세요」', '지킴'],
  ['print-paper', '그림 저장 창 · 종이', 'src/app/printscale.ts', "h('select', { 'aria-label': '종이' })", '종이 이름', '목록', '이름표 · 아래 안내 줄', '지킴'],
  ['opt', '태그 탭 보기 체크 여섯', 'src/app/panel.ts', "return h('label', { class: `prow opt${disabled ? ' off' : ''}`, title }, cb, h('span', { class: 'name' }, label), countEl(count));", '수 칩', '켬/끔', '이름표 · 줄 title 풀이', '지킴'],
  ['tag', '태그 보이기 체크', 'src/app/panel.ts', "'aria-label': mixText(mix`태그 ${name} 보이기`)", '면 수 칩', '켬/끔', '이름 · 줄 title(면·모서리 수)', '지킴'],
  ['folder', '태그 폴더 보이기 체크', 'src/app/panel.ts', "title: mixText(mix`태그 폴더 ${name} — 숨기면 안의 태그가 모두 숨습니다`)", '—', '켬/끔', '이름 · 줄 title', '지킴'],
  ['outline', '윗단계 목록 줄 보이기 체크', 'src/app/infotab.ts', "'data-outline': String(r.index), 'aria-label': mixText(mix`${nameText(r.name)} 보이기`)", '면 수 칩', '켬/끔', '이름 · 줄 title', '지킴'],
  ['tree', '구성 나무 줄 보이기 체크', 'src/app/infotab.ts', "title: canHide ? '보이기·숨기기' : '항목이 너무 많아 이 단계는 따로 숨길 수 없습니다 — 위 단계를 숨기세요'", '면 수 칩', '켬/끔', '이름 · title(못 숨기면 까닭)', '지킴'],
  ['found', '찾은 줄 보이기 체크', 'src/app/infotab.ts', "title: '보이기·숨기기' }), 'aria-label');", '면 수 칩', '켬/끔', '이름 · title', '지킴'],
  ['attr', '긴 값 칸(읽기만)', 'src/app/attrview.ts', "h('textarea', { class: 'attr-full', readonly: true", '—', '읽기만', '이름(… 전체 값)', '셈 밖'],
  ['file', '파일 칸(숨김)', 'src/app/app.ts', "h('input', { type: 'file', hidden: true, 'aria-hidden': 'true', tabindex: '-1' })", '—', '—', '열기 단추', '셈 밖'],
  ['copy', '복사 칸(화면 밖 임시)', 'src/app/clipboard.ts', "document.createElement('textarea')", '—', '—', '—', '셈 밖'],
];
/** 판단 거리 넷의 소스 사실(고치지 않은 까닭이 바뀌면 다시 판정) */
const JUDGE: [what: string, file: string, snippet: string][] = [
  ['㉠ 예시는 틀린 뒤 알림(bad)에만', 'src/app/vcb.ts', "bad: '각도를 읽지 못했습니다 — 도나 경사로 치세요(예: 30 · 22.5° · 1:6)'"],
  ['㉡ 측정 띠 「길이를 치면」 안내는 키보드만(손가락 기기는 at만)', 'src/app/measure.ts', 'return touch ? at : `${at} · 길이를 치면 그 거리에 · Esc 취소`;'],
  ['㉡ 단축키 창의 측정값 칸 줄', 'src/app/shortcuts.ts', "label: '줄자 시작점을 찍은 뒤: 측정값 칸에 길이 넣기(그 길이에 안내점, 모서리 위에서 시작하면 나란한 안내선)'"],
  ['㉣ 측정값 칸 설명 = 알림 칸', 'src/app/vcb.ts', "'aria-describedby': `${id}-msg`,"],
  ['시야각 막대와 같은 범위로 맞춤(setFov — 막대 밖 값은 없음)', 'src/app/app.ts', 'Math.min(120, Math.max(10, deg))'],
];
/** (라) 도움 글(칸 이름·풀이·틀린 뒤 알림) — 사전 넷에 있어야 */
const HELP_TEXTS = [
  '길이',
  '각도',
  '길이를 치고 Enter: 시작점에서 그 길이에 안내점을 찍습니다',
  '각도(도, 경사 1:6)를 치고 Enter: 중심을 지나 그 각도로 돈 안내선을 둡니다',
  `길이를 읽지 못했습니다 — 수로 치세요(예: 1200 · 1.2 m · 5'6")`,
  '각도를 읽지 못했습니다 — 도나 경사로 치세요(예: 30 · 22.5° · 1:6)',
  '이름·정의·태그·재질·속성으로 찾기',
  '단면 위치',
  '단면 위치(장면 범위 안)',
  '시야각',
  '시야각(도)',
  '세로 시야각(도)',
  '크기',
  '화면 크기',
  '2배 크기',
  '배경 투명(PNG)',
  '글·치수·측정 넣기',
  '보이기·숨기기',
];

describe('336차 소스 글 — (가) 칸 표·판단 거리 사실이 소스에 있고, (라) 도움 글이 사전 넷에 있다', () => {
  it('표의 소스 조각이 그 파일에 있고 판정 셈이 표와 같으며, 도움 글 18은 사전 넷에서 한국어 없이 옮겨진다', () => {
    const c = checker();
    for (const [key, , file, snippet, , , , verdict] of FIELDS) c.see(`표 ${key}(${verdict}) — ${file}에 ${snippet}`, read(file).includes(snippet));
    for (const [what, file, snippet] of JUDGE) c.see(`판단 사실 ${what} — ${file}에 ${snippet}`, read(file).includes(snippet));
    const counts = (v: Verdict): number => FIELDS.filter((r) => r[7] === v).length;
    c.see(
      `표 셈: 칸 ${FIELDS.length}·지킴 ${counts('지킴')}·판단 거리 ${counts('판단 거리')}·고침 ${counts('고침')}·결정 거리 ${counts('결정 거리')}·셈 밖 ${counts('셈 밖')}`,
      FIELDS.length === 20 && counts('지킴') === 14 && counts('판단 거리') === 3 && counts('고침') === 0 && counts('결정 거리') === 0 && counts('셈 밖') === 3,
    );
    // (다) 앱 소스에 placeholder를 두는 칸이 없다(번역층이 옮기는 속성 목록의 이름 하나만)
    const placeholders = ['src/app/app.ts', 'src/app/panel.ts', 'src/app/infotab.ts', 'src/app/vcb.ts', 'src/app/exporter.ts', 'src/app/attrview.ts'].filter((f) => read(f).includes('placeholder'));
    c.see(`(다) placeholder를 쓰는 칸 파일 ${placeholders.join(', ')}`, placeholders.length === 0);
    for (const t of HELP_TEXTS)
      for (const lang of LANGS) {
        const v = (catalogs[lang] as Record<string, string>)[t];
        c.see(`(라) ${lang} 「${t}」 → ${v}`, !!v && !HANGUL.test(v));
      }
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
  });
});

// ───────────────────────── 실제 앱 틀(abbr330 꼴) ─────────────────────────

const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
function frame(): void {
  const due = [...frames.values()];
  frames.clear();
  const t = performance.now();
  for (const cb of due) cb(t);
}
/** DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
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
      frame();
      quiet = changed ? 0 : quiet + 1;
    }
  } finally {
    watch.disconnect();
  }
}
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      frame();
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

interface Inner {
  doc: SkpDoc | null;
  viewer: { canvas: HTMLCanvasElement; dispose(): void } | null;
  measureTool: { active: boolean; dispose(): void } | null;
  vcb: { el: HTMLFormElement; input: HTMLInputElement; submit(): void; cancel(): void };
  panel: { el: HTMLElement; show(d: SkpDoc | null): void };
  els: { secRange: HTMLInputElement; fovRange: HTMLInputElement; fovValue: HTMLElement; camBar: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setPanelOpen(on: boolean): void;
  toggleMeasure(on?: boolean): void;
  toggleProtractor(): void;
  setMeasureMode(m: null): void;
  setSectionAxis(axis: 'x' | 'y' | 'z' | null): void;
  openCamBar(): void;
  savePng(): void;
  closeMenu(): void;
  stopSlideshow(): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);

/** 앱 안 칸 → 표 열쇠(차례대로 — 찾은 줄은 나무 줄보다 먼저) */
const KEYS: [key: string, sel: string][] = [
  ['vcb', 'input.vcb-input'],
  ['search', 'input.search-input'],
  ['sec-range', 'input.sec-range'],
  ['fov-range', 'input.fov-range'],
  ['export-size', '.export-dialog input[type=radio][name=export-size]'],
  ['export-check', '.export-dialog input[type=checkbox]'],
  ['print-scale', '.export-dialog select[aria-label="축척"]'],
  ['print-own', '.export-dialog input[aria-label="축척 직접 넣기"]'],
  ['print-paper', '.export-dialog select[aria-label="종이"]'],
  ['opt', 'label.prow.opt > input[type=checkbox]'],
  ['tag', 'input[type=checkbox][data-tag]'],
  ['folder', 'input[type=checkbox][data-folder]'],
  ['outline', 'input[type=checkbox][data-outline]'],
  ['found', '.search-row > input[type=checkbox]'],
  ['tree', '.trow > input[type=checkbox]'],
  ['attr', 'textarea.attr-full'],
  ['file', 'input[type=file]'],
];
const keyOf = (el: Element): string | null => KEYS.find(([, s]) => el.matches(s))?.[0] ?? null;
const squash = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim();
/** 이름표 글(칸 자신 빼고) */
const labelText = (l: Element | null, el: Element): string => (l ? squash([...l.childNodes].filter((n) => n !== el).map((n) => n.textContent ?? '').join(' ')) : '');

/** 칸의 이름·설명(aria-describedby 글 · 자신과 감싼 이름표의 title · aria-valuetext)·둘레 글(감싼 줄) */
function helpOf(el: HTMLInputElement | HTMLTextAreaElement): { name: string; desc: string; around: string } {
  const forLabel = el.id ? document.querySelector(`label[for="${el.id}"]`) : null;
  const wrap = el.closest('label');
  const name = squash(el.getAttribute('aria-label')) || labelText(forLabel, el) || labelText(wrap, el);
  const ids = (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
  const desc = [...ids.map((i) => squash(document.getElementById(i)?.textContent)), el.getAttribute('title') ?? '', wrap?.getAttribute('title') ?? '', el.getAttribute('aria-valuetext') ?? '']
    .filter(Boolean)
    .join(' | ');
  const around = squash((el.closest('.prow, .fov, .vcb, .ex-opt, .search-box') ?? el.parentElement)?.textContent);
  return { name, desc, around };
}

/** 열쇠마다 도움이 닿는지(어긴 까닭, 닿으면 null) */
const NEED: Record<string, (el: HTMLInputElement, h: { name: string; desc: string; around: string }) => string | null> = {
  vcb: (_, h) => (!/^(길이|각도)$/.test(h.name) ? `이름 「${h.name}」` : !/Enter/.test(h.desc) ? `설명 「${h.desc}」에 넣는 법 없음` : null),
  search: (_, h) => (h.name !== '이름·정의·태그·재질·속성으로 찾기' ? `이름 「${h.name}」` : null),
  'sec-range': (el, h) => (h.name !== '단면 위치' || !/장면 범위/.test(h.desc) ? `이름 「${h.name}」·설명 「${h.desc}」` : el.min !== '0' || el.max !== '1000' ? `범위 ${el.min}~${el.max}` : null),
  'fov-range': (el, h) => (h.name !== '시야각(도)' || !/시야각/.test(h.around) ? `이름 「${h.name}」·둘레 「${h.around}」` : el.min !== '10' || el.max !== '120' ? `범위 ${el.min}~${el.max}` : null),
  'export-size': (_, h) => (!/^(화면 크기|2배 크기) \d+ × \d+$/.test(h.name) ? `이름 「${h.name}」에 화소 크기 없음` : null),
  'export-check': (_, h) => (!['배경 투명(PNG)', '글·치수·측정 넣기'].includes(h.name) ? `이름 「${h.name}」` : null),
  opt: (_, h) => (!h.name || !h.desc ? `이름 「${h.name}」·풀이 「${h.desc}」` : null),
  tag: (_, h) => (!/보이기$/.test(h.name) || !h.desc ? `이름 「${h.name}」·줄 풀이 「${h.desc}」` : null),
  folder: (_, h) => (!/보이기$/.test(h.name) || !/숨기면/.test(h.desc) ? `이름 「${h.name}」·줄 풀이 「${h.desc}」` : null),
  outline: (_, h) => (!/보이기$/.test(h.name) ? `이름 「${h.name}」` : null),
  found: (_, h) => (!/보이기$/.test(h.name) || !/보이기·숨기기/.test(h.desc) ? `이름 「${h.name}」·풀이 「${h.desc}」` : null),
  tree: (_, h) => (!/보이기$/.test(h.name) || !h.desc ? `이름 「${h.name}」·풀이 「${h.desc}」` : null),
  attr: (_, h) => (!/전체 값$/.test(h.name) ? `이름 「${h.name}」` : null),
};

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;
let root: HTMLElement;
let dispose: (() => void) | undefined;

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다(19번 공용 설정과 함께)
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — abbr330과 같은 모듈 + 그림 저장 조각, 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/picklist'), import('../../src/app/scenecam'), import('../../src/app/exporter')]) await m;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  // 넓은 마우스 화면(어느 질의도 맞지 않음 — 측정값 칸은 3D 보기 오른쪽 아래)
  vi.stubGlobal('matchMedia', (media: string) => ({
    media,
    matches: false,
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
  const u = URL as unknown as Record<string, unknown>;
  const urls = [u.revokeObjectURL];
  u.revokeObjectURL = (): void => undefined;
  undo.push(() => ([u.revokeObjectURL] = urls));
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onError);
  undo.push(() => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onError);
  });
  history.replaceState(null, '', '/opencad-skp/');
  root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  dispose = await installLocalization(root);
  await settle();
});
afterAll(() => {
  a?.stopSlideshow();
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  dispose?.();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  // 공용 규칙 19번: matchMedia·그림 틀·ResizeObserver 가짜를 되돌린다
  vi.unstubAllGlobals();
  frames.clear();
  for (const s of spies.splice(0)) {
    for (const r of s.mock.results)
      if (r.type === 'return') {
        clearTimeout(r.value as ReturnType<typeof setTimeout>);
        clearInterval(r.value as ReturnType<typeof setInterval>);
      }
    s.mockRestore();
  }
});

describe('336차 실제 앱 — 칸마다 무엇·단위·도움이 닿고, 표 밖 칸·placeholder·number 칸이 없다', () => {
  it('첫 화면 · 줄자·각도기 측정값 칸 · 카메라 띠 · 단면 · 태그 탭 · 구성 탭(찾기) · 그림 저장 창', async () => {
    const c = checker();
    const errs = uncaught.length;
    const seen = new Map<string, number>();
    const tally: string[] = [];
    /** 상태 하나: 보이는(숨은 조상 없는) 칸마다 표 열쇠와 도움이 닿는지, placeholder·number 칸 0 */
    const take = (state: string): void => {
      const fields = [...root.querySelectorAll<HTMLInputElement>('input, select, textarea')].filter((el) => !el.closest('[hidden]'));
      const keys: string[] = [];
      for (const el of fields) {
        const key = keyOf(el);
        c.see(`${state}: 표 밖 칸 ${el.localName}[type=${el.getAttribute('type')}].${el.className} 「${helpOf(el).name}」`, !!key);
        if (!key) continue;
        keys.push(key);
        seen.set(key, (seen.get(key) ?? 0) + 1);
        const why = NEED[key]?.(el, helpOf(el)) ?? null;
        c.see(`${state}: ${key} 도움이 닿지 않음 — ${why}`, !why);
      }
      c.see(`${state}: (다) placeholder 칸 ${root.querySelectorAll('[placeholder]').length}`, root.querySelectorAll('[placeholder]').length === 0);
      c.see(`${state}: 넘는 값을 끝 값으로 바꿀 수 있는 number 칸 ${root.querySelectorAll('input[type=number]').length}`, root.querySelectorAll('input[type=number]').length === 0);
      tally.push(`${state} ${[...new Set(keys)].map((k) => `${k} ${keys.filter((x) => x === k).length}`).join('·') || '칸 0'}`);
    };

    // 1. 첫 화면(문서 없음): 도구 막대의 단면 위치 막대(꺼짐)뿐 — 파일 칸은 숨김(셈 밖)
    take('첫 화면');

    // 2. 문서 + 줄자: 넓은 화면 측정값 칸(길이) — 이름표·넣는 법 title·지금 값 글의 단위
    expect(await a.ensureViewer()).toBe(true);
    await until(() => !!a.measureTool, '측정 도구를 만드는 중');
    const d = createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });
    await a.setDoc(d);
    a.toggleMeasure(true);
    await until(() => !!a.measureTool?.active && !a.vcb.el.hidden, '줄자 켜기 — 측정값 칸');
    const live = (a.measureTool as unknown as { opts: { onLive(v: number | null, k: 'length' | 'angle'): void } }).opts;
    live.onLive(1300, 'length');
    await settle();
    take('줄자 측정값 칸');
    const input = a.vcb.input;
    const msg = document.getElementById(input.getAttribute('aria-describedby') ?? '');
    c.see(`(나) 길이 지금 값 글 「${input.value}」에 단위`, /\d/.test(input.value) && /(mm|cm|m|"|'|ft|in)$/.test(input.value.trim()));
    // ㉣ 설명(aria-describedby)은 평소 빈 알림 칸 · ㉠ 넣는 법 title에는 예시가 없고 틀린 뒤 알림에만
    c.see(`㉣ 측정값 칸 설명 칸 hidden=${msg?.hidden}·글 「${squash(msg?.textContent)}」`, !!msg && msg.hidden && !squash(msg.textContent));
    c.see(`㉠ 길이 title 「${input.title}」에 예시 없음`, !/예:/.test(input.title));
    input.value = 'abc';
    a.vcb.submit();
    await settle();
    c.see(`㉠ 틀린 뒤 알림 「${squash(msg?.textContent)}」에 예시`, !!msg && !msg.hidden && /예: 1200 · 1\.2 m/.test(msg.textContent ?? ''));
    a.vcb.cancel();
    await settle();

    // 3. 각도기: 측정값 칸(각도) — 이름표·title의 도·경사 꼴·지금 값 글 °
    a.toggleProtractor();
    await until(() => !a.vcb.el.hidden && a.vcb.el.querySelector('label')?.textContent === '각도', '각도기 — 측정값 칸 각도');
    live.onLive(30, 'angle');
    await settle();
    take('각도기 측정값 칸');
    c.see(`(나) 각도 title 「${input.title}」에 도·경사 꼴`, /도, 경사 1:6/.test(input.title));
    c.see(`(나) 각도 지금 값 글 「${input.value}」에 °`, /\d/.test(input.value) && /°$/.test(input.value.trim()));
    a.setMeasureMode(null);
    await settle();

    // 4. 카메라 띠: 시야각 막대(보이는 이름·값 글 °·10~120)
    a.openCamBar();
    await settle();
    c.see(`시험 틀: 카메라 띠 열림`, !a.els.camBar.hidden);
    take('카메라 띠');
    c.see(`(나) 시야각 보이는 값 글 「${a.els.fovValue.textContent}」`, /^\d+°$/.test(a.els.fovValue.textContent ?? ''));

    // 5. 단면 X: 단면 위치 막대(켜짐) — ㉢ 보이는 이름표·값 글 없음, 화면 읽기 값은 %
    a.setSectionAxis('x');
    await settle();
    const sec = a.els.secRange;
    c.see(`시험 틀: 단면 위치 막대 켜짐 disabled=${sec.disabled}`, !sec.disabled);
    take('단면 X');
    c.see(`(나) 단면 위치 화면 읽기 값 「${sec.getAttribute('aria-valuetext')}」`, /^\d+(\.\d+)?%$/.test(sec.getAttribute('aria-valuetext') ?? ''));
    c.see(`㉢ 단면 위치 막대 보이는 이름표 ${sec.labels?.length ?? 0}·둘레 글 「${labelText(sec.parentElement, sec).replace(/[XYZ]/g, '').trim()}」`, (sec.labels?.length ?? 0) === 0);
    a.setSectionAxis(null);
    await settle();

    // 6. 태그 탭: 보기 체크·태그·태그 폴더 보이기
    a.setPanelOpen(true);
    d.panelTab = 'tags';
    a.panel.show(d);
    await settle();
    take('태그 탭');

    // 7. 구성 탭: 나무 줄 보이기·찾기 칸, 찾은 줄 보이기
    d.panelTab = 'outline';
    a.panel.show(d);
    await settle();
    const search = root.querySelector<HTMLInputElement>('input.search-input');
    const first = squash(root.querySelector('.trow .name')?.firstChild?.textContent).slice(0, 2);
    take('구성 탭');
    c.see(`시험 틀: 찾기 칸·첫 줄 이름 「${first}」`, !!search && !!first);
    if (search && first) {
      search.value = first;
      search.dispatchEvent(new Event('input', { bubbles: true }));
      await until(() => !!root.querySelector('.search-row'), '찾은 줄');
      await settle();
      take('구성 탭 찾기');
    }

    // 8. 그림 저장 창: 크기 고르기 둘·체크 둘
    a.savePng();
    await until(() => !!document.querySelector('.export-dialog'), '그림 저장 창');
    await settle();
    take('그림 저장 창');
    c.see(`(나) 그림 저장 크기 무리 이름 「${document.querySelector('.export-dialog legend')?.textContent}」`, document.querySelector('.export-dialog legend')?.textContent === '크기');
    a.savePng();
    await settle();

    // 꼭 본 칸(예제 모형에 있는 것): 측정값 칸·찾기·막대 둘·그림 저장·태그·나무 줄·찾은 줄
    for (const k of ['vcb', 'search', 'sec-range', 'fov-range', 'export-size', 'export-check', 'tag', 'tree', 'found']) c.see(`시험 틀: ${k} 칸을 보지 못함`, (seen.get(k) ?? 0) > 0);
    expect(c.bad, `어긴 것 ${c.bad.length} · 셈 ${tally.join(' / ')}`).toEqual([]);
    expect(uncaught.slice(errs), '잡히지 않은 예외 없음').toEqual([]);
  });
});
