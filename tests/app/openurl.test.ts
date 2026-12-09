// @vitest-environment jsdom
/**
 * 유입 ④-1 파일 주소로 열기(공용 규칙 opencad-site-kit/open-url — 다섯 OpenCAD 앱 공통 사양):
 * (ㄱ) 순수 — 시작 주소 ?open= 규칙 연결(parseLaunch): 같은 사이트는 url, 다른 사이트 https는 remote(사이트 이름), GitHub 파일 쪽 주소는 원본 파일 주소,
 *     받지 않는 까닭 글(빈 값·읽지 못함·http·https 밖·다른 사이트 http·사용자 이름·암호) · 정보 탭 「링크 복사」 단추(주소로 연 문서만) · 소스 글(공용 규칙을 부름).
 * (ㄴ) 실제 앱(SkpViewerApp.mount — 해석 워커·뷰어 없이, 받기는 가짜 fetch):
 *     다른 사이트 확인 창(제목·사이트 이름·주소 전체·「열기」「취소」·첫 초점 「취소」·뒤 칸 inert) — 「취소」·Esc·상자 밖 Esc면 받지 않고 주소의 ?open만 지우며(다른 인자·해시 그대로),
 *     「열기」면 공용 받기 설정(cors·쿠키·보낸 쪽 주소 없음)으로 받고, 받기 실패(TypeError)는 사양 글과 「원래 주소 열기」(새 창·noopener), 넘겨진 끝 주소가 https가 아니면 받지 않음,
 *     같은 사이트는 확인 창 없이 같은 출처 받기 그대로 · 처음 화면 「주소로 열기」 창(받지 않는 주소는 칸 아래 까닭 글·aria-invalid, 고쳐 치면 거둠, 다른 사이트 https는
 *     확인 창 없이 받음, 「취소」는 연 단추로) · 「링크 복사」(지금 언어 쪽 주소 + ?open=<파일 절대 주소>를 클립보드에, 복사함 알림).
 * 기다림은 조건과 마감 시간(공용 규칙 13번), 파일 끝에 가짜 fetch·클립보드·주소를 되돌린다(18·19번).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { openUrlLink } from 'opencad-site-kit/open-url';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { openRefusal, parseLaunch, type LaunchRequest } from '../../src/app/launch';
import { infoSections } from '../../src/app/infotab';
import { SkpViewerApp } from '../../src/app/app';
import { installLocalization } from '../../src/app/i18n';

const SRC = resolve(__dirname, '../../src');
const read = (f: string): string => readFileSync(resolve(SRC, f), 'utf8');

// ───────────────────────── (ㄱ) 순수 ─────────────────────────

const BASE = 'https://app.example/opencad-skp/';
const SCHEME = ['http·https 주소의 파일만 열 수 있습니다.'];
const INSECURE = ['다른 사이트의 파일은 https 주소만 열 수 있습니다.'];
const CREDENTIALS = ['사용자 이름·암호가 든 주소는 열 수 없습니다.'];
/** [경우, 물음, 기대 값] */
const CASES: [string, string, LaunchRequest][] = [
  ['같은 사이트 절대 경로', '?open=/models/a.skp', { kind: 'url', url: 'https://app.example/models/a.skp', name: 'a.skp' }],
  ['같은 사이트 상대 주소(조각은 뗌)', '?open=samples/%EC%A7%91.skp%23view', { kind: 'url', url: `${BASE}samples/%EC%A7%91.skp`, name: '집.skp' }],
  ['다른 사이트 https', '?open=https://files.example/dir/house.skp', { kind: 'remote', url: 'https://files.example/dir/house.skp', name: 'house.skp', host: 'files.example' }],
  ['다른 사이트 https(따옴표 풀린 값)', '?open=https%3A%2F%2Ffiles.example%3A8443%2Fm.skp', { kind: 'remote', url: 'https://files.example:8443/m.skp', name: 'm.skp', host: 'files.example:8443' }],
  ['GitHub 파일 쪽 → 원본 파일', '?open=https://github.com/owner/repo/blob/main/models/house.skp', { kind: 'remote', url: 'https://raw.githubusercontent.com/owner/repo/main/models/house.skp', name: 'house.skp', host: 'raw.githubusercontent.com' }],
  ['다른 사이트 http', '?open=http://files.example/m.skp', { kind: 'error', message: INSECURE }],
  ['javascript:', '?open=javascript:alert(1)', { kind: 'error', message: SCHEME }],
  ['data:', '?open=data:application/octet-stream;base64,AAAA', { kind: 'error', message: SCHEME }],
  ['사용자 이름·암호', '?open=https://user:pw@files.example/m.skp', { kind: 'error', message: CREDENTIALS }],
  ['빈 값', '?open=%20', { kind: 'error', message: ['open 인자에 열 파일 주소가 없습니다.'] }],
  ['읽지 못하는 주소', '?open=http://[::1', { kind: 'error', message: ['열 파일 주소를 읽지 못했습니다: ', { file: 'http://[::1' }] }],
];

