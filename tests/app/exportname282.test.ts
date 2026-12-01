// @vitest-environment jsdom
/**
 * 282차: 내보내는 파일 이름 견딤 감사 — 그림 저장의 내려받기(`<a download>`)·공유(Web Share `new File([…], name)`) 이름은 문서 이름
 * (사용자가 고른 파일 이름·주소 ?open=의 경로 끝(풀어 쓴 글)·공유 받은 파일 이름)에서 만든다. 받는 운영 체제가 못 쓰는 이름이면 저장이 실패하거나
 * 다른 이름이 된다(`<a download>`는 브라우저마다 다르게 다듬고, 공유는 이름을 그대로 넘긴다).
 * (가) Windows 금지 글자(< > : " / \ | ? *)·제어 글자(U+0000~U+001F·U+007F)가 없고 예약 이름(CON·PRN·AUX·NUL·COM0~9·LPT0~9 — 확장자가 붙어도)이 아니다,
 * (나) UTF-8 255바이트 안이고 꼬리(@2x·-transparent)와 확장자(.png)를 지키며, 줄기만 글자 묶음 경계(서로게이트 쌍·결합 문자·한글 자모·ZWJ 그림 글자)에서 줄인다,
 * (다) 방향 바꿈 글자(Bidi_Control — U+061C·U+200E·U+200F·U+202A~U+202E·U+2066~U+2069)로 보이는 확장자를 속이지 않는다,
 * (라) 비거나 점뿐인 이름은 숨은 파일(`.png`)·빈 이름이 아니라 이미 있는 대신 이름(model).
 * 고친 것(.runtime/r282/progress.md 표 A): exportimage.ts에 다듬는 함수(safeFileStem) 하나를 두고 exportFileName 안 한 곳에서 부른다.
 * 실제 앱(가짜 WebGL2·가짜 그림 틀 — inputswitch281 꼴)에서 이름이 나쁜 문서를 열고 그림 저장의 「PNG 저장」·「공유」가 넘기는 이름을 본다.
 * 기다림은 조건과 마감 시간(공용 규칙 13번), 파일 끝에 이 파일이 건 시계를 모두 끈다(공용 규칙 18번). 방향 바꿈 글자는 이스케이프 글로만 쓴다(15번).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { exportFileName } from '../../src/app/exportimage';
import { SkpViewerApp } from '../../src/app/app';

// ───────────────────────── 받는 운영 체제가 못 쓰는 꼴 ─────────────────────────

/** 방향 바꿈 글자(Bidi_Control 전체) */
const BIDI = ['\u061c', '\u200e', '\u200f', '\u202a', '\u202b', '\u202c', '\u202d', '\u202e', '\u2066', '\u2067', '\u2068', '\u2069'];
const RLO = '\u202e';
/** 꼬리와 확장자(2배·투명 네 꼴) */
const TAILS: [ratio: boolean, transparent: boolean, tail: string][] = [
  [false, false, '.png'],
  [true, false, '@2x.png'],
  [false, true, '-transparent.png'],
  [true, true, '@2x-transparent.png'],
];
const enc = new TextEncoder();
const bytes = (s: string): number => enc.encode(s).length;
/** 글자 묶음(사람이 한 글자로 보는 것 — 시험 쪽 기준) */
const graphemes = (s: string): string[] => Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s), (x) => x.segment);
/** 문서 이름에서 확장자를 뺀 것(exportFileName이 하는 것과 같은 꼴) */
const stemOf = (doc: string): string => doc.replace(/\.[^./\\]+$/, '');

/**
 * 다 만든 파일 이름이 어긴 것(한 줄씩). long이면 (나) 줄인 줄기가 처음 줄기의 글자 묶음 앞부분이고 한 묶음이라도 더 넣으면 255바이트를 넘는지(덜 줄이지도 더 줄이지도 않음)도 본다
 */
