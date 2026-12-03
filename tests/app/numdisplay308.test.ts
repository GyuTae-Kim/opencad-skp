// @vitest-environment jsdom
/**
 * 308차: 치수·숫자 표시 일관성 견딤 감사 — 같은 값(길이·좌표·각도·위치)이 화면 자리마다 같은 자릿수·반올림·단위·부호로 보이는지.
 * 기준(.runtime/r308/progress.md 표): (가) 같은 값이 자리마다 다른 천 단위 글자로 보여 다른 값으로 읽힐 수 있으면 어김,
 * (나) 음의 0·반올림해 0인데 남은 부호·지수 꼴(1e+21)·NaN·Infinity가 화면 글에 나오면 어김, (다) 피트·인치 모형의 모형 단위 자리가 같은 글이고 다시 읽으면 같은 값,
 * (라) 화면 글을 측정값 칸에 다시 붙여 넣을 때 화면 언어(소수 쉼표 — 독일어)에 따라 다른 값이 되면 어김(271차 결정 거리 「정보 탭 2,000 → 2」),
 * (마) 화면 낭독기 글(가상 커서 자리 알림)이 화면 글과 같은 수 글.
 * 실제 앱(numinput271 꼴 — 가짜 WebGL2·가짜 그림 틀, 예제 모형)에 값을 바꾼 문서를 넣고 정보 탭(범위 크기·최소·최대·위도·경도·시간대·북쪽 각)을 그려 읽고,
 * 앱이 같은 문서로 그리는 측정 띠·복사 글(measureLine)·측정값 칸 지금 값(formatLength)·선택 탭(entityInfo)·치수 글(dimensionText)·
 * 가상 커서 자리 알림(keyAtText)·아래 띠 고른 점(panel.ts 꼴 fmtPt + 좌표 단위)을 모아 견준다. 어긴 것은 목록 전체를 한 메시지로 낸다.
 * 고친 것: 정보 탭·아래 띠 fmtNum 천 단위 쉼표(「2,000」 — 독일어 화면에서 2로 읽힘), 1e21 넘는 측정 글의 지수 꼴(units.ts decimalText),
 * 위도·경도의 「0.0000° S」·시간대의 「UTC−0」·「UTC+5:60」(placetext.ts).
 */
import { writeFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, measureLine, measureText, unitLabel, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { fmtPt } from '../../src/app/format';
import { keyAtText, type MeasureToolResult } from '../../src/app/measure';
import { dimensionText } from '../../src/app/annotations';
import { entityInfo } from '../../src/app/entity';
import { latLonText, tzText } from '../../src/app/placetext';
import { formatAngle, formatLength, mmPerSceneUnit, parseLength, type UnitsDisplay } from '../../src/app/units';
import { SkpViewerApp } from '../../src/app/app';

/** 지시문 값(12.34549·-0.0004·0·1e21·-1e-9) + 271차 결정 거리 값 2000·천 단위 값 1234.5678 — 장면 좌표 단위 mm */
const VALUES = [12.34549, -0.0004, 0, 1e21, -1e-9, 2000, 1234.5678];
/** 건축 단위 모형의 값(장면 좌표 단위 인치 — 5' 6 1/2") */
const ARCH_INCH = 66.5;
const MM_UNITS = { lengthUnit: 'mm', lengthFormat: 'decimal', lengthPrecision: 3, anglePrecision: 1 };
const ARCH_UNITS = { lengthUnit: 'inch', lengthFormat: 'architectural', lengthPrecision: 3, anglePrecision: 1 };
const MINUS = '−';

// ───────────────────────── 실제 앱(numinput271 꼴) ─────────────────────────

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

/** 다시 그리기를 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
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
  measureTool: { dispose(): void } | null;
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
let a: Inner;

/** 예제 모형에 값을 넣은 문서: 범위(0 ~ v)·위치(위도·경도·시간대·북쪽 각 = v)·단위 */
function docWith(v: number, units: Record<string, unknown>, sceneUnits: 'mm' | 'inch'): SkpDoc {
  const scene = skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true });
  scene.units = sceneUnits;
  scene.bounds = { min: [0, 0, 0], max: [v, v, v] };
  Object.assign(scene.meta as Record<string, unknown>, { units: units, lengthUnit: units.lengthUnit, location: { latitude: v, longitude: v, tz: v, northAngle: v } });
  return createDoc(SAMPLE_NAME, SAMPLE.length, { scene, ms: 12 });
}

/** 문서를 넣고 정보 탭을 그려 읽는다(이름 → 값) */
async function infoRows(d: SkpDoc): Promise<Map<string, string>> {
  await a.setDoc(d);
  frame();
  await settle();
  const b = document.querySelector<HTMLButtonElement>('#ptab-info');
  expect(b, '패널 「정보」 탭').toBeTruthy();
  b!.click();
  await settle();
  return new Map([...document.querySelectorAll('.prop-row')].map((r) => [r.querySelector('dt')?.textContent ?? '', r.querySelector('dd')?.textContent ?? '']));
}