describe('유입 ④-1 (ㄱ) 시작 주소 규칙·링크 복사 단추·소스 글', () => {
  it('parseLaunch는 공용 규칙(resolveOpenUrl)대로 같은 사이트는 url, 다른 사이트 https는 remote(사이트 이름), 받지 않는 주소는 까닭 글', () => {
    const bad: string[] = [];
    for (const [what, q, want] of CASES) {
      const got = parseLaunch(q, BASE);
      if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what} ${q}: ${JSON.stringify(got)} — 기대 ${JSON.stringify(want)}`);
    }
    expect(bad, bad.join('\n')).toEqual([]);
    // 「주소로 열기」 창도 같은 까닭 글(빈 값만 창 글)
    expect(openRefusal('insecure', 'x')).toEqual(INSECURE);
  });

  it('정보 탭 파일 절: 주소로 연 문서만 「링크 복사」(누르면 부름), 끌어 놓기·고르기 문서는 없음', () => {
    const bytes = sampleSkpBytes();
    const d = createDoc(SAMPLE_NAME, bytes.length, { scene: skpToScene(bytes, { name: SAMPLE_NAME, outline: true }), ms: 1 });
    const button = (doc: SkpDoc, copy?: () => void): HTMLButtonElement | undefined =>
      infoSections(doc, () => undefined, copy)
        .flatMap((s) => [...s.querySelectorAll<HTMLButtonElement>('button')])
        .find((b) => b.textContent === '링크 복사');
    const copy = vi.fn();
    expect(button(d, copy), '주소 없음').toBeUndefined();
    d.url = 'https://files.example/house.skp';
    const b = button(d, copy);
    expect(b?.title).toBe('이 파일을 이 앱으로 여는 링크를 복사합니다');
    b!.click();
    expect(copy).toHaveBeenCalledTimes(1);
    expect(button(d), '부를 곳이 없으면 단추 없음').toBeUndefined();
  });

  it('소스 글: 받기는 공용 받기 설정·끝 주소 검사, 링크는 공용 링크 꼴, 같은 출처 받기(mode same-origin)는 기본값으로 남음', () => {
    expect(read('app/launch.ts')).toMatch(/const t = resolveOpenUrl\(open, base\);/);
    const app = read('app/app.ts');
    const open = app.slice(app.indexOf('  async openUrl('), app.indexOf('  async openSample('));
    expect(open).toContain(`const res = await fetch(url, { credentials: 'same-origin', mode: 'same-origin', signal: ac.signal, ...openUrlInit(target) });`);
    expect(open).toContain(`if (!openUrlFinalAllowed(res.url ?? '', target, location.href)) throw new Error('넘겨진 주소의 파일은 받지 않습니다.');`);
    expect(app).toContain('void copyText(openUrlLink(location.href, url))');
  });
});

// ───────────────────────── (ㄴ) 실제 앱 ─────────────────────────

interface Inner {
  doc: SkpDoc | null;
  busy: boolean;
  urlDialog: (() => void) | null;
  els: { start: HTMLElement; notice: HTMLElement; busy: HTMLElement };
  launch(req: LaunchRequest): Promise<void>;
  copyLink(): void;
  closeNotice(): void;
}

/** 가짜 fetch가 받은 주소·설정 */
const fetched: { url: string; init: RequestInit | undefined }[] = [];
/** 실제 망 없음: hop은 http로 넘겨진 응답, 그 밖은 받기 실패(CORS 막힘·끊김과 같은 TypeError) */
async function fakeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = String(input);
  fetched.push({ url, init });
  if (url.endsWith('/hop.skp'))
    return { ok: true, status: 200, url: url.replace('https:', 'http:'), headers: new Headers(), blob: async () => new Blob([new Uint8Array(4)]) } as unknown as Response;
  throw new TypeError('Failed to fetch');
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

let a: Inner;
let root: HTMLElement;
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const box = (): HTMLElement | null => document.querySelector<HTMLElement>('.ou-box');
const where = (): string => location.pathname + location.search + location.hash;
const notice = (): { shown: boolean; title: string; text: string } => {
  const n = a.els.notice;
  return { shown: !n.hidden, title: n.querySelector('.notice-text > b')?.textContent ?? '', text: n.querySelector('.notice-text > span')?.textContent ?? '' };
};
const escape = (target: EventTarget): void => void target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
const button = (scope: ParentNode, text: string): HTMLButtonElement => [...scope.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === text)!;

/**
 * 앱을 그 주소에 두고 main.ts처럼 시작 물음을 처리한다(확인 창이면 뜰 때까지). 끝을 기다리는 약속은 객체에 담아 돌려준다
 * (async 함수가 약속을 그대로 돌려주면 그 약속을 기다려 버린다 — 확인 창이 닫히기 전에는 끝나지 않는다)
 */
async function launchAt(path: string): Promise<{ done: Promise<void> }> {
  history.replaceState(null, '', path);
  a.closeNotice();
  fetched.length = 0;
  const done = a.launch(parseLaunch(location.search, document.baseURI));
  await settle();
  return { done };
}

beforeAll(async () => {
  vi.stubGlobal('fetch', fakeFetch);
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onError);
  history.replaceState(null, '', '/opencad-skp/');
  root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  await settle();
});
afterAll(() => {
  window.removeEventListener('error', onError);
  window.removeEventListener('unhandledrejection', onError);
  a?.urlDialog?.();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

describe('유입 ④-1 (ㄴ) 실제 앱 — 다른 사이트 확인 창·받기·주소로 열기·링크 복사', () => {
  it('다른 사이트 확인 창: 사이트 이름·주소 전체·「열기」「취소」, 첫 초점 「취소」, 뒤 칸 inert — 「취소」·Esc·상자 밖 Esc면 받지 않고 ?open만 지운다', async () => {
    const errs = uncaught.length;
    for (const [way, close] of [
      ['「취소」', (b: HTMLElement) => button(b, '취소').click()],
      ['Esc', (b: HTMLElement) => escape(b.querySelector('button')!)],
      ['상자 밖 Esc(문서 몸)', () => escape(document.body)],
    ] as const) {
      const { done } = await launchAt('/opencad-skp/?x=1&Open=https%3A%2F%2Ffiles.example%2Fdir%2Fhouse.skp&y#v');
      const b = box();
      expect(b, `${way} — 확인 창`).not.toBeNull();
      expect([b!.getAttribute('role'), b!.getAttribute('aria-modal'), b!.querySelector('h2')?.textContent], way).toEqual(['dialog', 'true', '다른 사이트의 파일 열기']);
      expect(b!.querySelector('.ou-body p')?.textContent, way).toBe(
        'files.example에서 파일을 받아 이 브라우저에서 엽니다. 파일은 OpenCAD 서버를 거치지 않지만, 그 사이트에는 이 기기의 인터넷 주소(IP)가 전해집니다.',
      );
      expect([b!.querySelector('.ou-url')?.textContent, b!.querySelector('.ou-url')?.getAttribute('translate')], way).toEqual(['https://files.example/dir/house.skp', 'no']);
      expect([...b!.querySelectorAll('button')].map((x) => x.textContent), way).toEqual(['열기', '취소']);
      expect([document.activeElement?.textContent, root.hasAttribute('inert'), fetched.length], `${way} — 받기 전`).toEqual(['취소', true, 0]);
      close(b!);
      await done;
      await settle();
      expect([box(), fetched.length, root.hasAttribute('inert'), notice().shown, a.busy], `${way} — 닫힘·받지 않음`).toEqual([null, 0, false, false, false]);
      expect(where(), `${way} — ?open만 지움`).toBe('/opencad-skp/?x=1&y#v');
      expect(a.urlDialog, way).toBeNull();
    }
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('「열기」: 공용 받기 설정으로 받고, 받기 실패는 사양 글과 「원래 주소 열기」(새 창), http로 넘겨진 끝 주소는 받지 않는다', async () => {
    const errs = uncaught.length;
    let { done } = await launchAt('/opencad-skp/?open=https://files.example/dir/blocked.skp');
    button(box()!, '열기').click();
    await done;
    await settle();
    expect(fetched.map((f) => f.url)).toEqual(['https://files.example/dir/blocked.skp']);
    const init = fetched[0]!.init!;
    expect([init.mode, init.credentials, init.referrerPolicy, !!init.signal]).toEqual(['cors', 'omit', 'no-referrer', true]);
    expect(notice()).toEqual({
      shown: true,
      title: '"blocked.skp" 파일을 받지 못했습니다',
      text: 'files.example에서 파일을 받지 못했습니다. 그 사이트가 다른 사이트의 파일 읽기를 막았거나 인터넷 연결이 끊겼습니다. 파일을 내려받아 직접 여십시오.',
    });
    const link = a.els.notice.querySelector<HTMLAnchorElement>('a.mini-btn');
    expect([link?.textContent, link?.getAttribute('href'), link?.target, link?.rel.split(' ').includes('noopener')]).toEqual(['원래 주소 열기', 'https://files.example/dir/blocked.skp', '_blank', true]);
    expect([box(), a.busy, a.els.busy.hidden, where()]).toEqual([null, false, true, '/opencad-skp/?open=https://files.example/dir/blocked.skp']);
    // 넘겨진(redirect) 끝 주소가 http면 받지 않는다(공용 규칙 openUrlFinalAllowed)
    ({ done } = await launchAt('/opencad-skp/?open=https://files.example/hop.skp'));
    button(box()!, '열기').click();
    await done;
    await settle();
    expect([fetched.length, notice()]).toEqual([1, { shown: true, title: '"hop.skp" 파일을 받지 못했습니다', text: '넘겨진 주소의 파일은 받지 않습니다.' }]);
    expect([a.els.notice.querySelector('a.mini-btn'), a.doc]).toEqual([null, null]);
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('같은 사이트 ?open=은 확인 창 없이 지금처럼 같은 출처 받기(실패 글에 「원래 주소 열기」 없음)', async () => {
    const { done } = await launchAt('/opencad-skp/?open=/m.skp');
    expect(box()).toBeNull();
    await done;
    await settle();
    expect(fetched.map((f) => [f.url, f.init?.mode, f.init?.credentials])).toEqual([[`${location.origin}/m.skp`, 'same-origin', 'same-origin']]);
    expect([notice().title, notice().text, a.els.notice.querySelector('a.mini-btn')]).toEqual(['"m.skp" 파일을 받지 못했습니다', 'Failed to fetch', null]);
  });

  it('처음 화면 「주소로 열기」: 받지 않는 주소는 칸 아래 까닭 글(aria-invalid), 고쳐 치면 거두고, 다른 사이트 https는 확인 창 없이 받는다 · 「취소」는 연 단추로', async () => {
    const errs = uncaught.length;
    history.replaceState(null, '', '/opencad-skp/');
    a.closeNotice();
    fetched.length = 0;
    const opener = button(a.els.start, '주소로 열기');
    expect(opener.closest('.dropzone'), '파일 열기 곁(끌어 놓는 칸 안)').not.toBeNull();
    opener.focus();
    opener.click();
    await settle();
    const b = box()!;
    const input = b.querySelector<HTMLInputElement>('input.ou-input')!;
    const form = b.querySelector<HTMLFormElement>('form')!;
    const error = b.querySelector<HTMLElement>('.ou-error')!;
    expect([b.querySelector('h2')?.textContent, input.type, document.activeElement, b.querySelector('label')?.contains(input), b.querySelector('.ou-hint')?.textContent]).toEqual([
      '주소로 열기',
      'url',
      input,
      true,
      'GitHub 파일 주소도 됩니다',
    ]);
    expect([error.hidden, input.getAttribute('aria-invalid'), input.getAttribute('aria-describedby')]).toEqual([true, null, 'ou-hint']);
    const type = (v: string): void => {
      input.value = v;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    for (const [v, why] of [
      ['  ', '열 파일 주소를 넣으세요.'],
      ['http://files.example/m.skp', INSECURE[0]],
      ['javascript:alert(1)', SCHEME[0]],
      ['https://user:pw@files.example/m.skp', CREDENTIALS[0]],
    ] as const) {
      type(v);
      expect([error.hidden, input.getAttribute('aria-invalid')], `${v} — 고쳐 치면 거둠`).toEqual([true, null]);
      form.requestSubmit();
      await settle();
      expect([error.hidden, error.textContent, error.getAttribute('role'), input.getAttribute('aria-invalid'), input.getAttribute('aria-describedby'), document.activeElement], v).toEqual([
        false,
        why,
        'alert',
        'true',
        'ou-hint ou-error',
        input,
      ]);
      expect([box(), fetched.length], `${v} — 창은 그대로·받지 않음`).toEqual([b, 0]);
    }
    // 「취소」: 받지 않고 연 단추로
    button(b, '취소').click();
    await settle();
    expect([box(), document.activeElement, fetched.length, a.urlDialog]).toEqual([null, opener, 0, null]);
    // 다시 열어 다른 사이트 https 주소: 확인 창 없이 공용 받기 설정으로 받는다
    opener.click();
    await settle();
    const input2 = box()!.querySelector<HTMLInputElement>('input.ou-input')!;
    input2.value = 'https://files.example/typed.skp';
    button(box()!, '열기').click();
    await until(() => fetched.length > 0 && notice().shown, '받기 실패 알림');
    await settle();
    expect([box(), fetched.map((f) => [f.url, f.init?.mode, f.init?.credentials])]).toEqual([null, [['https://files.example/typed.skp', 'cors', 'omit']]]);
    expect(notice().title).toBe('"typed.skp" 파일을 받지 못했습니다');
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('「링크 복사」: 지금 언어 쪽 주소(다른 인자·조각 뺌) + ?open=<파일 절대 주소>를 클립보드에, 복사함 알림', async () => {
    const bytes = sampleSkpBytes();
    const d = createDoc(SAMPLE_NAME, bytes.length, { scene: skpToScene(bytes, { name: SAMPLE_NAME, outline: true }), ms: 1 });
    d.url = 'https://files.example/dir/house.skp';
    const copied: string[] = [];
    const nav = navigator as unknown as Record<string, unknown>;
    Object.defineProperty(nav, 'clipboard', { value: { writeText: async (t: string) => void copied.push(t) }, configurable: true });
    try {
      history.replaceState(null, '', '/opencad-skp/en/?open=x&y=1#v');
      a.closeNotice();
      a.doc = d;
      a.copyLink();
      await until(() => notice().shown, '복사함 알림');
      expect(copied).toEqual([`${location.origin}/opencad-skp/en/?open=https%3A%2F%2Ffiles.example%2Fdir%2Fhouse.skp`]);
      expect(copied[0]).toBe(openUrlLink(location.href, d.url));
      expect([notice().title, a.els.notice.getAttribute('role')]).toEqual(['링크를 복사했습니다', 'status']);
      // 주소 없이 연 문서(끌어 놓기·고르기)는 복사하지 않는다
      d.url = undefined;
      a.copyLink();
      await settle();
      expect(copied).toHaveLength(1);
    } finally {
      Reflect.deleteProperty(nav, 'clipboard');
      a.doc = null;
      history.replaceState(null, '', '/opencad-skp/');
    }
  });

  it('언어 쪽(/en/): main.ts처럼 launch 뒤에 번역층을 걸어도 확인 창 제목·본문·단추는 그 언어(사전을 받은 뒤 그린다), 「Cancel」이면 받지 않는다', async () => {
    history.replaceState(null, '', '/opencad-skp/en/?open=https%3A%2F%2Ffiles.example%2Fm.skp');
    a.closeNotice();
    fetched.length = 0;
    const done = a.launch(parseLaunch(location.search, document.baseURI));
    const dispose = await installLocalization(root);
    try {
      await until(() => !!box(), '확인 창');
      await settle();
      const b = box()!;
      expect([b.querySelector('h2')?.textContent, b.querySelector('.ou-body p')?.textContent, [...b.querySelectorAll('button')].map((x) => x.textContent)]).toEqual([
        'Open a file from another site',
        'The file will be downloaded from files.example and opened in this browser. It does not pass through an OpenCAD server, but that site will receive this device\u2019s internet address (IP).',
        ['Open', 'Cancel'],
      ]);
      button(b, 'Cancel').click();
      await done;
      await settle();
    } finally {
      dispose();
      history.replaceState(null, '', '/opencad-skp/');
    }
    expect([box(), fetched.length]).toEqual([null, 0]);
  });
});
