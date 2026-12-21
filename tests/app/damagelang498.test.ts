// @vitest-environment jsdom
/**
 * 498차 — 일부만 읽은 파일 알림(worker/notice.ts damageNotice)의 둘째 문장이 다른 언어 화면에서 한국어로 남던 것(339차 판단 거리, WCAG 3.1.2 부분 언어 —
 * 「When no other language has been specified for a phrase or passage of text, its human language is the default human language of the web page」:
 * lang 없는 한국어 문장은 영어 화면에서 영어 소리로 읽힌다). 사전 틀 「… 그렸습니다. {0}」이 뒤의 해석기 경고를 자리 값으로 그대로 끼웠다(사이트 키트 translate —
 * 틀이 잡은 값은 옮기지 않음). 경고가 없으면 「… 그렸습니다. 」가 그 틀에도 통째 열쇠에도 맞지 않아 첫 문장까지 한국어였다.
 * 진짜 App(SkpViewerApp.mount + 번역층 — 해석 워커·뷰어 없이)에 다섯 언어로 그 알림을 띄워(앱이 워커 알림을 그리는 showNotice 길) 알림 본문을 센다:
 * 다른 언어 화면은 한글 0·첫 문장이 사전 값·날 영어 까닭 글은 lang="en" 마디 그대로, 한국어 화면은 보이는 글(빈칸을 모은 글)이 예전과 같음.
 * 기다림은 조건과 마감 시간(공용 규칙 13번), 파일 끝에 주소·문서를 되돌린다(18·19번).
 * 526차(522차가 남긴 실기 거리 — 모르는 꼴 무늬의 다섯 언어 경고 글): 모르는 꼴(PSD·TGA·LZW TIFF) 무늬를 칠한 두 꼴(2021+·2020 이하) 모형을 앱 워커 길
 * (skpFileToScene — 그림 경고를 장면 경고 뒤에, parse.worker.ts)로 읽은 문서를 같은 앱의 정보 탭·상태 막대에 보여 경고 줄이 그 언어 사전 값(수 3)이고 한글이 없는지 센다.
 * 고치기 전 2021+ 꾸러미는 PSD 무늬를 그림 꼴 목록(이름 끝) 밖이라 말없이 빼 「그림 2개는 …」였다(images.ts — 526차).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { SkpViewerApp } from '../../src/app/app';
import type { Mixed } from '../../src/app/filetext';
import { installLocalization } from '../../src/app/i18n';
import { damageNotice } from '../../src/worker/notice';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { loadPanelTabs, type Panel } from '../../src/app/panel';
import { skpFileToScene } from '../../src/index';
import { bytesSource } from '../../src/range';
import { pngRgb } from '../build';
import { mfcOf, vffOf, type Model } from '../twowriters';

const HEAD = '파일이 잘렸거나 깨진 곳이 있어 읽을 수 있는 부분만 그렸습니다.';
const HANGUL = /[가-힣]/;
const RAW = 'incorrect header check';
/** [경우, 해석기 경고(없으면 '') ] — 경고 꼴: 까닭 머리 + 날 영어 까닭 · 통째 열쇠(「 — 」 든) · 항목 이름 틀 · 수 꼬리 · 경고 없음 */
const WARNS: [string, string][] = [
  ['까닭 머리 + 날 영어 까닭 글', `model.dat를 끝까지 풀지 못해 앞부분만 읽었습니다(${RAW})`],
  ['통째 열쇠(가름 「 — 」 든 경고)', 'model.dat가 잘렸거나 압축이 깨져 앞부분만 읽었습니다 — 일부 형상이 빠졌을 수 있습니다'],
  ['항목 이름 틀', 'ZIP 항목이 잘렸습니다: model.dat'],
  ['수 꼬리', '면 목록이 깨져 뒷부분을 읽지 못했습니다 (3개)'],
  ['경고 없음', ''],
];
const LANGS = ['ko', 'en', 'ja', 'zh-CN', 'de'] as const;
const CATALOG: Record<string, Record<string, string>> = Object.fromEntries(
  LANGS.filter((c) => c !== 'ko').map((c) => [c, JSON.parse(readFileSync(resolve(__dirname, `../../site/locales/${c}.json`), 'utf8')) as Record<string, string>]),
);