type Kind = 'length' | 'coord' | 'angle' | 'place';
interface Shown {
  /** 자리 이름(파일:줄) */
  where: string;
  kind: Kind;
  text: string;
}

/** 값 하나를 앱 자리마다 보인 글(정보 탭은 실제 앱 DOM, 나머지는 앱이 같은 문서로 그 자리에 넣는 함수) */
async function shownFor(v: number, units: Record<string, unknown>, sceneUnits: 'mm' | 'inch'): Promise<Shown[]> {
  const rows = await infoRows(docWith(v, units, sceneUnits));
  const d = a.doc!;
  const u: UnitsDisplay = d.units;
  const k = mmPerSceneUnit(d.scene.units);
  const len = (x: number): string => formatLength(x * k, u);
  const out: Shown[] = [];
  const add = (where: string, kind: Kind, text: string | undefined): void => void (text !== undefined && out.push({ where, kind, text }));
  add('정보 탭 범위 크기(infotab.ts 89)', 'coord', rows.get('범위 크기'));
  add('정보 탭 최소(infotab.ts 90)', 'coord', rows.get('최소'));
  add('정보 탭 최대(infotab.ts 90)', 'coord', rows.get('최대'));
  add('정보 탭 위도·경도(placetext.ts latLonText)', 'place', rows.get('위도·경도'));
  add('정보 탭 시간대(placetext.ts tzText)', 'place', rows.get('시간대'));
  add('정보 탭 북쪽 각(infotab.ts 102)', 'angle', rows.get('북쪽 각'));
  const tape: MeasureToolResult = { kind: 'tape', a: [0, 0, 0], b: [v, 0, 0], distance: v, dx: v, dy: v, dz: v };
  add('측정 띠·측정 기록 복사 글(doc.ts measureLine)', 'length', measureLine(tape, u, k));
  add('측정값 칸 지금 값(app.ts 1606 formatLength)', 'length', len(v));
  const info = entityInfo({ kind: 'edge', length: v } as Parameters<typeof entityInfo>[0], u, k);
  add('선택 탭 길이(entity.ts 207)', 'length', info.rows.find((r) => r.label === '길이')?.value);
  add('모형 치수 글(annotations.ts dimensionText)', 'length', dimensionText({ kind: 'linear', text: '', value: v }, u, k));
  add('가상 커서 자리 알림 — 화면 낭독기(measure.ts keyAtText)', 'length', keyAtText('끝점', [len(v), len(v), len(v)]));
  const ul = unitLabel(d.scene.units);
  add('아래 띠 고른 점(panel.ts 557 꼴)', 'coord', `점 ${fmtPt([v, v, v], 1)}${ul ? ` ${ul}` : ''}`);
  const protractor = { kind: 'protractor', center: [0, 0, 0], a: [1, 0, 0], b: [0, 1, 0], angle: v } as unknown as MeasureToolResult;
  add('각도기 결과(doc.ts measureText)', 'angle', measureText(protractor, u, k));
  add('측정값 칸 각도(app.ts 1606 formatAngle)', 'angle', formatAngle(v, u));
  return out;
}

/** 글에서 수 조각(앞의 ~·부호·천 단위 쉼표·소수 포함) */
const tokens = (text: string): string[] => text.match(/(?:~ )?[-−]?\d+(?:,\d{3})*(?:\.\d+)?(?:e[+-]?\d+)?/g) ?? [];

/** 값 하나의 자리 글에서 어긴 것 */
function violations(v: number, shown: readonly Shown[], u: UnitsDisplay): string[] {
  const bad: string[] = [];
  for (const s of shown) {
    const at = `${v} · ${s.where} 「${s.text}」`;
    if (/\d(?:\.\d+)?e[+-]?\d/i.test(s.text)) bad.push(`(나) 지수 꼴 — ${at}`);
    if (/NaN|Infinity|undefined/.test(s.text)) bad.push(`(나) NaN·Infinity — ${at}`);
    if (/(?:^|[^\d.\w])[-−]0(?:\.0+)?(?![\d.])/.test(s.text)) bad.push(`(나) 음의 0 — ${at}`);
    if (/(?:^|[^\d.])0(?:\.0+)?° [SW]\b/.test(s.text)) bad.push(`(나) 반올림해 0인데 남·서 — ${at}`);
    if (new RegExp(`UTC${MINUS}0(?![\\d:])`).test(s.text)) bad.push(`(나) 반올림해 0인데 빼기 — ${at}`);
    if (/:6\d(?!\d)/.test(s.text) && s.kind === 'place') bad.push(`(나) 60분 이상 — ${at}`);
    if (s.kind === 'length' || s.kind === 'coord') {
      // (가) 같은 길이의 측정 띠·선택 탭·측정값 칸은 천 단위 글자가 없다 — 좌표 단위 자리도 같은 꼴이어야 한다
      if (/\d,\d{3}(?!\d)/.test(s.text)) bad.push(`(가) 천 단위 쉼표(같은 길이의 측정 띠는 없음) — ${at}`);
      // (라) 이 글을 측정값 칸에 붙여 넣으면 화면 언어(소수 쉼표 — 독일어)와 상관없이 같은 값
      for (const t of tokens(s.text)) {
        const en = parseLength(t, u, false);
        const de = parseLength(t, u, true);
        if (en !== de) bad.push(`(라) 붙여 넣기 「${t}」 영어 화면 ${en} · 독일어 화면 ${de} — ${at}`);
      }
    }
  }
  return bad;
}

