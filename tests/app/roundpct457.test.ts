// @vitest-environment jsdom
/**
 * 457차(가드 — 453차 꼴을 다른 수 글에서): 반올림 때문에 다 되기 전 끝 값(「100%」)이 보이는 수 글.
 * 앱 수 글 grep(`toFixed(0)`·`Math.round(` + pct·%·count·of)에서 진행 % 글은 453차가 99 상한으로 고친 setBusy 한 자리뿐이었다
 * (나머지는 화소 자리·예제 그림) — 첫 셈 0이라 고칠 것 없이 가드로 굳힌다.
 * ① 정적: src/app의 퍼센트 반올림 줄(`Math.round(`·`toFixed(0)`과 `* 100`과 `%`·pct가 한 줄에)은 모두 다 되기 전 99 상한(`? 99 : 100`)을 둔다.
 *    한 줄 거르개라 여러 줄에 걸쳐 짓는 % 글은 잡지 않는다. 상한이 맞지 않는 % 글(진행이 아닌 값)을 새로 넣으면 ALLOW에 까닭과 함께 더한다.
 * ② 동작: 여는 중 덮개의 진행 막대 너비 — 453차 시험은 aria-valuenow·단계 글만 봤다. 다 열기 전(0.995·0.9999)은 99%, 끝(1)에서만 100%.
 * 틀: openpct453에서 core 대역·mount·setBusy만 가져온다(바로 부름이라 protocol·requestAnimationFrame·client·setDoc 대역은 두지 않음). 시계·기다림 0.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

type CoreModule = typeof import('../../src/app/core');

/** 시험에서 보는 앱 안쪽 */
interface Inner {
  els: { busy: HTMLElement; busyStage: HTMLElement; busyBar: HTMLElement };
  setBusy(name: unknown, fraction?: number, stage?: string): void;
}

/** 시험은 저장소 뿌리에서 돈다(jsdom 환경의 import.meta.url은 file: 주소가 아님) */
const APP_DIR = join(process.cwd(), 'src', 'app');
/** 99 상한 없이 두어도 되는 퍼센트 반올림 줄(「파일:식 조각」 → 까닭) — 지금 0 */
const ALLOW: Record<string, string> = {};

/** src/app 아래 .ts 파일(하위 폴더 포함) — src/app 기준 이름 */
function tsFiles(dir: string, base = ''): string[] {
  const out: string[] = [];
  for (const d of readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${d.name}` : d.name;
    if (d.isDirectory()) out.push(...tsFiles(join(dir, d.name), rel));
    else if (d.name.endsWith('.ts')) out.push(rel);
  }
  return out;
}

/** 퍼센트 반올림 줄: 반올림(Math.round·toFixed(0))과 × 100과 %·pct가 한 줄에 */
const isPctRound = (line: string): boolean => /Math\.round\(|toFixed\(0\)/.test(line) && /\*\s*100\b/.test(line) && /%|pct/i.test(line);
/** 다 되기 전 99 상한 */
const isCapped = (line: string): boolean => /\?\s*99\s*:\s*100\b/.test(line);

const never = <T>(): Promise<T> => new Promise<T>(() => {});
let a: Inner;

beforeAll(async () => {
  vi.resetModules();
  vi.doMock('../../src/app/core', async (importOriginal) => ({ ...(await importOriginal<CoreModule>()), loadViewerCore: never, loadMeasure: never, loadRelease: () => Promise.resolve(null) }));
  const mod = await import('../../src/app/app');
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new mod.SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
});
afterAll(() => {
  document.body.innerHTML = '';
  vi.doUnmock('../../src/app/core');
});

describe('457차 반올림으로 다 되기 전 끝 값이 보이는 수 글 — 가드', () => {
  it('거르개 자기 확인: 상한 없는 % 반올림은 걸리고, 길이 반올림·상한 둔 줄은 구별', () => {
    const bare = 'const pct = Math.round(f * 100); el.textContent = `${pct}%`;';
    const fixed0 = 'el.textContent = `${(f * 100).toFixed(0)}%`;';
    const length = 'const mm = Math.round(v * 100) / 100;';
    const capped = 'const pct = Math.min(Math.round(Math.min(1, f) * 100), f < 1 - 1e-9 ? 99 : 100);';
    expect([bare, fixed0, length, capped].map(isPctRound)).toEqual([true, true, false, true]);
    expect([bare, fixed0, capped].map(isCapped)).toEqual([false, false, true]);
  });

  it('src/app의 퍼센트 반올림 줄은 모두 99 상한(알려진 setBusy 자리를 실제로 잡음)', () => {
    const files = tsFiles(APP_DIR);
    // 입력이 실제로 만들어졌는지 먼저: src/app 파일을 읽었고 app.ts가 들어 있음
    expect(files.length).toBeGreaterThan(10);
    expect(files).toContain('app.ts');
    const hits: { at: string; line: string; capped: boolean }[] = [];
    for (const f of files) {
      readFileSync(join(APP_DIR, f), 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (isPctRound(line)) hits.push({ at: `${f}:${i + 1}`, line, capped: isCapped(line) });
        });
    }
    const allowed = (h: { at: string; line: string }): boolean => Object.keys(ALLOW).some((k) => h.at.startsWith(`${k.split(':')[0]}:`) && h.line.includes(k.slice(k.indexOf(':') + 1)));
    const bad = hits.filter((h) => !h.capped && !allowed(h)).map((h) => h.at);
    console.info(`반올림457 | src/app ${files.length}파일 | % 반올림 줄 ${hits.length} | 상한 없음 ${bad.length} | ${hits.map((h) => h.at).join(' / ')}`);
    expect(hits.some((h) => h.at.startsWith('app.ts:') && h.capped)).toBe(true);
    expect(bad).toEqual([]);
  });

  it('여는 중 진행 막대 너비: 0.995·0.9999는 99%, 끝(1)에서만 100%, 대조 0.5는 50%', () => {
    const shown: boolean[] = [];
    const got = [0.5, 0.995, 0.9999, 1].map((f) => {
      a.setBusy('x.skp', f, '화면에 올리는 중');
      shown.push(a.els.busy.hidden !== true);
      return `${f} ${a.els.busyBar.style.width}`;
    });
    a.setBusy(null);
    console.info(`반올림457 | 막대 너비 | ${got.join(' / ')}`);
    // 입력이 실제로 만들어졌는지 먼저: 네 번 모두 덮개가 보였음
    expect(shown).toEqual([true, true, true, true]);
    expect(got).toEqual(['0.5 50%', '0.995 99%', '0.9999 99%', '1 100%']);
    expect(a.els.busy.hidden).toBe(true);
  });
});
