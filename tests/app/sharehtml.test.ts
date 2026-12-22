// @vitest-environment jsdom
/**
 * 유입 ④-2 공유용 HTML로 저장(공용 모듈 opencad-site-kit/share-html — 다섯 OpenCAD 앱 공통 사양):
 * (ㄱ) 정보 탭 「파일」 절: 부를 곳이 있으면 「공유용 HTML로 저장」 단추(풀이 — 설치 없이 브라우저에서 보는 HTML 한 파일·보기 화면은 인터넷에서)와
 *     안내 줄(파일이 그대로 들어가 원본도 꺼냄), 누르면 부름 — 부를 곳이 없으면 단추·줄 없음
 * (ㄴ) 공유 조각(sharehtml.ts): 이름 = 원본 이름 + .html, 품은 바이트 = 원본 그대로(압축 없는 꼴로 풀어 견줌), 머리 줄 언어 = 화면 언어,
 *     빈 파일·200 MB 넘음(원본을 쥐지 않은 문서)은 사전 까닭 글, 그 밖은 null(앱의 저장 실패 글)
 * (ㄷ) 실제 앱(SkpViewerApp.mount — 해석 워커·뷰어 없이 문서를 앱 자리에 넣음): saveShareHtml이 조각을 받아 원본 그대로를 내려받고, 한도 넘음은 알림,
 *     열기가 크기와 상관없이 문서에 원본을 둔다(소스 글 — 559차), 저장을 마치면 방문 통계 html(소스 글)
 * 내려받기는 a.click·URL.createObjectURL을 가로채 Blob을 읽는다(실제 내려받기 없음). 파일 끝에 가로챈 것·전역 가짜를 되돌린다(공용 규칙 18·19번).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { SHARE_HTML_MAX_BYTES } from 'opencad-site-kit/share-html';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { infoSections } from '../../src/app/infotab';
import { saveShareHtml, shareFailText } from '../../src/app/sharehtml';
import { SkpViewerApp } from '../../src/app/app';

const SRC = resolve(__dirname, '../../src');
const read = (f: string): string => readFileSync(resolve(SRC, f), 'utf8');
const TIP = '받는 사람이 설치 없이 브라우저에서 바로 보는 HTML 파일 하나로 저장합니다. 보기 화면은 인터넷에서 OpenCAD 앱을 불러옵니다.';
const NOTE = '공유용 HTML에는 이 파일이 그대로 들어가 받는 사람이 원본 파일도 꺼낼 수 있습니다.';
/** 547차: 여기서 바꾼 보기는 담기지 않는다 */
const NOTE2 = '받는 사람에게는 파일을 처음 연 모습으로 보입니다. 여기서 바꾼 태그·숨김·단면·보기는 담기지 않습니다.';
const BYTES = sampleSkpBytes();

/** 가로챈 내려받기: [이름, Blob] */
const saved: [string, Blob][] = [];
const blobs = new Map<string, Blob>();
let seq = 0;
const undo: (() => void)[] = [];

/** 공유용 HTML에서 품은 파일을 꺼낸다(압축 없는 꼴 — 시험은 CompressionStream을 끈다): [data-name, html lang, 바이트] */
async function unpack(b: Blob): Promise<[string, string, Uint8Array]> {
  const text = await new Promise<string>((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => fail(r.error);
    r.readAsText(b);
  });
  const doc = new DOMParser().parseFromString(text, 'text/html');
  const box = doc.getElementById('opencad-file')!;
  expect(box.dataset.encoding).toBe('identity');
  const bin = atob(box.textContent!.trim());
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return [box.dataset.name!, doc.documentElement.lang, out];
}
const same = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