describe('308차: 실제 앱 — 같은 값이 자리마다 같은 꼴(치수·숫자 표시 일관성)', () => {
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

  it('(가)(나)(라)(마) mm 모형: 값 일곱을 자리마다 보이면 지수 꼴·NaN·음의 0·남은 부호·천 단위 쉼표가 없고 붙여 넣으면 화면 언어와 상관없이 같은 값', async () => {
    const bad: string[] = [];
    const table: string[] = [];
    for (const v of VALUES) {
      const shown = await shownFor(v, MM_UNITS, 'mm');
      const u = a.doc!.units;
      expect(shown.length, `${v} 자리 수`).toBeGreaterThanOrEqual(11);
      for (const s of shown) table.push(`${v} | ${s.where} | ${s.text}`);
      bad.push(...violations(v, shown, u));
      // (마) 화면 낭독기 알림 글은 측정 띠와 같은 수 글
      const band = shown.find((s) => s.where.startsWith('측정값 칸 지금 값'))!.text;
      const spoken = shown.find((s) => s.where.startsWith('가상 커서'))!.text;
      if (!spoken.includes(band)) bad.push(`(마) ${v} 알림 글 「${spoken}」에 화면 글 「${band}」 없음`);
    }
    const out = process.env.R308_REPORT;
    if (out) writeFileSync(out, `${table.join('\n')}\n`);
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(다) 건축 단위 모형(66.5인치): 모형 단위 자리는 모두 같은 「5\' 6 1/2"」이고 정보 탭(좌표 단위 인치) 수 글도 측정값 칸이 같은 값으로 읽는다', async () => {
    const shown = await shownFor(ARCH_INCH, ARCH_UNITS, 'inch');
    const u = a.doc!.units;
    expect(u.lengthFormat).toBe('architectural');
    const bad = violations(ARCH_INCH, shown, u);
    const want = '5\' 6 1/2"';
    const mm = ARCH_INCH * 25.4;
    for (const s of shown.filter((x) => x.kind === 'length')) if (!s.text.includes(want)) bad.push(`(다) 모형 단위 자리 「${s.text}」에 「${want}」 없음 — ${s.where}`);
    if (parseLength(want, u) === null || Math.abs(parseLength(want, u)! - mm) > 1e-9) bad.push(`(다) 「${want}」를 다시 읽은 값 ${parseLength(want, u)}`);
    for (const s of shown.filter((x) => x.kind === 'coord'))
      for (const t of tokens(s.text).filter((x) => x !== '0')) {
        const got = parseLength(t, u);
        if (got === null || Math.abs(got - mm) > 1e-9) bad.push(`(다) 좌표 단위 글 「${t}」을 건축 모형 측정값 칸이 읽은 값 ${got}(${mm} mm여야) — ${s.where}`);
      }
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(나) 위도·경도·시간대 글: 반올림해 0이면 북·동·「+」, 분은 먼저 반올림(5.9999시간 = UTC+6), 아주 큰 값도 지수 꼴 없음 — 보통 값은 그대로', () => {
    const cases: [string, string][] = [
      [latLonText(37.5665, 126.978), '37.5665° N, 126.9780° E'],
      [latLonText(-33.9, -70.65), '33.9000° S, 70.6500° W'],
      [latLonText(-0.00004, -1e-9), '0.0000° N, 0.0000° E'],
      [latLonText(-0.00005, -0.00006), '0.0001° S, 0.0001° W'],
      [tzText(9), 'UTC+9'],
      [tzText(-3.5), `UTC${MINUS}3:30`],
      [tzText(5.75), 'UTC+5:45'],
      [tzText(5.9999), 'UTC+6'],
      [tzText(-1e-9), 'UTC+0'],
      [tzText(-0.01), `UTC${MINUS}0:01`],
    ];
    const bad = cases.filter(([got, want]) => got !== want).map(([got, want]) => `「${got}」 ≠ 「${want}」`);
    for (const t of [latLonText(1e21, -1e21), tzText(1e21)]) if (/e[+-]?\d/.test(t)) bad.push(`지수 꼴 「${t}」`);
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
  });
});