interface Inner {
  doc: SkpDoc | null;
  panel: Panel;
  refreshStatus(): void;
  els: { notice: HTMLElement; stWarn: HTMLElement };
  showNotice(kind: 'info' | 'warn' | 'error', title: string | Mixed, text: string | Mixed): boolean;
  closeNotice(): void;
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

const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
// ── 526차: 모르는 꼴 무늬 모형(두 꼴) → 앱 워커 길로 읽은 장면 ──
const sq = (x: number): [number, number, number][] => [[x, 0, 0], [x + 10, 0, 0], [x + 10, 10, 0], [x, 10, 0]];
/** LZW 압축 TIFF 머리(II*\0 + 꼬리표 셋: 폭·높이·Compression 5 — tiffToPng가 바꾸지 않는 꼴) */
function lzwTiff(): Uint8Array {
  const b = new Uint8Array(8 + 2 + 3 * 12 + 4);
  const v = new DataView(b.buffer);
  b.set([0x49, 0x49, 42, 0]);
  v.setUint32(4, 8, true);
  v.setUint16(8, 3, true);
  [[256, 2], [257, 2], [259, 5]].forEach(([tag, val], i) => {
    v.setUint16(10 + i * 12, tag!, true);
    v.setUint16(12 + i * 12, 3, true);
    v.setUint32(14 + i * 12, 1, true);
    v.setUint16(18 + i * 12, val!, true);
  });
  return b;
}
const UNKNOWN_MODEL: Model = {
  materials: [
    { name: '잎', rgb: [90, 140, 60], texture: { file: 'leaf.png', width: 10, height: 10, avg: [90, 140, 60], image: pngRgb(2, 2, (x, y) => [x * 255, y * 255, 0]) } },
    { name: '벽', rgb: [200, 120, 120], texture: { file: 'wall.psd', width: 10, height: 10, avg: [200, 120, 120], image: new Uint8Array([0x38, 0x42, 0x50, 0x53, 0, 1, 0, 0, 0, 0, 0, 0, 0, 3]) } },
    { name: '돌', rgb: [120, 120, 120], texture: { file: 'stone.tga', width: 10, height: 10, avg: [120, 120, 120], image: new Uint8Array([0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 2, 0, 24, 0, ...Array<number>(12).fill(200)]) } },
    { name: '판', rgb: [20, 120, 220], texture: { file: 'board.tif', width: 10, height: 10, avg: [20, 120, 220], image: lzwTiff() } },
  ],
  root: { pts: [...sq(0), ...sq(20), ...sq(40), ...sq(60)], faces: [0, 1, 2, 3].map((k) => ({ loops: [[4 * k, 4 * k + 1, 4 * k + 2, 4 * k + 3]], mat: k })) },
};
const UNKNOWN_KEY = '그림 {0}개는 모르는 꼴이라 건너뛰었습니다';
/** 꼴 → 앱 워커 길로 읽은 장면(그림 경고를 장면 경고 뒤에 — parse.worker.ts) */
const unknownScenes = new Map<string, Awaited<ReturnType<typeof skpFileToScene>>['scene']>();

beforeAll(async () => {
  await loadPanelTabs();
  for (const [form, write] of [['2021+', vffOf], ['2020 이하', mfcOf]] as const) {
    const { scene, images } = await skpFileToScene(bytesSource(write(UNKNOWN_MODEL)), { name: 'unknown.skp' });
    if (images?.warnings.length) scene.warnings = [...(scene.warnings ?? []), ...images.warnings];
    unknownScenes.set(form, scene);
  }
});
beforeAll(() => {
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onError);
});
afterAll(() => {
  window.removeEventListener('error', onError);
  window.removeEventListener('unhandledrejection', onError);
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
});

describe.each(LANGS)('498차 일부만 읽은 파일 알림 — %s 화면', (code) => {
  let a: Inner;
  let dispose: (() => void) | null = null;
  beforeAll(async () => {
    history.replaceState(null, '', code === 'ko' ? '/opencad-skp/' : `/opencad-skp/${code}/`);
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    a = app as unknown as Inner;
    dispose = await installLocalization(root);
    await settle();
  });
  afterAll(() => {
    a?.closeNotice();
    dispose?.();
    dispose = null;
    document.body.innerHTML = '';
    history.replaceState(null, '', '/opencad-skp/');
  });

  it.each(WARNS)('%s', async (_what, warn) => {
    const errs = uncaught.length;
    a.closeNotice();
    const n = damageNotice({ warnings: warn ? [warn] : [], meta: { damaged: true } }, 'f.skp')!;
    a.showNotice('warn', n.title, n.text);
    await until(() => !a.els.notice.hidden, '알림');
    await settle();
    const body = a.els.notice.querySelector('.notice-text')!.children[1] as HTMLElement;
    const text = (body.textContent ?? '').replace(/\s+/g, ' ').trim();
    const raw = [...body.querySelectorAll<HTMLElement>('[lang]')].map((e) => `${e.lang}|${e.textContent}`);
    if (code === 'ko') {
      // 한국어 화면: 보이는 글(빈칸을 모은 글)은 예전과 같다
      expect([text, raw]).toEqual([warn ? `${HEAD} ${warn}` : HEAD, warn.includes(RAW) ? [`en|${RAW}`] : []]);
    } else {
      const head = CATALOG[code]![HEAD];
      expect([HANGUL.test(text), head !== undefined && text.startsWith(head), raw], text).toEqual([false, true, warn.includes(RAW) ? [`en|${RAW}`] : []]);
    }
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it.each(['2021+', '2020 이하'])('526차 모르는 꼴(PSD·TGA·LZW TIFF) 무늬 경고 — %s 꼴: 정보 탭 경고 줄·상태 막대 경고 수', async (form) => {
    const errs = uncaught.length;
    a.closeNotice();
    const d = Object.assign(createDoc('unknown.skp', 1, { scene: unknownScenes.get(form)!, ms: 1 }), { panelTab: 'info' as const });
    a.doc = d;
    a.panel.show(d);
    a.refreshStatus();
    await settle();
    const lines = [...a.panel.el.querySelectorAll('ul.warns > li')].map((li) => (li.textContent ?? '').replace(/\s+/g, ' ').trim());
    const want = code === 'ko' ? UNKNOWN_KEY.replace('{0}', '3') : CATALOG[code]![UNKNOWN_KEY]!.replace('{0}', '3');
    expect([lines, a.els.stWarn.hidden, code === 'ko' || !HANGUL.test(a.els.stWarn.textContent ?? '')]).toEqual([[want], false, true]);
    a.doc = null;
    a.panel.show(null);
    expect(uncaught.slice(errs)).toEqual([]);
  });
});