beforeAll(() => {
  // 압축 없는 꼴로 만들게(받는 쪽 풀기는 공용 모듈 시험 몫) — 품은 바이트를 base64만 풀어 견준다
  vi.stubGlobal('CompressionStream', undefined);
  // jsdom 22의 Blob에는 arrayBuffer가 없다(브라우저에는 있음 — 공용 모듈이 Blob 원본을 읽는다) — FileReader로 브라우저 꼴을 채우고 끝에 지운다
  if (typeof Blob.prototype.arrayBuffer !== 'function') {
    Blob.prototype.arrayBuffer = function (this: Blob): Promise<ArrayBuffer> {
      return new Promise((ok, fail) => {
        const r = new FileReader();
        r.onload = () => ok(r.result as ArrayBuffer);
        r.onerror = () => fail(r.error);
        r.readAsArrayBuffer(this);
      });
    };
    undo.push(() => Reflect.deleteProperty(Blob.prototype, 'arrayBuffer'));
  }
  const u = URL as unknown as Record<string, unknown>;
  const was = [u.createObjectURL, u.revokeObjectURL];
  u.createObjectURL = (b: Blob): string => {
    const id = `blob:share/${++seq}`;
    blobs.set(id, b);
    return id;
  };
  u.revokeObjectURL = (): void => undefined;
  undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = was));
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    if (this.download) saved.push([this.download, blobs.get(this.getAttribute('href') ?? '')!]);
  };
  undo.push(() => (HTMLAnchorElement.prototype.click = click));
});
afterAll(() => {
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
  document.documentElement.lang = 'ko';
  document.body.innerHTML = '';
});

const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, BYTES.length, { scene: skpToScene(BYTES, { name: SAMPLE_NAME, outline: true }), ms: 1 });

describe('유입 ④-2 (ㄱ) 정보 탭 「파일」 절의 공유용 HTML로 저장', () => {
  it('부를 곳이 있으면 단추(풀이)와 안내 줄, 누르면 부름 — 없으면 단추·줄 없음', () => {
    const d = sampleDoc();
    const share = vi.fn();
    const file = (fn?: () => void): HTMLElement => infoSections(d, () => undefined, undefined, fn)[0]!;
    const b = [...file(share).querySelectorAll<HTMLButtonElement>('button')].find((x) => x.textContent === '공유용 HTML로 저장');
    expect(b?.title).toBe(TIP);
    expect([...file(share).querySelectorAll('.file-share .hint')].map((p) => p.textContent)).toEqual([NOTE, NOTE2]);
    b!.click();
    expect(share).toHaveBeenCalledTimes(1);
    expect([file().querySelector('.file-share'), file().textContent?.includes('공유용 HTML')]).toEqual([null, false]);
  });
});

describe('유입 ④-2 (ㄴ) 공유 조각 — 이름·바이트·언어·오류 글', () => {
  it('이름은 원본 이름 + .html, 품은 바이트는 원본 그대로, 머리 줄 언어는 화면 언어', async () => {
    saved.length = 0;
    document.documentElement.lang = 'de';
    await saveShareHtml('작은 집.skp', new Blob([BYTES as BlobPart]), BYTES.length);
    document.documentElement.lang = 'ko';
    expect(saved.map(([n, b]) => [n, b.type])).toEqual([['작은 집.skp.html', 'text/html;charset=utf-8']]);
    const [name, lang, bytes] = await unpack(saved[0]![1]);
    expect([name, lang, bytes.length, same(bytes, BYTES)]).toEqual(['작은 집.skp', 'de', BYTES.length, true]);
    // 모르는 언어(번역층이 서기 전 등)면 한국어
    saved.length = 0;
    document.documentElement.lang = 'fr';
    await saveShareHtml('a.skp', new Blob([BYTES as BlobPart]), BYTES.length);
    document.documentElement.lang = 'ko';
    expect((await unpack(saved[0]![1]))[1]).toBe('ko');
  });

  it('빈 파일·200 MB 넘음(원본을 쥐지 않은 문서)은 사전 까닭 글, 그 밖의 오류는 null(앱의 저장 실패 글)', async () => {
    saved.length = 0;
    const fail = async (p: Promise<void>): Promise<unknown> => p.then(() => null, (e: unknown) => e);
    expect(shareFailText(await fail(saveShareHtml('빈.skp', new Blob([]), 0)))).toBe('빈 파일은 공유용 HTML로 만들 수 없습니다.');
    expect(shareFailText(await fail(saveShareHtml('큰.skp', undefined, SHARE_HTML_MAX_BYTES + 1)))).toBe('200 MB보다 큰 파일은 공유용 HTML로 만들 수 없습니다.');
    expect(shareFailText(new Error('disk full'))).toBeNull();
    expect(saved).toEqual([]);
  });
});