function faults(name: string, doc: string, tail: string, long = false): string[] {
  const out: string[] = [];
  const kept = name.endsWith(tail) ? name.slice(0, -tail.length) : null;
  if (/[<>:"/\\|?*\u0000-\u001f\u007f]/.test(name)) out.push('(가) 금지·제어 글자');
  if (/^(con|prn|aux|nul|com[0-9\u00b9\u00b2\u00b3]|lpt[0-9\u00b9\u00b2\u00b3])\s*(\.|$)/i.test(name)) out.push('(가) 예약 이름');
  if (bytes(name) > 255) out.push(`(나) ${bytes(name)}바이트`);
  if (kept === null) out.push('(나) 꼬리·확장자가 바뀜');
  if (/[\ud800-\udbff](?![\udc00-\udfff])|(?:^|[^\ud800-\udbff])[\udc00-\udfff]/.test(name)) out.push('(나) 짝 없는 서로게이트');
  if (BIDI.some((c) => name.includes(c))) out.push('(다) 방향 바꿈 글자');
  if (kept !== null && (!kept.trim() || /^[\s.]/.test(kept))) out.push('(라) 빈 이름·숨은 파일');
  if (long && kept !== null) {
    const g = graphemes(stemOf(doc));
    let k = 0;
    for (let acc = ''; k < g.length && acc + g[k] === kept.slice(0, acc.length + g[k]!.length); k++) acc += g[k];
    if (g.slice(0, k).join('') !== kept) out.push('(나) 줄기가 글자 묶음 가운데에서 잘림');
    else if (k < g.length && bytes(kept + g[k]! + tail) <= 255) out.push(`(나) 덜 넣음(${bytes(name)}바이트 — 한 묶음 더 들어감)`);
  }
  return out;
}

/** 운영 체제가 못 쓰는 문서 이름(경로 끝을 풀어 쓴 ?open= 주소·공유 받은 파일·리눅스·안드로이드 파일 이름은 이런 글자를 품을 수 있다) */
const BAD_DOCS: string[] = [
  'a<b>c:d"e|f?g*h.skp',
  'a/b\\c.skp',
  'a\u0000b\u0009c\u000ad\u001fe\u007ff.skp',
  ...BIDI.map((c) => `x${c}y.skp`),
  `invoice${RLO}gnp.exe.skp`,
  'con.skp',
  'CON.backup.skp',
  'Prn.skp',
  'aux .skp',
  'NUL.skp',
  'com1.skp',
  'COM9.skp',
  'lpt0.skp',
  'LPT9.skp',
  'com\u00b9.skp',
  'lpt\u00b3.skp',
  '',
  '.skp',
  '...',
  '..skp',
  ' .skp',
  '. . .skp',
  '   ',
  '.hidden.skp',
];
/** 아주 긴 이름(줄기만 줄인다 — 서로게이트 쌍·결합 문자·한글 자모·ZWJ 그림 글자) */
const LONG_DOCS: string[] = [
  `${'집'.repeat(300)}.skp`,
  `${'a'.repeat(400)}.skp`,
  `${'\u{1f600}'.repeat(100)}.skp`,
  `${'e\u0301'.repeat(150)}.skp`,
  `${'\u1112\u1161\u11ab'.repeat(60)}.skp`,
  `${'\u{1f468}\u200d\u{1f469}\u200d\u{1f467}'.repeat(30)}.skp`,
  `${'가'.repeat(80)}${'\u{1f600}'.repeat(40)}.skp`,
];

describe('282차: 내보낼 파일 이름(순수 함수 exportFileName)', () => {
  it('(가)~(라) 금지·제어·방향 바꿈 글자, 예약 이름, 빈·점뿐인 이름, 아주 긴 이름도 받는 운영 체제가 쓰는 이름이 된다(꼬리·확장자 네 꼴)', () => {
    const bad: string[] = [];
    for (const doc of [...BAD_DOCS, ...LONG_DOCS])
      for (const [ratio, transparent, tail] of TAILS) {
        const name = exportFileName(doc, ratio, transparent);
        const f = faults(name, doc, tail, LONG_DOCS.includes(doc));
        if (f.length) bad.push(`${JSON.stringify(doc).slice(0, 40)} ${tail} → ${JSON.stringify(name).slice(0, 60)}: ${f.join(' · ')}`);
      }
    expect(bad).toEqual([]);
  });

  it('보통 이름은 그대로이고, 다듬는 꼴은 금지 글자 `_`·예약 이름 뒤 `_`·대신 이름 model·255바이트 경계', () => {
    const cases: [doc: string, ratio: boolean, transparent: boolean, want: string][] = [
      // 그대로
      ['집.skp', false, false, '집.png'],
      ['집.skp', true, true, '집@2x-transparent.png'],
      [SAMPLE_NAME, false, false, 'OpenCAD 예제 집.png'],
      ['My House v2.skp', false, false, 'My House v2.png'],
      ['a.b.skp', false, false, 'a.b.png'],
      ['CONSOLE.skp', false, false, 'CONSOLE.png'],
      ['COM10.skp', false, false, 'COM10.png'],
      ['aux-room.skp', false, false, 'aux-room.png'],
      ['NULL.skp', false, false, 'NULL.png'],
      ['model', false, false, 'model.png'],
      ['', false, false, 'model.png'],
      ['.skp', false, false, 'model.png'],
      // 다듬음
      ['a<b>.skp', false, false, 'a_b_.png'],
      ['a/b\\c.skp', false, false, 'a_b_c.png'],
      [`x${RLO}gnp.skp`, false, false, 'x_gnp.png'],
      ['con.skp', false, false, 'con_.png'],
      ['CON.backup.skp', true, false, 'CON_.backup@2x.png'],
      ['...', false, false, 'model.png'],
      ['..skp', false, false, 'model.png'],
      [' .skp', false, false, 'model.png'],
      ['.hidden.skp', false, false, 'hidden.png'],
      ['name. .skp', false, false, 'name.png'],
      // 255바이트 경계: 줄기 251바이트 + .png = 255 그대로, 252면 한 글자 줄임, 한글 84자(252) + .png = 256 → 83자, 꼬리 19바이트면 78자
      [`${'a'.repeat(251)}.skp`, false, false, `${'a'.repeat(251)}.png`],
      [`${'a'.repeat(252)}.skp`, false, false, `${'a'.repeat(251)}.png`],
      [`${'집'.repeat(84)}.skp`, false, false, `${'집'.repeat(83)}.png`],
      [`${'집'.repeat(300)}.skp`, true, true, `${'집'.repeat(78)}@2x-transparent.png`],
    ];
    const bad = cases.filter(([doc, r, t, want]) => exportFileName(doc, r, t) !== want).map(([doc, r, t, want]) => `${JSON.stringify(doc).slice(0, 40)} → ${JSON.stringify(exportFileName(doc, r, t)).slice(0, 60)} (기대 ${JSON.stringify(want).slice(0, 60)})`);
    expect(bad).toEqual([]);
  });

  it('(나) Intl.Segmenter가 없는 브라우저도 서로게이트 쌍·결합 문자 가운데를 자르지 않는다', () => {
    const docs = [`${'\u{1f600}'.repeat(100)}.skp`, `${'e\u0301'.repeat(150)}.skp`, `${'가'.repeat(80)}${'\u{1f600}'.repeat(40)}.skp`];
    const own = Object.getOwnPropertyDescriptor(Intl, 'Segmenter');
    const got: [string, string][] = [];
    Reflect.deleteProperty(Intl, 'Segmenter');
    try {
      for (const doc of docs) got.push([doc, exportFileName(doc, false, false)]);
    } finally {
      if (own) Object.defineProperty(Intl, 'Segmenter', own);
    }
    expect(typeof Intl.Segmenter).toBe('function');
    const bad = got.flatMap(([doc, name]) => faults(name, doc, '.png', true).map((f) => `${JSON.stringify(doc).slice(0, 30)}: ${f}`));
    expect(bad).toEqual([]);
  });
});

// ───────────────────────── 실제 앱 ─────────────────────────

interface Inner {
  doc: SkpDoc | null;
  viewer: ({ toBlob?: (type?: string) => Promise<Blob>; dispose(): void } & Record<string, unknown>) | null;
  measureTool: { dispose(): void } | null;
  exportDialog: { isOpen: boolean; close(): void } | null;
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
}
const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const docNamed = (name: string): SkpDoc => createDoc(name, SAMPLE.length, { scene: skpToScene(SAMPLE, { name, outline: true }), ms: 12 });

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
/** 내려받기(a[download] 누름)와 공유(navigator.share)가 받은 것 */
const downloads: string[] = [];
const shares: { file: string; title: string | undefined }[] = [];
let a: Inner;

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
/** 조건이 설 때까지(마감 5초) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

/** 도구 막대 「그림 저장」으로 상자를 열고 그 안 버튼(label)을 누른 뒤, done이 설 때까지 */
async function exportBy(label: string, done: () => boolean, what: string): Promise<void> {
  if (!document.querySelector('.export-dialog')) document.querySelector<HTMLButtonElement>('button.tbtn[aria-label="그림 저장"]')!.click();
  await until(() => !!document.querySelector('.export-dialog'), `${what} — 그림 저장 상자가 열리기를`);
  const b = [...document.querySelectorAll<HTMLButtonElement>('.export-dialog .ex-acts button')].find((x) => (x.textContent ?? '').includes(label));
  expect(b, `${what} — 「${label}」 버튼`).toBeTruthy();
  b!.click();
  await until(done, `${what} — 「${label}」 끝나기를`);
  await settle();
}

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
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
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
  // 그리기 틀은 돌리지 않는다(그림 저장은 코어 toBlob 가짜로 — 화소는 보지 않는다)
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', () => {});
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
  // 캔버스 toBlob·그림 풀기·임시 주소·SVG 그림 풀기(jsdom에 없다)
  const toBlob = HTMLCanvasElement.prototype.toBlob;
  HTMLCanvasElement.prototype.toBlob = function (this: HTMLCanvasElement, cb: BlobCallback) {
    setTimeout(() => cb(new Blob([new Uint8Array(8)], { type: 'image/png' })), 0);
  } as typeof toBlob;
  undo.push(() => (HTMLCanvasElement.prototype.toBlob = toBlob));
  const bitmap = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap');
  Object.defineProperty(globalThis, 'createImageBitmap', { configurable: true, writable: true, value: async () => ({ width: 4, height: 3, close() {} }) });
  undo.push(() => (bitmap ? Object.defineProperty(globalThis, 'createImageBitmap', bitmap) : Reflect.deleteProperty(globalThis, 'createImageBitmap')));
  const u = URL as unknown as Record<string, unknown>;
  const saved = [u.createObjectURL, u.revokeObjectURL];
  let made = 0;
  u.createObjectURL = (): string => `blob:r282/${++made}`;
  u.revokeObjectURL = (): void => {};
  undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = saved));
  if (typeof HTMLImageElement.prototype.decode !== 'function') {
    HTMLImageElement.prototype.decode = () => Promise.resolve();
    undo.push(() => Reflect.deleteProperty(HTMLImageElement.prototype, 'decode'));
  }
  if (typeof Element.prototype.scrollIntoView !== 'function') {
    Element.prototype.scrollIntoView = () => {};
    undo.push(() => Reflect.deleteProperty(Element.prototype, 'scrollIntoView'));
  }
  // 내려받기: a[download] 누름을 적는다(jsdom은 옮겨 가지 못한다)
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    downloads.push(this.download);
  };
  undo.push(() => (HTMLAnchorElement.prototype.click = click));
  // 공유(Web Share Level 2 — 파일을 받는 브라우저): 상자를 열 때 「공유」 버튼을 넣는다
  const nav = navigator as unknown as Record<string, unknown>;
  Object.defineProperty(nav, 'canShare', { configurable: true, value: () => true });
  Object.defineProperty(nav, 'share', {
    configurable: true,
    value: async (d: ShareData) => void shares.push({ file: d.files?.[0]?.name ?? '', title: d.title }),
  });
  undo.push(() => {
    Reflect.deleteProperty(nav, 'canShare');
    Reflect.deleteProperty(nav, 'share');
  });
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
  a.viewer!.toBlob = () => Promise.resolve(new Blob([new Uint8Array(8)], { type: 'image/png' }));
});
afterAll(() => {
  if (a?.viewer) delete a.viewer.toBlob;
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
  for (const s of spies.splice(0)) {
    for (const r of s.mock.results)
      if (r.type === 'return') {
        clearTimeout(r.value as ReturnType<typeof setTimeout>);
        clearInterval(r.value as ReturnType<typeof setInterval>);
      }
    s.mockRestore();
  }
});

