// @vitest-environment jsdom
/**
 * 359차 (A): 오류 글의 날 원문 감사(NC 345·STEP 356·DWG 467차와 같은 주제). 실제 앱(SkpViewerApp.mount + 번역층 — 화면 언어 ko·en)의
 * 오류 알림 여섯 자리(app.ts errorParts — 주소 받기·예제 만들기·파일 열기·3D 보기·측정 도구·그림 저장)에 오류 값을 가짜로 던져(파일 픽스처 0 —
 * 가짜 fetch·가짜 해석 워커·가짜 코어·측정 도구·예제 받기) 알림 글 칸과 알림 상자(role=alert — 화면 읽기 프로그램이 읽는 글)를 모은다:
 * ② 내부 꼴(값이 글이 아님 「[object Object]」·「undefined」·「null」, 글 없이 이름만 남은 「TypeError」·DOMException 이름 — 워커가 글로 넘긴 것도)은
 *    글 칸에 0 — 원문 제목만, 값은 console.error에(i18n.ts errorParts — 228차 「까닭은 콘솔에」 꼴),
 * ③ 알려진 까닭은 있는 글(끊긴 연결 — 313차, 조각 받기 실패 — chunkFailText, 응답 뒤 글 없이 죽은 해석 워커 — 메모리 글)을 화면 언어로,
 * ④ 다른 언어 화면의 글 칸에 한글 0, ⑤ 알림 상자 글에 내부 꼴 0.
 * 앞 차수 판단은 그대로 본다: 339차 날 영어 문장(있는 글이 없는 브라우저 글)은 지우지 않고 lang="en" 마디 하나 · 313차 연결된 때의 받기 실패(받는 도중 끊김
 * 「network error」)는 그대로(있는 끊김 글은 「연결이 끊겼다」라 연결된 때 맞지 않음 — 결정 거리).
 * core.ts 받기 함수와 예제 만들기는 가짜로 바꾼다(plain339 꼴 — vi.doMock 뒤 모듈을 새로 받는다). 기다림은 조건과 마감 시간(vi.waitFor — 공용 규칙 13번).
 * 어긴 것 목록 전체를 메시지로. 파일 끝에 주소·전역 가짜·navigator.onLine·문서·번역층을 되돌린다.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { rowDoc } from './rowdoc';

type AppModule = typeof import('../../src/app/app');
type CoreModule = typeof import('../../src/app/core');
type I18nModule = typeof import('../../src/app/i18n');
type SampleModule = typeof import('../../src/app/sample');
type Mixed = import('../../src/app/filetext').Mixed;

const HANGUL = /[가-힣]/;
/** 내부 꼴: 글 마디 통째(이름만 남은 오류 포함), 또는 글 속 낱말 */
const INTERNAL_WHOLE = /^(?:\[object \w*\]|undefined|null|\w*(?:Error|Exception))$/;
const INTERNAL_PART = /\[object \w*\]|\bundefined\b|\bnull\b/;

/** 던질 값(같은 값이 콘솔에 가는지 견준다) */
const OBJ = {};
const CODE_OBJ = { code: 22 };
const TYPE_EMPTY = new TypeError('');
const DOM_EMPTY = new DOMException('', 'SecurityError');
const NOT_FOUND = 'A requested file or directory could not be found at the time an operation was processed.';
const QUOTA = 'The quota has been exceeded.';
/** 있는 글(사전 열쇠 — 화면 언어로 옮긴다) */
const OFFLINE = '인터넷 연결이 끊겼습니다. 연결되면 다시 시도하세요.';
const STOPPED = '해석 워커가 멈췄습니다(메모리가 모자랄 수 있습니다)';
const VIEWER_CHUNK = '3D 보기 기능을 받지 못했습니다. 앱의 새 버전이 나왔을 수 있습니다. 새로 고친 뒤 파일을 다시 여세요.';