interface Inner {
  doc: SkpDoc | null;
  els: { notice: HTMLElement };
  saveShareHtml(): void;
  closeNotice(): void;
}

describe('유입 ④-2 (ㄷ) 실제 앱 — 저장·한도 넘음 알림·소스 글', () => {
  let a: Inner;
  beforeAll(() => {
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    a = app as unknown as Inner;
  });
  afterAll(() => {
    history.replaceState(null, '', '/');
  });
  const notice = (): [boolean, string, string] => {
    const n = a.els.notice;
    return [!n.hidden, n.querySelector('.notice-text > b')?.textContent ?? '', n.querySelector('.notice-text > span')?.textContent ?? ''];
  };

  it('연 문서의 원본 그대로를 원본 이름 + .html로 내려받고, 원본을 쥐지 않은(200 MB 넘는) 문서는 까닭 알림', async () => {
    saved.length = 0;
    const d = sampleDoc();
    d.source = new Blob([BYTES as BlobPart]);
    a.doc = d;
    a.saveShareHtml();
    await vi.waitFor(() => expect(saved).toHaveLength(1), { timeout: 5_000, interval: 5 });
    const [name, , bytes] = await unpack(saved[0]![1]);
    expect([saved[0]![0], name, same(bytes, BYTES), notice()[0]]).toEqual([`${SAMPLE_NAME}.html`, SAMPLE_NAME, true, false]);
    // 한도 넘음
    saved.length = 0;
    const big = sampleDoc();
    big.size = SHARE_HTML_MAX_BYTES + 1;
    a.doc = big;
    a.saveShareHtml();
    await vi.waitFor(() => expect(notice()[0]).toBe(true), { timeout: 5_000, interval: 5 });
    expect([notice(), saved]).toEqual([[true, '공유용 HTML을 저장하지 못했습니다', '200 MB보다 큰 파일은 공유용 HTML로 만들 수 없습니다.'], []]);
    a.closeNotice();
    a.doc = null;
  });

  it('559차: 원본을 쥔 200 MB 넘는 문서도 공유용 HTML은 한도 넘음 알림(원본은 「3D 파일 저장」이 쓰므로 크기와 상관없이 쥔다)', async () => {
    saved.length = 0;
    const big = sampleDoc();
    const source = new Blob([BYTES as BlobPart]);
    // 실제로 200 MB를 만들지 않는다: 크기만 큰 Blob 흉내
    Object.defineProperty(source, 'size', { value: SHARE_HTML_MAX_BYTES + 1 });
    big.source = source;
    big.size = source.size;
    a.doc = big;
    a.saveShareHtml();
    await vi.waitFor(() => expect(notice()[0]).toBe(true), { timeout: 5_000, interval: 5 });
    expect([notice(), saved]).toEqual([[true, '공유용 HTML을 저장하지 못했습니다', '200 MB보다 큰 파일은 공유용 HTML로 만들 수 없습니다.'], []]);
    a.closeNotice();
    a.doc = null;
  });

  it('소스 글: 열기가 크기를 가리지 않고 문서에 원본을 두며(559차), 공유 조각은 누를 때 받고 저장을 마치면 방문 통계 html', () => {
    const app = read('app/app.ts');
    expect(app).toMatch(/\n {6}doc\.source = file;\n/);
    expect(app).toContain("void import('./sharehtml')");
    expect(app).toMatch(/await m\.saveShareHtml\(d\.name, d\.source, d\.size\);\n\s*trackExport\('html'\);/);
    // 첫 화면 JS에 공유 모듈을 넣지 않는다(정적 가져오기 0 — 요소 원문 약 30 KB)
    expect(app).not.toMatch(/^import [^\n]*(?:sharehtml|share-html)/m);
  });
});
