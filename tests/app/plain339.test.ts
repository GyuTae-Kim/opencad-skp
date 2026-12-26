// @vitest-environment jsdom
/**
 * 339차: 쉬운 말·날 오류 글 감사(WCAG 3.1.2 부분 언어 — AA라 고침, 3.1.5 읽기 수준 — AAA라 판단 거리. NC 325차와 같은 주제).
 * 앱이 알림 상자에 잇는 오류 값(브라우저·JS 엔진·GL 드라이버의 영어 글 — i18n.ts errorParts, 해석기 까닭 글 — warntext.ts warningParts)이
 * 화면 언어 글 마디 안에 lang 없이 섞이지 않는지(날 글은 지우지 않고 lang="en" 마디로 — 252차 FileText.lang 꼴), 오류 값 앞에 원문(알림 제목)이 있는지 본다.
 * (ㄱ) 소스 글 표: src/app·src/worker에서 오류 값을 글로 잇는 줄을 파일마다 세어 판정과 함께 고정한다(새 자리가 생기면 여기서 걸린다 — 보이면 lang 가름 길로).
 * (ㄴ) 가름 표: errorParts·warningParts가 날 영어 글(통째, 또는 한 마디 한국어 머리 뒤)만 lang="en" 조각으로 두고, 한국어 글·두 겹 머리·파일 이름 든 까닭은 예전 한 조각.
 * (ㄷ) 실제 앱(SkpViewerApp.mount + 번역층 — 다섯 언어): 가짜 fetch 실패·HTTP 404(주소 받기), 가짜 코어 받기 실패(3D 보기 — GL 로그·JS 오류, 한국어 코어 글은 대조),
 *     가짜 측정 도구 받기 실패, 가짜 해석 워커(error 사건·error 응답·빈 장면 + 해석기 까닭 글 — worker/notice.ts), 일부만 읽은 알림(damageNotice)을 띄워
 *     알림 글 칸에서 날 글 마디의 lang·날 글이 남았는지·원문 제목·다른 언어 화면에 남은 한글을 본다.
 * core.ts 받기 함수는 가짜로 바꾼다(loadfail229 꼴 — vi.doMock 뒤 모듈을 새로 받으므로 번역층·워커 알림도 같은 그래프에서 받는다). 어긴 것 목록 전체를 메시지로.
 * 기다림은 조건과 마감 시간(vi.waitFor — 공용 규칙 13번). 파일 끝에 주소·전역 가짜·문서·번역층을 되돌린다.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { rowDoc } from './rowdoc';

type AppModule = typeof import('../../src/app/app');
type CoreModule = typeof import('../../src/app/core');
type I18nModule = typeof import('../../src/app/i18n');
type WarnModule = typeof import('../../src/app/warntext');
type NoticeModule = typeof import('../../src/worker/notice');
type Mixed = import('../../src/app/filetext').Mixed;

const SRC = resolve(__dirname, '../../src');
const read = (f: string): string => readFileSync(resolve(SRC, f), 'utf8');
const HANGUL = /[가-힣]/;

// ───────────────────────── (ㄱ) 소스 글 표 ─────────────────────────

/** 오류 값을 글로 잇는 줄(주석 줄 빼고): 오류 글 읽기·글로 바꾸기·워커 응답 글·errorText·errorParts·warningParts */
const JOIN = /\b(?:e|err|error)\.message\b|\(ev as ErrorEvent\)\.message|String\((?:e|err|error)(?: \?\? '')?\)|\bm\.message\b|errorText\(|errorParts\(|warningParts\(/;
/** 파일마다 [줄 수, 판정] — 「보임」은 사용자 화면에 닿는 자리(나머지는 함수·이음·가름·보이지 않음) */
const JOINS: Record<string, [number, string]> = {
  'app/app.ts': [8, '보임 — 알림 글 칸: 원문 제목 + errorParts(주소 받기·예제 만들기·파일 열기·3D 보기·측정 도구·그림 저장·공유용 HTML 저장 — 유입 ④-2·CSV 저장 — 558차)'],
  'app/client.ts': [4, '이음 — 해석 워커 오류(만들기·보내기·error 응답·error 사건)를 Error로 → app.ts 파일 열기 알림'],
  'app/compareview.ts': [1, '보임 — 견주기 실패의 까닭(견주기 탭 상태 줄, errorParts — 조각을 받지 못하면 chunkFailText. 561차)'],
  'app/core.ts': [1, '가름만 — 조각 받기 실패 알아봄(글은 chunkFailText 원문)'],
  'app/exportmesh.ts': [2, '보임 — 만들기·공유 실패의 까닭(notify → app.ts 알림 「3D 파일을 저장하지 못했습니다」 아래 — 559차)'],
  'app/i18n.ts': [2, '함수 — errorParts(날 영어 글을 lang="en" 조각으로)'],
  'app/infotab.ts': [1, '보임 — 정보 탭 경고 줄(warningParts)'],
  'app/platesview.ts': [3, '보임 — 판 부품을 찾지 못한 까닭(판 부품 탭 상태 줄, errorParts — 563차), 더할 파일을 읽지 못한 까닭(여러 현장 함께 재단의 까닭 줄 — 609차), 가구를 짓지 못한 까닭(크기를 바꾼 가구의 까닭 줄 — 614차)'],
  'app/versusview.ts': [1, '보임 — 앞 판의 부품과 견주지 못한 까닭(판 부품 탭 상태 줄, errorParts — 572차)'],
  'app/protocol.ts': [3, '함수 — errorText(오류 값 → 글)'],
  'app/release.ts': [6, '보이지 않음 — 무늬 다시 손질 실패는 평균색으로 그린다(글 버림)'],
  'app/warntext.ts': [1, '함수 — warningParts(해석기 까닭 글 — 날 영어 까닭은 lang="en")'],
  'worker/notice.ts': [4, '보임 — 해석 워커가 만든 알림(warningParts) → app.ts 알림 글 칸'],
  'worker/parse.worker.ts': [1, '이음 — 해석 오류 글(errorText)을 화면으로'],
  'worker/recolor.worker.ts': [1, '이음 — 손질 오류 글(보이지 않음)'],
};

describe('339차 (ㄱ) 소스 글 표', () => {
  it('오류 값을 글로 잇는 줄은 표의 파일·수 그대로(보이는 자리 20줄 — 614차 +1·609차 +1·572차 +1·563차 +1·561차 +1· 유입 ④-2 +1·558차 +1·559차 +2), app.ts의 errorParts 여덟은 모두 한국어 원문 제목이 앞선 오류 알림', () => {
    const got: Record<string, number> = {};
    for (const dir of ['app', 'worker'])
      for (const f of readdirSync(resolve(SRC, dir)).filter((x) => x.endsWith('.ts'))) {
        const n = read(`${dir}/${f}`)
          .split('\n')
          .filter((l) => JOIN.test(l) && !/^\s*(?:\/\/|\*|\/\*)/.test(l)).length;
        if (n) got[`${dir}/${f}`] = n;
      }
    const bad: string[] = [];
    for (const k of new Set([...Object.keys(got), ...Object.keys(JOINS)]))
      if (got[k] !== JOINS[k]?.[0]) bad.push(`${k}: ${got[k] ?? 0}줄 — 표 ${JOINS[k]?.[0] ?? 0}줄(${JOINS[k]?.[1] ?? '새 자리 — 보이면 errorParts·warningParts 길로'})`);
    const shown = Object.values(JOINS).filter(([, why]) => why.startsWith('보임')).reduce((s, [n]) => s + n, 0);
    if (shown !== 20) bad.push(`보이는 자리 ${shown}줄 — 20이어야`);
    // 원문 없이 날 글만 홀로 뜨는 알림이 없다: 오류 값 앞에 한국어 제목(사전 열쇠 — 화면 언어로 옮긴다)
    const lines = read('app/app.ts').split('\n').filter((l) => /errorParts\(/.test(l));
    for (const l of lines)
      if (!/this\.showNotice\('error', (?:'[^']*[가-힣][^']*'|mix`[^`]*[가-힣][^`]*`), /.test(l)) bad.push(`app.ts 원문 제목 없는 오류 값: ${l.trim().slice(0, 90)}`);
    if (lines.length !== 8) bad.push(`app.ts errorParts 줄 ${lines.length} — 8이어야`);
    expect(bad, bad.join('\n')).toEqual([]);
  });
});

// ───────────────────────── 모듈(가짜 core 받기 뒤 새로 받는다) ─────────────────────────

/** 가짜 받기 함수가 거부할 값 */
const fail: { viewer: unknown; measure: unknown } = { viewer: null, measure: null };
let app: AppModule;
let i18n: I18nModule;
let warn: WarnModule;
let notice: NoticeModule;
let dispose: (() => void) | null = null;

/** 날 영어 글(브라우저·JS 엔진·GL 드라이버가 내는 꼴) */
const RAW = {
  fetch: 'Failed to fetch',
  http: 'HTTP 404',
  gl: "ERROR: 0:12: 'texture' : no matching overloaded function found",
  js: "Cannot read properties of null (reading 'getParameter')",
  measure: 'Maximum call stack size exceeded',
  worker: 'Uncaught RangeError: Array buffer allocation failed',
  thrown: 'Invalid typed array length: 4294967295',
  reason: 'Offset is outside the bounds of the DataView',
  inflate: 'incorrect header check',
} as const;
/** 코어 사전 틀 「3D 셰이더 컴파일 실패: {0}」 꼴(한 마디 한국어 머리 + GL 로그) */
const SHADER = `3D 셰이더 컴파일 실패: ${RAW.gl}`;
const KOREAN_CORE = '이 브라우저는 WebGL2를 지원하지 않아 3D 보기를 열 수 없습니다';
const WARN_EMPTY = `SketchUp 파일을 읽지 못했습니다: ${RAW.reason}`;
const WARN_DAMAGE = `model.dat를 끝까지 풀지 못해 앞부분만 읽었습니다(${RAW.inflate})`;

/** 가짜 해석 워커의 답 꼴 */
let workerMode: 'event' | 'message' | 'empty' = 'event';
class FakeWorker {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  onmessageerror: ((ev: Event) => void) | null = null;
  postMessage(data: { id: number; type: string; name: string }): void {
    if (data.type !== 'open') return;
    const mode = workerMode;
    setTimeout(() => {
      if (mode === 'event') this.onerror?.(new ErrorEvent('error', { message: RAW.worker, cancelable: true }));
      else if (mode === 'message') this.onmessage?.({ data: { id: data.id, type: 'error', message: RAW.thrown } } as MessageEvent);
      else {
        const scene = { meshes: [], lines: [], points: [], warnings: [WARN_EMPTY], meta: { version: '23.0.1' } };
        const empty = notice.emptySceneNotice(scene as unknown as Parameters<NoticeModule['emptySceneNotice']>[0], data.name);
        this.onmessage?.({ data: { id: data.id, type: 'done', result: { scene, empty } } } as MessageEvent);
      }
    }, 0);
  }
  terminate(): void {}
}
let fetchMode: 'network' | '404' = 'network';
const fakeFetch = async (): Promise<Response> => {
  if (fetchMode === 'network') throw new TypeError(RAW.fetch);
  return { ok: false, status: 404, blob: async () => new Blob() } as unknown as Response;
};

beforeAll(async () => {
  vi.resetModules();
  vi.doMock('../../src/app/core', async (importOriginal) => {
    const m = await importOriginal<CoreModule>();
    return {
      ...m,
      loadViewerCore: () => Promise.reject(fail.viewer),
      loadMeasure: () => Promise.reject(fail.measure),
      // 놓기 조각(openBlob이 받기 시작한다) — 이 시험에서는 오지 않는다(받지 않으면 워커에 알리지 않는다)
      loadRelease: () => new Promise(() => undefined),
    };
  });
  app = await import('../../src/app/app');
  i18n = await import('../../src/app/i18n');
  warn = await import('../../src/app/warntext');
  notice = await import('../../src/worker/notice');
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('fetch', fakeFetch);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterAll(() => {
  dispose?.();
  dispose = null;
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.doUnmock('../../src/app/core');
});

// ───────────────────────── (ㄴ) 가름 표 ─────────────────────────

type Snap = (string | { file: string; lang?: string })[];
const snap = (m: Mixed): Snap => m.map((p) => (typeof p === 'string' ? p : p.lang ? { file: p.file, lang: p.lang } : { file: p.file }));

describe('339차 (ㄴ) 날 영어 글 가름(errorParts·warningParts)', () => {
  it('날 영어 글(통째·한 마디 한국어 머리 뒤)만 lang="en" 조각 — 한국어 글·두 겹 머리·파일 이름 든 까닭·일본어 글은 예전 한 조각, 화면 마디는 lang 단 translate="no" 묶음', () => {
    const errs: [string, unknown, Snap][] = [
      ['브라우저 받기 실패', new TypeError(RAW.fetch), [{ file: RAW.fetch, lang: 'en' }]],
      ['HTTP 상태(앱이 지은 글)', new Error(RAW.http), [{ file: RAW.http, lang: 'en' }]],
      ['워커 error 사건 글', new Error(RAW.worker), [{ file: RAW.worker, lang: 'en' }]],
      ['Safari 글(굽은 따옴표)', new Error('The operation couldn’t be completed.'), [{ file: 'The operation couldn’t be completed.', lang: 'en' }]],
      // 359차: 글 없이 이름만 남은 오류는 내부 꼴 — 글 칸에 두지 않는다(원문 제목만, 값은 콘솔 — rawerror359)
      ['빈 글(오류 이름 — 359차 내부 꼴)', new TypeError(''), []],
      ['GL 로그 — 코어 사전 틀 머리 뒤', new Error(SHADER), ['3D 셰이더 컴파일 실패: ', { file: RAW.gl, lang: 'en' }]],
      ['한국어 코어 글', new Error(KOREAN_CORE), [{ file: KOREAN_CORE }]],
      ['두 겹 머리 + 파일 이름', 'SketchUp 파일을 읽지 못했습니다: ZIP 항목이 잘렸습니다: model.dat', [{ file: 'SketchUp 파일을 읽지 못했습니다: ZIP 항목이 잘렸습니다: model.dat' }]],
      ['한국어 까닭 + 크기', new Error('그림을 만들지 못했습니다(1024×768)'), [{ file: '그림을 만들지 못했습니다(1024×768)' }]],
      ['일본어 글(라틴 아님)', new Error('ネットワークエラー'), [{ file: 'ネットワークエラー' }]],
    ];
    const warns: [string, Snap][] = [
      [WARN_EMPTY, ['SketchUp 파일을 읽지 못했습니다: ', { file: RAW.reason, lang: 'en' }]],
      [WARN_DAMAGE, ['model.dat를 끝까지 풀지 못해 앞부분만 읽었습니다(', { file: RAW.inflate, lang: 'en' }, ')']],
      [`형상을 읽다 멈췄습니다 — 그 앞까지만 그립니다: ${RAW.thrown}`, ['형상을 읽다 멈췄습니다 — 그 앞까지만 그립니다: ', { file: RAW.thrown, lang: 'en' }]],
      ['SketchUp 파일을 읽지 못했습니다: ZIP 항목이 잘렸습니다: model.dat', ['SketchUp 파일을 읽지 못했습니다: ', { file: 'ZIP 항목이 잘렸습니다: model.dat' }]],
      ['장면 목록을 풀지 못했습니다(DEFLATE: 입력이 잘렸습니다)', ['장면 목록을 풀지 못했습니다(', { file: 'DEFLATE: 입력이 잘렸습니다' }, ')']],
    ];
    const bad: string[] = [];
    const nodes = (m: Mixed): string[] =>
      i18n.mixNodes(m).flatMap((n) => (typeof n === 'string' ? [] : [`${(n as HTMLElement).getAttribute('translate')}|${(n as HTMLElement).lang}|${n.textContent}`]));
    for (const [what, e, want] of errs) {
      const got = snap(i18n.errorParts(e));
      if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`errorParts ${what}: ${JSON.stringify(got)} — 기대 ${JSON.stringify(want)}`);
      const raw = want.find((p) => typeof p !== 'string' && p.lang);
      // 화면 마디(알림 글 칸 — mixNodes): 날 글은 lang="en" translate="no" 묶음 하나, 나머지 묶음은 lang 없이
      const spans = nodes(i18n.errorParts(e));
      const tagged = spans.filter((s) => s.split('|')[1]);
      if (raw && typeof raw !== 'string' && JSON.stringify(tagged) !== JSON.stringify([`no|en|${raw.file}`])) bad.push(`화면 마디 ${what}: ${JSON.stringify(spans)}`);
      if (!raw && tagged.length) bad.push(`화면 마디 ${what}: lang 단 마디 ${JSON.stringify(tagged)} — 없어야`);
    }
    for (const [w, want] of warns) {
      const got = snap(warn.warningParts(w));
      if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`warningParts ${w}: ${JSON.stringify(got)} — 기대 ${JSON.stringify(want)}`);
      // 정보 탭 경고 줄(infotab.ts — li에 mixNodes(warningParts(w)))
      const raw = want.find((p) => typeof p !== 'string' && p.lang);
      const tagged = nodes(warn.warningParts(w)).filter((s) => s.split('|')[1]);
      if (JSON.stringify(tagged) !== JSON.stringify(raw && typeof raw !== 'string' ? [`no|en|${raw.file}`] : [])) bad.push(`경고 줄 마디 ${w}: ${JSON.stringify(tagged)}`);
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });
});

// ───────────────────────── (ㄷ) 실제 앱 ─────────────────────────

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  els: { notice: HTMLElement };
  doc: unknown;
  ensureViewer(again?: () => unknown): Promise<boolean>;
  toggleMeasure(on?: boolean): void;
  openUrl(url: string, name?: string): Promise<void>;
  openFile(file: File): Promise<boolean>;
  showNotice(kind: 'info' | 'warn' | 'error', title: string | Mixed, text: string | Mixed): boolean;
  closeNotice(): void;
}
interface Case {
  what: string;
  /** 한국어 화면의 알림 제목(원문) */
  title: string;
  /** 알림 글 칸에 남아야 할 날 영어 글(null — 한국어 글 대조: lang 단 마디가 없어야) */
  raw: string | null;
  /**
   * 다른 언어 화면에 남는 한국어(알려진 판단 거리 — 339차 표): 일부만 읽은 알림은 사전 틀 「파일이 잘렸거나 … 그렸습니다. {0}」이 뒤의 해석기 경고를
   * 그대로 끼워(틀 자리 값은 옮기지 않는다 — 사이트 키트 translate) 둘째 문장 머리가 한국어로 남는다. 고치면(새 틀 열쇠·알림 글 문장마다 옮기기 — 결정 거리) 여기서 뺀다.
   * 498차가 고쳐 뺐다(문장마다 옮기기 — 지금 이 칸을 쓰는 경우 0, 새 알려진 남음이 생길 때만 쓴다)
   */
  leftKorean?: string;
  run(a: Inner): unknown;
}
const CASES: Case[] = [
  { what: '주소 받기 — 브라우저 글', title: '"a.skp" 파일을 받지 못했습니다', raw: RAW.fetch, run: (a) => ((fetchMode = 'network'), a.openUrl('/m/a.skp', 'a.skp')) },
  { what: '주소 받기 — HTTP 상태', title: '"b.skp" 파일을 받지 못했습니다', raw: RAW.http, run: (a) => ((fetchMode = '404'), a.openUrl('/m/b.skp', 'b.skp')) },
  { what: '3D 보기 — GL 로그', title: '3D 보기를 열 수 없습니다', raw: RAW.gl, run: (a) => ((fail.viewer = new Error(SHADER)), a.ensureViewer()) },
  { what: '3D 보기 — JS 오류', title: '3D 보기를 열 수 없습니다', raw: RAW.js, run: (a) => ((fail.viewer = new TypeError(RAW.js)), a.ensureViewer()) },
  { what: '3D 보기 — 한국어 코어 글(대조)', title: '3D 보기를 열 수 없습니다', raw: null, run: (a) => ((fail.viewer = new Error(KOREAN_CORE)), a.ensureViewer()) },
  {
    what: '측정 도구',
    title: '측정 도구를 열 수 없습니다',
    raw: RAW.measure,
    run: (a) => {
      fail.measure = new RangeError(RAW.measure);
      a.doc = rowDoc();
      a.toggleMeasure(true);
    },
  },
  { what: '파일 열기 — 해석 워커 error 사건', title: '"c.skp" 파일을 열지 못했습니다', raw: RAW.worker, run: (a) => ((workerMode = 'event'), a.openFile(new File([new Uint8Array(8)], 'c.skp'))) },
  { what: '파일 열기 — 해석 워커 error 응답', title: '"d.skp" 파일을 열지 못했습니다', raw: RAW.thrown, run: (a) => ((workerMode = 'message'), a.openFile(new File([new Uint8Array(8)], 'd.skp'))) },
  { what: '파일 열기 — 빈 장면 + 해석기 까닭 글', title: '"e.skp" 파일을 열지 못했습니다', raw: RAW.reason, run: (a) => ((workerMode = 'empty'), a.openFile(new File([new Uint8Array(8)], 'e.skp'))) },
  {
    what: '일부만 읽음 — 해석기 까닭 글',
    title: '"f.skp" 파일의 일부만 보입니다',
    raw: RAW.inflate,
    // 498차: 알려진 한국어 남음(leftKorean 'model.dat를 끝까지 풀지 못해 앞부분만 읽었습니다(')을 뺐다 — 두 문장을 줄 바꿈으로 갈라 번역기가 줄마다 옮김(damagelang498)
    run: (a) => {
      const n = notice.damageNotice({ warnings: [WARN_DAMAGE], meta: { damaged: true } }, 'f.skp')!;
      a.showNotice('warn', n.title, n.text);
    },
  },
];
const CODES = ['ko', 'en', 'ja', 'zh-CN', 'de'] as const;

/** 글 마디의 실제 언어(가장 가까운 lang — 없으면 문서 언어) */
const langAt = (t: Node): string => (t instanceof Element ? t : t.parentElement)?.closest('[lang]')?.getAttribute('lang') ?? '';
function textNodes(el: Node): Text[] {
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const out: Text[] = [];
  for (let t = w.nextNode(); t; t = w.nextNode()) out.push(t as Text);
  return out;
}

describe('339차 (ㄷ) 실제 앱 알림의 날 오류 글', () => {
  it('다섯 언어 화면에서 날 영어 오류 글은 지우지 않고 lang="en" 마디(3.1.2), 앞에 원문 제목, 다른 언어 화면에 한글이 남지 않고 한국어 오류 글은 lang 없이', async () => {
    const bad: string[] = [];
    for (const code of CODES) {
      history.replaceState(null, '', code === 'ko' ? '/opencad-skp/' : `/opencad-skp/${code}/`);
      const root = document.body.appendChild(document.createElement('div'));
      root.id = 'app';
      const view = new app.SkpViewerApp(root);
      view.mount();
      dispose = await i18n.installLocalization(root);
      const a = view as unknown as Inner;
      const n = a.els.notice;
      for (const c of CASES) {
        const at = `${code} ${c.what}:`;
        a.closeNotice();
        fail.viewer = fail.measure = null;
        await c.run(a);
        try {
          await vi.waitFor(
            () => {
              if (n.hidden) throw new Error('알림이 아직 없음');
            },
            { timeout: 3000, interval: 5 },
          );
        } catch {
          bad.push(`${at} 알림이 뜨지 않음`);
          continue;
        }
        const box = n.querySelector('.notice-text')!;
        const [title, body] = [box.children[0] as HTMLElement, box.children[1] as HTMLElement];
        if (code === 'ko' && title.textContent !== c.title) bad.push(`${at} 제목 「${title.textContent}」 — 「${c.title}」이어야`);
        if (!/\p{L}/u.test((title.textContent ?? '').replace(/"[^"]*"/g, ''))) bad.push(`${at} 원문 제목 없음(날 글만 홀로)`);
        if (code !== 'ko') {
          const all = box.textContent ?? '';
          if (c.leftKorean && !all.includes(c.leftKorean)) bad.push(`${at} 알려진 한국어 남음 「${c.leftKorean}」이 없음 — 고쳤으면 표(leftKorean)에서 뺀다`);
          if (HANGUL.test(c.leftKorean ? all.replace(c.leftKorean, '') : all)) bad.push(`${at} 한글이 남음 「${all}」`);
        }
        const tagged = [...box.querySelectorAll<HTMLElement>('[lang]')];
        if (c.raw) {
          if (!body.textContent?.includes(c.raw)) bad.push(`${at} 날 글이 지워짐 「${body.textContent}」`);
          if (!tagged.some((e) => e.textContent === c.raw && e.lang === 'en')) bad.push(`${at} 날 글 「${c.raw}」 마디에 lang="en" 없음(문서 언어 ${document.documentElement.lang})`);
          for (const t of textNodes(body)) if (t.data.includes(c.raw) && langAt(t) !== 'en') bad.push(`${at} 날 글 마디의 실제 언어 ${langAt(t)} — en이어야`);
        }
        const stray = tagged.filter((e) => e.textContent !== c.raw);
        if (stray.length) bad.push(`${at} 날 글 아닌 마디에 lang: ${stray.map((e) => `${e.lang}「${e.textContent}」`).join(' ')}`);
      }
      dispose();
      dispose = null;
      document.body.innerHTML = '';
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });
});