/** 가짜 받기 함수가 거부할 값(코어·측정 도구·예제 만들기) */
const fail: { viewer: unknown; measure: unknown; sample: unknown } = { viewer: null, measure: null, sample: null };
let app: AppModule;
let i18n: I18nModule;
let dispose: (() => void) | null = null;
/** navigator.onLine(거짓 — 끊긴 연결) */
let online = true;

/** 가짜 해석 워커의 답: error 응답(워커가 errorText로 만든 글) 또는 진행 한 번 뒤 글 없는 error 사건(응답한 워커가 죽음 — 메모리) */
let worker: { reply: string } | 'crash' = 'crash';
class FakeWorker {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  onmessageerror: ((ev: Event) => void) | null = null;
  postMessage(data: { id: number; type: string }): void {
    if (data.type !== 'open') return;
    const mode = worker;
    setTimeout(() => {
      if (mode !== 'crash') this.onmessage?.({ data: { id: data.id, type: 'error', message: mode.reply } } as MessageEvent);
      else {
        this.onmessage?.({ data: { id: data.id, type: 'progress', fraction: 0.4, stage: '모형 요소 읽는 중' } } as MessageEvent);
        this.onerror?.(new ErrorEvent('error', { cancelable: true }));
      }
    }, 0);
  }
  terminate(): void {}
}
/** 가짜 받기: 값을 던지거나(거절), 응답 뒤 몸을 읽다 끊김(Chrome 「network error」) */
let fetchMode: { reject: unknown } | 'cut' = 'cut';
const fakeFetch = async (): Promise<Response> => {
  if (fetchMode !== 'cut') throw fetchMode.reject;
  return {
    ok: true,
    status: 200,
    blob: async () => {
      throw new TypeError('network error');
    },
  } as unknown as Response;
};

