// @vitest-environment jsdom
/**
 * 475차 — 공유용 HTML 저장의 파일 이름(474차 다음 후보 F): 문서 이름의 특수 글자(태그 꼴·따옴표·&·경로 글자·한글·대문자 확장자·제어 글자)가
 * (ㄱ) 받기 이름(내려받는 .html) — 경로 구분자·제어 글자·윈도 금지 글자(< > : " | ? *) 없이 끝이 .html, 한글·대문자 확장자는 그대로
 * (ㄴ) HTML 안 제목(<title>)·머리 이름(<b>) — 이름을 글자 그대로 보이고(이스케이프) 이름 안 <script>가 요소로 생기지 않음
 * (ㄷ) 원본 받기 이름(#opencad-file data-name → 받는 쪽 File 이름, 원본 받기 링크 download) — 원래 이름 그대로(523차부터 경로 글자 든 이름은 마지막 마디)
 * 인지 실제 앱(SkpViewerApp.mount — sharehtml.test.ts 틀: 문서를 앱 자리에 넣고 「공유용 HTML로 저장」)으로 꼴마다 따로 센다.
 * 고치기 전 셈 0 → 가드(앱 코드 0). 앱은 문서 이름을 손대지 않고 넘기고(sharehtml.ts), 이름 다듬기·이스케이프는 공용 모듈
 * (opencad-site-kit/share-html의 shareHtmlName·esc) 몫이다. 523차: 앱이 품을 이름을 받는 쪽이 여는 꼴(마지막 마디·.skp — sharehtml.ts shareName)로 넘긴다.
 * 내려받기는 a.click·URL.createObjectURL을 가로채 Blob을 읽는다(실제 내려받기·바깥 망 없음). 파일 끝에 가로챈 것·전역 가짜를 되돌린다(공용 규칙 18·19번).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';

const BYTES = sampleSkpBytes();
/** 제어 글자(U+0001·탭) 든 이름 — 날 글자를 소스에 넣지 않게 글자 번호로 짓는다 */
const CTRL = `a${String.fromCharCode(1)}b${String.fromCharCode(9)}c.skp`;

/**
 * [꼴, 문서 이름, 받기 이름, 품은 이름] — 받기 이름은 공용 규칙(마지막 경로 구분자 앞 지움·제어 글자와 < > : " | ? * 지움·끝 .html).
 * 523차: 품은 이름(HTML 제목·머리·원본 받기 이름·받는 쪽 File 이름)은 마지막 마디(sharehtml.ts shareName) — 경로 글자 든 이름은 받는 쪽 앱이 bad-request로 열지 못했다(openpaths523)
 */
const FORMS: [string, string, string, string][] = [
  ['태그 꼴', '<script>alert(1)</script>.skp', 'script.skp.html', 'script>.skp'],
  ['태그 꼴(경로 글자 없음)', '<img src=x onerror=alert(1)>.skp', 'img src=x onerror=alert(1).skp.html', '<img src=x onerror=alert(1)>.skp'],
  ['따옴표·&', `a"b'c&d.skp`, "ab'c&d.skp.html", `a"b'c&d.skp`],
  ['경로 글자', '폴더/하위\\도면.skp', '도면.skp.html', '도면.skp'],
  ['한글·빈칸', '주방 시안 3차.skp', '주방 시안 3차.skp.html', '주방 시안 3차.skp'],
  ['대문자 확장자', 'MODEL.SKP', 'MODEL.SKP.html', 'MODEL.SKP'],
  ['제어 글자', CTRL, 'abc.skp.html', CTRL],
];

/** 받기 이름에 남으면 안 되는 글자(경로 구분자·제어 글자·윈도 금지 글자) */
const unsafe = (s: string): boolean => [...s].some((c) => c.charCodeAt(0) < 0x20 || '\\/<>:"|?*'.includes(c));

/** 가로챈 내려받기: [이름, Blob] */
const saved: [string, Blob][] = [];
const blobs = new Map<string, Blob>();
let seq = 0;
const undo: (() => void)[] = [];

const text = (b: Blob): Promise<string> =>
  new Promise<string>((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => fail(r.error);
    r.readAsText(b);
  });

interface Inner {
  doc: SkpDoc | null;
  els: { notice: HTMLElement };
  saveShareHtml(): void;
}

let a: Inner;

beforeAll(async () => {
  // 앱이 누를 때 받는 공유 조각을 미리 받아 둔다(공용 규칙 5번 — 기다리지 않는 동적 가져오기)
  await import('../../src/app/sharehtml');
  // 압축 없는 꼴로 만들게(받는 쪽 풀기는 공용 모듈 시험 몫)
  vi.stubGlobal('CompressionStream', undefined);
  // jsdom 22의 Blob에는 arrayBuffer가 없다(브라우저에는 있음) — FileReader로 브라우저 꼴을 채우고 끝에 지운다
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
    const id = `blob:share475/${++seq}`;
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
  history.replaceState(null, '', '/opencad-skp/');
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
});

afterAll(() => {
  a.doc = null;
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
  history.replaceState(null, '', '/');
  document.body.innerHTML = '';
});

/** 그 이름으로 연 문서(원본을 쥠 — 열기가 문서에 원본을 두는 꼴) */
const docNamed = (name: string): SkpDoc => {
  const d = createDoc(name, BYTES.length, { scene: skpToScene(BYTES, { name, outline: true }), ms: 1 });
  d.source = new Blob([BYTES as BlobPart]);
  return d;
};

describe('475차 공유용 HTML 저장 — 문서 이름의 특수 글자(실제 앱)', () => {
  it.each(FORMS)('%s — 받기 이름은 안전한 이름 + .html, HTML 제목·머리는 품은 이름 글자 그대로, 원본 받기 이름은 품은 이름', async (_form, name, file, inner) => {
    saved.length = 0;
    a.doc = docNamed(name);
    a.saveShareHtml();
    await vi.waitFor(() => expect(saved).toHaveLength(1), { timeout: 5_000, interval: 5 });
    const [got, blob] = saved[0]!;
    // (ㄱ) 받기 이름
    expect([got, unsafe(got), got.endsWith('.html'), blob.type]).toEqual([file, false, true, 'text/html;charset=utf-8']);
    // (ㄴ)(ㄷ) HTML 안
    const html = new DOMParser().parseFromString(await text(blob), 'text/html');
    const title = html.querySelector('title')!;
    const head = html.querySelector('header > b')!;
    const box = html.getElementById('opencad-file')!;
    const link = html.getElementById('opencad-download')!;
    expect([
      title.textContent!.startsWith(`${inner} — `),
      title.children.length,
      head.textContent,
      head.children.length,
      box.dataset.name,
      link.getAttribute('download'),
      [...html.querySelectorAll('script')].some((s) => s.textContent === 'alert(1)'),
      html.querySelector('img'),
      a.els.notice.hidden,
    ]).toEqual([true, 0, inner, 0, inner, inner, false, null, true]);
  });
});
