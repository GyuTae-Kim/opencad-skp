// @vitest-environment jsdom
/**
 * 362차: 파일 목록이 빈 끌어 놓기(STEP 357차에서 온 꼴). 메일 첨부·사진 앱의 약속 파일·폴더를 끌면 브라우저가 'Files' 꼴을 싣고도
 * 놓을 때 파일 목록을 비워 줄 수 있다 — 전에는 덮개만 걷히고 아무 알림 없이 끝났다(openFirst가 빈 목록에 false만 돌려줌).
 * 이제 경고 알림 하나(공유 받기 실패처럼 닫을 때까지 남는 무거운 알림 — 화면 읽기 프로그램에 alert). 파일이 든 놓기·파일 아닌 끌기·
 * 입력 칸 놓기는 그대로. jsdom에는 DragEvent·DataTransfer가 없어 dragdrop270 꼴(`new Event` + 가짜 dataTransfer)로 흉내 낸다.
 * 앱은 실제 앱(SkpViewerApp + 번역층) — 3D 보기는 띄우지 않고, 파일이 든 놓기는 openFirst를 갈아 끼워 받은 이름만 적는다
 * (놓은 파일을 실제로 여는 길은 dragdrop270·293이 본다).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { installLocalization } from '../../src/app/i18n';
import { SkpViewerApp } from '../../src/app/app';

/** 새 원문(사전 넷에 함께) */
const EMPTY = '놓은 것에 파일이 없었습니다. 파일로 저장한 뒤 다시 놓거나 "열기"로 골라 주세요.';
/** 언어마다 「열기」 단추 이름을 그 언어의 따옴표로(사전의 다른 「"열기"로 골라 주세요」 글과 같은 꼴) */
const OPEN: Record<string, string> = { en: '"Open"', de: '„Öffnen“', ja: '「開く」', 'zh-CN': '“打开”' };

interface FakeTransfer {
  types: string[];
  files: File[];
  dropEffect: string;
  effectAllowed: string;
}
const transfer = (types: string[], files: File[] = []): FakeTransfer => ({ types, files, dropEffect: 'none', effectAllowed: 'all' });
/** 끌기 사건 하나(거품 올림·취소 가능 — 창의 듣기가 받는다) */
function drag(type: string, dt: FakeTransfer, target: EventTarget = document.body): Event {
  const ev = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(ev, 'dataTransfer', { value: dt });
  target.dispatchEvent(ev);
  return ev;
}

interface Inner {
  doc: unknown;
  dragDepth: number;
  els: { notice: HTMLElement; dropCover: HTMLElement };
  openFirst(files: Iterable<File>): Promise<boolean>;
  closeNotice(): void;
}

const undo: (() => void)[] = [];
const uncaught: string[] = [];
/** 갈아 끼운 openFirst가 받은 파일 이름(놓기 한 번에 한 줄) */
const opened: string[][] = [];
let dispose: (() => void) | undefined;
let inner: Inner | null = null;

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

/** 떠 있는 알림: [종류 class, role, 제목] — 숨었으면 null */
const notice = (a: Inner): [string, string | null, string] | null =>
  a.els.notice.hidden ? null : [a.els.notice.className, a.els.notice.getAttribute('role'), (a.els.notice.querySelector('#notice-title')?.textContent ?? '').trim()];