describe('282차: 실제 앱 — 그림 저장의 내려받기·공유 이름', () => {
  it('이름이 나쁜 문서(금지·제어·방향 바꿈 글자, 예약 이름, 아주 긴 한글, 점뿐)에서 「PNG 저장」·「공유」가 넘기는 이름은 다듬은 이름이다', async () => {
    const docs = [`a<b>c:d"e|f?g*h${RLO}gnp.exe\u0007.skp`, 'con.skp', `${'집'.repeat(300)}.skp`, '...'];
    const bad: string[] = [];
    for (const name of docs) {
      await a.setDoc(docNamed(name));
      await settle();
      const what = JSON.stringify(name).slice(0, 30);
      expect.soft(a.doc?.name, `${what} — 문서 이름은 그대로(화면·인쇄 머리는 파일 글 묶음으로 보인다)`).toBe(name);
      const want = exportFileName(name, false, false);
      const d = downloads.length;
      await exportBy('PNG 저장', () => downloads.length > d, `${what} PNG 저장`);
      const s = shares.length;
      await exportBy('공유', () => shares.length > s, `${what} 공유`);
      a.exportDialog?.close();
      const got: [string, string | undefined][] = [
        ['내려받기 a[download]', downloads[d]],
        ['공유 File 이름', shares[s]?.file],
        ['공유 제목', shares[s]?.title],
      ];
      for (const [where, n] of got) {
        if (n !== want) bad.push(`${what} ${where}: ${JSON.stringify(n).slice(0, 50)} ≠ exportFileName ${JSON.stringify(want).slice(0, 50)}`);
        const f = faults(n ?? '', name, '.png', name.length > 200);
        if (f.length) bad.push(`${what} ${where}: ${f.join(' · ')}`);
      }
    }
    expect(bad).toEqual([]);
    expect(uncaught).toEqual([]);
  });
});