let quiet: ReturnType<typeof vi.spyOn>;
beforeAll(async () => {
  vi.resetModules();
  vi.doMock('../../src/app/core', async (importOriginal) => {
    const m = await importOriginal<CoreModule>();
    return {
      ...m,
      loadViewerCore: () => Promise.reject(fail.viewer),
      loadMeasure: () => Promise.reject(fail.measure),
      // 놓기 조각(openBlob이 받기 시작한다) — 이 시험에서는 오지 않는다
      loadRelease: () => new Promise(() => undefined),
    };
  });
  vi.doMock('../../src/app/sample', async (importOriginal) => ({ ...(await importOriginal<SampleModule>()), createSampleSkp: () => Promise.reject(fail.sample) }));
  app = await import('../../src/app/app');
  i18n = await import('../../src/app/i18n');
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('fetch', fakeFetch);
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
  quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterAll(() => {
  dispose?.();
  dispose = null;
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  Reflect.deleteProperty(navigator, 'onLine');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.doUnmock('../../src/app/core');
  vi.doUnmock('../../src/app/sample');
});

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  els: { notice: HTMLElement };
  doc: unknown;
  ensureViewer(again?: () => unknown): Promise<boolean>;
  toggleMeasure(on?: boolean): void;
  openUrl(url: string, name?: string): Promise<void>;
  openSample(): Promise<void>;
  openFile(file: File): Promise<boolean>;
  showNotice(kind: 'info' | 'warn' | 'error', title: string | Mixed, text: string | Mixed): boolean;
  closeNotice(): void;
}
type Case = { what: string; title: string; run(a: Inner): unknown } & (
  | { kind: 'internal'; logged(args: unknown[]): boolean }
  | { kind: 'known'; text: string }
  | { kind: 'raw'; raw: string }
);
/** 그대로 던진 값이 콘솔에 / 워커가 글로 넘긴 값(해석 손님이 Error로 감쌈)이 콘솔에 */
const same = (v: unknown) => (args: unknown[]): boolean => args.includes(v);
const wrapped = (text: string) => (args: unknown[]): boolean => args[0] instanceof Error && args[0].message === text;
const file = (name: string): File => new File([new Uint8Array(8)], name);
const reply = (text: string, name: string) => (a: Inner): Promise<boolean> => ((worker = { reply: text }), a.openFile(file(name)));

const CASES: Case[] = [
  { what: '주소 받기 — 던진 객체', title: '"a.skp" 파일을 받지 못했습니다', kind: 'internal', logged: same(OBJ), run: (a) => ((fetchMode = { reject: OBJ }), a.openUrl('/m/a.skp', 'a.skp')) },
  { what: '주소 받기 — undefined 거절', title: '"b.skp" 파일을 받지 못했습니다', kind: 'internal', logged: same(undefined), run: (a) => ((fetchMode = { reject: undefined }), a.openUrl('/m/b.skp', 'b.skp')) },
  {
    what: '주소 받기 — 끊긴 연결(313차)',
    title: '"c.skp" 파일을 받지 못했습니다',
    kind: 'known',
    text: OFFLINE,
    run: (a) => ((online = false), (fetchMode = { reject: new TypeError('Failed to fetch') }), a.openUrl('/m/c.skp', 'c.skp')),
  },
  { what: '주소 받기 — 연결된 때 받는 도중 끊김(313차 그대로)', title: '"d.skp" 파일을 받지 못했습니다', kind: 'raw', raw: 'network error', run: (a) => ((fetchMode = 'cut'), a.openUrl('/m/d.skp', 'd.skp')) },
  { what: '예제 만들기 — undefined 거절', title: '예제를 만들지 못했습니다', kind: 'internal', logged: same(undefined), run: (a) => ((fail.sample = undefined), a.openSample()) },
  { what: '파일 열기 — 워커가 글로 넘긴 객체', title: '"e.skp" 파일을 열지 못했습니다', kind: 'internal', logged: wrapped('[object Object]'), run: reply('[object Object]', 'e.skp') },
  { what: '파일 열기 — 워커가 넘긴 이름만(글 없는 TypeError)', title: '"f.skp" 파일을 열지 못했습니다', kind: 'internal', logged: wrapped('TypeError'), run: reply('TypeError', 'f.skp') },
  { what: '파일 열기 — 응답 뒤 글 없이 죽은 워커(메모리)', title: '"g.skp" 파일을 열지 못했습니다', kind: 'known', text: STOPPED, run: (a) => ((worker = 'crash'), a.openFile(file('g.skp'))) },
  { what: '파일 열기 — 찾을 수 없음(NotFoundError 글 — 339차)', title: '"h.skp" 파일을 열지 못했습니다', kind: 'raw', raw: NOT_FOUND, run: reply(NOT_FOUND, 'h.skp') },
  { what: '3D 보기 — null 거절', title: '3D 보기를 열 수 없습니다', kind: 'internal', logged: same(null), run: (a) => ((fail.viewer = null), a.ensureViewer()) },
  { what: '3D 보기 — 글 없는 DOMException', title: '3D 보기를 열 수 없습니다', kind: 'internal', logged: same(DOM_EMPTY), run: (a) => ((fail.viewer = DOM_EMPTY), a.ensureViewer()) },
  {
    what: '3D 보기 — 조각 받기 실패(연결됨)',
    title: '3D 보기를 열 수 없습니다',
    kind: 'known',
    text: VIEWER_CHUNK,
    run: (a) => ((fail.viewer = new TypeError('Failed to fetch dynamically imported module: /assets/viewer-x.js')), a.ensureViewer()),
  },
  {
    what: '측정 도구 — 글 없는 TypeError',
    title: '측정 도구를 열 수 없습니다',
    kind: 'internal',
    logged: same(TYPE_EMPTY),
    run: (a) => {
      fail.measure = TYPE_EMPTY;
      a.doc = rowDoc();
      a.toggleMeasure(true);
    },
  },
  // 그림 저장 실패(app.ts savePng notify와 같은 부름 — 까닭은 exporter.ts가 넘긴 값)
  { what: '그림 저장 — 던진 객체', title: '그림을 저장하지 못했습니다', kind: 'internal', logged: same(CODE_OBJ), run: (a) => a.showNotice('error', '그림을 저장하지 못했습니다', i18n.errorParts(CODE_OBJ)) },
  {
    what: '그림 저장 — 저장 공간(QuotaExceededError 글 — 339차)',
    title: '그림을 저장하지 못했습니다',
    kind: 'raw',
    raw: QUOTA,
    // 브라우저의 DOMException은 Error를 잇는다(글 = message) — jsdom DOMException은 잇지 않아 String이 이름을 붙이므로 같은 꼴의 Error로
    run: (a) => a.showNotice('error', '그림을 저장하지 못했습니다', i18n.errorParts(Object.assign(new Error(QUOTA), { name: 'QuotaExceededError' }))),
  },
];
const CODES = ['ko', 'en'] as const;

function textNodes(el: Node): Text[] {
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const out: Text[] = [];
  for (let t = w.nextNode(); t; t = w.nextNode()) out.push(t as Text);
  return out;
}

describe('359차 (A) 실제 앱 오류 알림의 날 원문', () => {
  it('ko·en 화면에서 내부 꼴은 글 칸·알림 상자에 0(원문 제목만, 값은 콘솔), 알려진 까닭은 있는 글, 날 영어 문장은 lang="en" 마디 하나(339차), 다른 언어 글 칸에 한글 0', async () => {
    const bad: string[] = [];
    let seen = 0;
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
        online = true;
        fail.viewer = fail.measure = fail.sample = null;
        const before = quiet.mock.calls.length;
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
        seen++;
        const box = n.querySelector('.notice-text')!;
        const [title, body] = [box.children[0] as HTMLElement, box.children[1] as HTMLElement];
        const shown = (body.textContent ?? '').trim();
        if (n.getAttribute('role') !== 'alert' || !n.classList.contains('error')) bad.push(`${at} 알림 상자 role ${n.getAttribute('role')}·${n.className} — alert·error이어야`);
        if (code === 'ko' && title.textContent !== c.title) bad.push(`${at} 제목 「${title.textContent}」 — 「${c.title}」이어야`);
        if (!/\p{L}/u.test((title.textContent ?? '').replace(/"[^"]*"/g, ''))) bad.push(`${at} 원문 제목 없음`);
        if (code !== 'ko' && HANGUL.test(box.textContent ?? '')) bad.push(`${at} ④ 글 칸에 한글이 남음 「${box.textContent}」`);
        for (const t of textNodes(box)) if (INTERNAL_WHOLE.test(t.data.trim()) || INTERNAL_PART.test(t.data)) bad.push(`${at} ② 글 칸에 내부 꼴 「${t.data}」`);
        if (INTERNAL_PART.test(n.textContent ?? '')) bad.push(`${at} ⑤ 알림 상자 글에 내부 꼴 「${n.textContent}」`);
        const tagged = [...body.querySelectorAll<HTMLElement>('[lang]')].map((e) => `${e.lang}|${e.textContent}`);
        if (c.kind === 'internal') {
          if (shown) bad.push(`${at} ② 글 칸 「${shown}」 — 비어야(원문 제목만)`);
          if (!quiet.mock.calls.slice(before).some(c.logged)) bad.push(`${at} 던진 값이 콘솔(console.error)에 없음`);
        } else if (c.kind === 'known') {
          const want = code === 'ko' ? c.text : i18n.uiText(c.text);
          if (shown !== want) bad.push(`${at} ③ 글 칸 「${shown}」 — 있는 글 「${want}」이어야`);
          if (tagged.length) bad.push(`${at} ③ 날 글 마디 ${JSON.stringify(tagged)} — 없어야`);
        } else if (JSON.stringify(tagged) !== JSON.stringify([`en|${c.raw}`])) bad.push(`${at} 날 문장 마디 ${JSON.stringify(tagged)} — lang="en" 「${c.raw}」 하나여야(339차)`);
      }
      dispose();
      dispose = null;
      document.body.innerHTML = '';
    }
    expect(seen, bad.join('\n')).toBe(CASES.length * CODES.length);
    expect(bad, bad.join('\n')).toEqual([]);
  });
});