describe('362차 실제 앱: 파일 목록이 빈 끌어 놓기는 경고 하나 — 파일이 든 놓기·파일 아닌 끌기·입력 칸 놓기는 그대로', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각(탭 몸통)을 미리 받아 둔다(공용 규칙 5 — 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string) {
      if (type === 'webgl2') return new FakeGL(this);
      return type === '2d' ? fake2d() : null;
    } as typeof getContext;
    undo.push(() => (HTMLCanvasElement.prototype.getContext = getContext));
    const onRejection = (r: unknown): void => void uncaught.push(`약속 거부: ${String(r)}`);
    const onException = (e: unknown): void => void uncaught.push(`예외: ${String(e)}`);
    const onWinError = (e: ErrorEvent): void => void uncaught.push(`창 오류: ${String(e.error ?? e.message)}`);
    process.on('unhandledRejection', onRejection);
    process.on('uncaughtException', onException);
    window.addEventListener('error', onWinError);
    undo.push(() => {
      process.off('unhandledRejection', onRejection);
      process.off('uncaughtException', onException);
      window.removeEventListener('error', onWinError);
    });
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    dispose = await installLocalization(root, (...x) => app.loadFailed(...x));
    await settle();
    inner = app as unknown as Inner;
    // 파일이 든 놓기는 받은 이름만 적는다(실제 열기는 dragdrop270·293)
    inner.openFirst = (files: Iterable<File>): Promise<boolean> => {
      opened.push([...files].map((f) => f.name));
      return Promise.resolve(false);
    };
  });
  afterAll(() => {
    dispose?.();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/opencad-skp/');
    vi.unstubAllGlobals();
    for (const f of undo.splice(0).reverse()) f();
  });

  it('(가) Files 꼴인데 목록이 빈 놓기 — 덮개가 걷히고 경고 알림 하나(alert·새 원문), 앞 문서 그대로·던짐 없음', async () => {
    const a = inner!;
    const errs = uncaught.length;
    const doc = a.doc;
    const empty = transfer(['Files']);
    drag('dragenter', empty);
    expect(a.els.dropCover.hidden, '들어옴 — 덮개').toBe(false);
    const over = drag('dragover', empty);
    const drop = drag('drop', empty);
    await settle();
    expect([over.defaultPrevented, drop.defaultPrevented, a.els.dropCover.hidden, a.dragDepth], '놓기 받음·덮개 걷힘').toEqual([true, true, true, 0]);
    expect(notice(a), '빈 목록 — 경고 하나(전에는 null — 말없이 끝남)').toEqual(['notice warn', 'alert', EMPTY]);
    expect(a.doc, '앞 문서 그대로').toBe(doc);
    // 거듭 놓아도 같은 알림 칸 하나를 바꿔 띄운다
    drag('drop', empty);
    await settle();
    expect([a.els.notice.isConnected, notice(a)?.[2]], '거듭 놓기 — 같은 칸').toEqual([true, EMPTY]);
    a.closeNotice();
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('(나) 그대로: 파일이 든 놓기는 알림 없이 그 파일을 열러 가고, 파일 아닌 끌기는 놓기를 막고(입력 칸은 브라우저 기본 — 글 넣기), 알림이 없다', async () => {
    const a = inner!;
    const errs = uncaught.length;
    opened.length = 0;
    const file = transfer(['Files'], [new File([new Uint8Array(4)], 'a.skp')]);
    drag('dragenter', file);
    const drop = drag('drop', file);
    await settle();
    expect([drop.defaultPrevented, a.els.dropCover.hidden, opened, notice(a)], '파일이 든 놓기').toEqual([true, true, [['a.skp']], null]);
    const text = transfer(['text/plain', 'text/uri-list']);
    const refused = drag('drop', text);
    await settle();
    expect([refused.defaultPrevented, text.dropEffect, opened.length, notice(a)], '파일 아닌 끌기 — 막음·알림 없음').toEqual([true, 'none', 1, null]);
    const field = document.body.appendChild(document.createElement('input'));
    const typed = drag('drop', transfer(['text/plain']), field);
    await settle();
    field.remove();
    expect([typed.defaultPrevented, opened.length, notice(a)], '입력 칸 글 놓기 — 브라우저 기본').toEqual([false, 1, null]);
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('(다) 새 원문은 사전 넷에 함께 — 한글 없이, 「열기」 단추 이름은 그 언어의 따옴표로(다른 「"열기"로 골라 주세요」 글과 같은 꼴)', () => {
    const bad: string[] = [];
    for (const code of Object.keys(OPEN)) {
      const cat = JSON.parse(readFileSync(resolve(__dirname, `../../site/locales/${code}.json`), 'utf8')) as Record<string, string>;
      const v = cat[EMPTY];
      if (!v || /[가-힣]/.test(v) || !v.includes(OPEN[code]!)) bad.push(`${code}: ${v}`);
    }
    expect(bad, '옮김 없거나 꼴이 다름').toEqual([]);
  });
});
