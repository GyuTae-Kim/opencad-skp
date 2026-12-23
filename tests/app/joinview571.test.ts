// @vitest-environment jsdom
/**
 * 571차: 「판 부품」 탭의 맞닿는 판과 구멍 맞춤(src/app/joinview.ts)과 이름표 인쇄(labelview.ts) — 앱을 띄우지 않고 셈한 목록과 가짜 덧그림 층으로.
 * 앱에 이은 것(줄을 누르면 강조 · 다른 것을 고르면 걷힘 · 단추)은 platesview563 시험의 571차 묶음이 본다
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EdgeView } from '../../src/app/edgeview';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { exportScope } from '../../src/app/exportparts';
import { installLocalization, mixText } from '../../src/app/i18n';
import { joinDetails, joinName, joinRows, joinsCsv, JoinsView } from '../../src/app/joinview';
import { fitText, labelSheet, labelTexts, LabelView, resetLabels } from '../../src/app/labelview';
import { frameFor, svgEl, type Overlay, type Painter } from '../../src/app/overlay';
import type { PlateList, PlateLoop } from '../../src/app/protocol';
import { sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { drilled, scene, type Drill } from '../mateents';
import { tenonParts, type TenonSpec } from '../tenonents';
import { vffOf, type Model } from '../twowriters';

const D = (on: Drill['on'], y: number, z: number, r = 4, depth = 12, half = 0): Drill => ({ on, at: [y, z], r, ...(depth ? { depth } : {}), ...(half ? { half } : {}) });
/**
 * 옆판 둘 사이의 선반 하나와, 선반에서 0.5 mm 떨어진 뒷막이.
 * 왼쪽: 맞는 구멍 둘 · 나사 자리 하나 · 어긋난 것 하나. 오른쪽: 크기가 다른 도미노 하나 · 짝이 없는 구멍 하나씩. 뒷막이의 끝 구멍은 붙은 판이 없다
 */
const PARTS = (side: string, shelf: string, rail: string): Model => {
  const L = drilled([18, 300, 700], [D('x+', 40, 309), D('x+', 80, 309), D('x+', 120, 309, 2.5, 0), D('x+', 161, 309.5)]);
  const R = drilled([18, 300, 700], [D('x-', 60, 309, 4, 12, 12), D('x-', 150, 309)]);
  const S = drilled([600, 300, 18], [D('x-', 40, 9, 4, 30), D('x-', 80, 9, 4, 30), D('x-', 120, 9, 1.5, 30), D('x-', 160, 9), D('x+', 60, 9, 4, 20, 9), D('x+', 250, 9)]);
  const B = drilled([597, 9, 100], [D('x+', 4.5, 50, 2, 20)]);
  return scene([[side, L, [0, 0, 0]], [side, R, [618, 0, 0]], [shelf, S, [18, 0, 300]], [rail, B, [19.5, 100, 318.5]]]);
};
function made(m: Model): { list: PlateList; shapes: PlateLoop[][]; d: SkpDoc } {
  const b = vffOf(m);
  const d = createDoc('장.skp', b.length, { scene: skpToScene(b, { name: '장.skp', outline: true, extras: true, smooth: true }), ms: 1 });
  const r = sceneToPlates(d.scene, '장.skp', { ...exportScope(d, { sel: null, pictures: false, edges: false }), plates: { label: '{0}개 · 두께 {1}', guess: false } });
  return { list: r.plates as PlateList, shapes: r.shapes!, d };
}
const lines = ({ list, d }: ReturnType<typeof made>): string[] =>
  joinRows(list).map((x) => [x.look ? '!' : ' ', mixText(joinName(list, x)), joinDetails(list, x, (v) => String(+v.toFixed(1)), (v) => String(+v.toFixed(2)), d.units.lengthUnit === 'inch' ? 'in' : 'mm').map(mixText).join(' · ')].join('|'));
/** 다른 언어로 하고 되돌린다 */
async function inLanguage<T>(code: string, run: () => T): Promise<T> {
  const was = location.pathname + location.search;
  const root = document.body.appendChild(document.createElement('div'));
  let dispose: (() => void) | undefined;
  try {
    history.replaceState(null, '', `/opencad-skp/${code}/`);
    dispose = await installLocalization(root);
    return run();
  } finally {
    dispose?.();
    root.remove();
    history.replaceState(null, '', was);
  }
}
const LANGS = ['en', 'de', 'ja', 'zh-CN'] as const;
afterEach(() => {
  resetLabels();
  document.body.replaceChildren();
});

describe('571차 맞닿는 판의 줄', () => {
  const it0 = made(PARTS('옆판', '선반', '뒷막이'));
  it('살필 것이 먼저: 두 판의 번호와 몇째, 붙는 꼴과 크기, 떨어짐, 구멍의 짝', () => {
    expect(it0.list.rows.map((r) => [r.names[0], r.count])).toEqual([['옆판', 1], ['옆판', 1], ['선반', 1], ['뒷막이', 1]]);
    expect(lines(it0)).toEqual([
      '!|3. 선반 → 1. 옆판|옆면을 넓은 면에 댐 · 300 × 18 mm · 어긋난 구멍 1쌍(지름 8 mm): 긴 쪽(Y축) 1, 짧은 쪽(Z축) 0.5 mm · 나사 자리 1곳(지름 3 mm ↔ 지름 5 mm) · 맞는 구멍 2쌍(지름 8 mm)',
      '!|3. 선반 → 2. 옆판|옆면을 넓은 면에 댐 · 300 × 18 mm · 크기가 다른 구멍 1쌍(폭 8, 길이 26 mm ↔ 폭 8, 길이 32 mm) · 짝이 없는 구멍 1개(지름 8 mm): 2. 옆판에만 있음 · 짝이 없는 구멍 1개(지름 8 mm): 3. 선반에만 있음',
      '!|4. 뒷막이 → 3. 선반|옆면을 넓은 면에 댐 · 597 × 9 mm · 0.5 mm 떨어짐',
      '!|4. 뒷막이|붙은 판이 없는 옆면 구멍 1개(지름 4 mm)',
    ]);
  });
  it('같은 부품이 여럿이면 [몇째/모두]를, 이름이 다르면 그것의 이름을 적고, 맞는 자리는 뒤에 표 없이', () => {
    const S = drilled([600, 300, 18]);
    const l = made(scene([['가', S, [0, 0, 0]], ['나', S, [0, 0, 18], [0, 0, 100]]]));
    expect(lines(l)).toEqual([' |1. 가 [1/3] ↔ 1. 나 [2/3]|넓은 면끼리 댐 · 600 × 300 mm']);
  });
  it('CSV: 화면의 차례대로 한 줄씩, 없는 칸은 비운다. 독일어는 소수점 쉼표와 `;`', () => {
    const [head, ...rest] = joinsCsv(it0.list, it0.d.units, 'ko').split('\r\n');
    expect(head).toBe('\ufeff"번호","살필 것","판 번호","몇째","이름","붙은 판 번호","붙은 판의 몇째","붙은 판의 이름","붙는 꼴","자리의 길이","자리의 폭","떨어짐","파고듦","단위","맞는 구멍","나사 자리","크기가 다른 구멍","어긋난 구멍","짝이 없는 구멍","세부"');
    expect(rest).toEqual([
      '1,"살필 것",3,1,"선반",1,1,"옆판","옆면을 넓은 면에 댐",300,18,,,"mm",2,1,0,1,0,"어긋난 구멍 1쌍(지름 8 mm): 긴 쪽(Y축) 1, 짧은 쪽(Z축) 0.5 mm · 나사 자리 1곳(지름 3 mm ↔ 지름 5 mm) · 맞는 구멍 2쌍(지름 8 mm)"',
      '2,"살필 것",3,1,"선반",2,1,"옆판","옆면을 넓은 면에 댐",300,18,,,"mm",0,0,1,0,2,"크기가 다른 구멍 1쌍(폭 8, 길이 26 mm ↔ 폭 8, 길이 32 mm) · 짝이 없는 구멍 1개(지름 8 mm): 2. 옆판에만 있음 · 짝이 없는 구멍 1개(지름 8 mm): 3. 선반에만 있음"',
      '3,"살필 것",4,1,"뒷막이",3,1,"선반","옆면을 넓은 면에 댐",597,9,0.5,,"mm",0,0,0,0,0,"0.5 mm 떨어짐"',
      '4,"살필 것",4,1,"뒷막이",,,"","",,,,,"mm",,,,,1,"붙은 판이 없는 옆면 구멍 1개(지름 4 mm)"',
      '',
    ]);
    expect(joinsCsv(it0.list, it0.d.units, 'de').split('\r\n')[3]).toContain(';597;9;0,5;;"mm";');
    expect(joinsCsv({ ...it0.list, rows: it0.list.rows.map((r) => ({ ...r, names: ['=1+1'] })) }, it0.d.units, 'ko')).toContain(`"'=1+1"`);
  });
  it('네 언어: 줄·CSV·안내에 한국어가 남지 않는다', async () => {
    const m = made(PARTS('Side', 'Shelf', 'Rail'));
    const kinds = (['edge', 'ends', 'faces', 'groove', 'bevel'] as const).map((kind) => ({ ...m.list.joins![0]!, kind, bite: 3, dim: true as const, axes: ['', ''] as [string, string] }));
    const list: PlateList = { ...m.list, joins: [...m.list.joins!, ...kinds] };
    for (const code of LANGS)
      await inLanguage(code, () => {
        expect([code, lines({ ...m, list }).filter((x) => /[가-힣]/.test(x))]).toEqual([code, []]);
        expect([code, /[가-힣]/.exec(joinsCsv(list, m.d.units, code))]).toEqual([code, null]);
        if (code === 'en') expect(lines(m)[0]).toBe('!|3. Shelf → 1. Side|Edge against face · 300 × 18 mm · Misaligned hole pairs: 1 (diameter 8 mm) – long side (Y axis) 1, short side (Z axis) 0.5 mm · Screw positions: 1 (diameter 3 mm ↔ diameter 5 mm) · Matching hole pairs: 2 (diameter 8 mm)');
        if (code === 'ja') expect(lines(m)[2]).toBe('!|4. Rail → 3. Shelf|側面を広い面に当てる · 597 × 9 mm · 0.5 mm離れている');
      });
  });
  it('줄을 누르면 붙는 자리의 네모와 구멍을 덧그리고, 걷으면 남기지 않는다. 구멍은 살필 것만 가위표', () => {
    const painters = new Map<string, Painter>();
    const svg = svgEl('svg', {});
    const overlay = { svg, set: (k: string, p: Painter | null) => void (p ? painters.set(k, p) : painters.delete(k)) } as unknown as Overlay;
    const view = new JoinsView({ overlay: () => overlay, track: () => undefined }, it0.d);
    view.set(it0.list);
    const body = document.body.appendChild(document.createElement('div'));
    view.render(body, (k) => view.show(k));
    const rows = [...body.querySelectorAll<HTMLElement>('.join-row')];
    expect([rows.length, body.querySelectorAll('.join-look').length, body.querySelector('.join-sum')!.textContent]).toEqual([4, 4, '붙은 자리 3곳, 살필 것 4개']);
    const f = frameFor({ target: [18, 150, 309], distance: 2000, yaw: 0.6, pitch: 0.4, fovY: 0.8, projection: 'perspective' }, 800, 600);
    const path = (): string => {
      for (const p of painters.values()) p(f);
      return svg.querySelector('path:last-child')?.getAttribute('d') ?? '';
    };
    rows[0]!.click();
    const d = path();
    expect([d.match(/M[^a]*?L/g)!.length, d.match(/a6 6 0 1 0 12 0/g)!.length, d.match(/m2.5 -3.5/g)!.length, rows[0]!.getAttribute('aria-current')]).toEqual([4, 4, 1, 'true']);
    // 네모의 네 변은 이어진다
    const ends = [...d.matchAll(/M([\d.-]+ [\d.-]+)L([\d.-]+ [\d.-]+)/g)].map((m) => [m[1], m[2]]);
    ends.forEach(([, to], k) => expect(ends[(k + 1) % 4]![0]).toBe(to));
    rows[3]!.click();
    expect([svg.childElementCount, path().match(/a6 6 0 1 0 12 0/g)!.length, path().includes('L'), rows.map((r) => r.hasAttribute('aria-current'))]).toEqual([1, 1, false, [false, false, false, true]]);
    expect(view.parts(3).nodes).toHaveLength(1);
    expect(view.parts(0).nodes).toHaveLength(2);
    view.clear();
    expect([svg.childElementCount, painters.size, body.querySelector('[aria-current]')]).toEqual([0, 0, null]);
  });
  it('백 줄씩 끝까지 보인다', () => {
    const view = new JoinsView({ overlay: () => null, track: () => undefined }, it0.d);
    view.set({ ...it0.list, joins: Array.from({ length: 130 }, () => it0.list.joins![0]!), lone: [] });
    view.render(document.body, () => undefined);
    const n = (): number => document.querySelectorAll('.join-row').length;
    expect(n()).toBe(100);
    document.querySelector<HTMLElement>('.more-btn')!.click();
    expect([n(), document.querySelector('.more-btn')]).toEqual([130, null]);
  });
});

describe('571차 이름표', () => {
  const m = made(scene([['옆판', drilled([18, 300, 700], [D('x+', 40, 309, 5, 0)]), [0, 0, 0], [900, 0, 0]], ['아주 긴 이름의 선반 — 오른쪽 아래에 두 번째로 놓는 것(L)', drilled([600, 300, 18]), [18, 0, 300]]]));
  const P = { paper: 'a4p', cols: 3, rows: 8, width: 62, height: 32, gapX: 2, gapY: 2, skip: 0 };
  it('부품마다 하나씩: 번호와 몇째, 이름, 크기, 결은 돌려도 되는 부품에는 없다', () => {
    expect(labelTexts(m.list, m.d.units, (row) => row === 1).map((t) => [t.no, t.nth, t.name, t.size, t.grain])).toEqual([
      ['1', '1/2', '옆판', '700 × 300 × 18 mm', true],
      ['1', '2/2', '옆판', '700 × 300 × 18 mm', true],
      ['2', '1/1', '아주 긴 이름의 선반 — 오른쪽 아래에 두 번째로 놓는 것(L)', '600 × 300 × 18 mm', false],
    ]);
  });
  it('종이 가운데에 칸을 놓고, 비울 칸을 건너뛰고, 넘으면 다음 장으로', () => {
    const texts = labelTexts(m.list, m.d.units, () => false);
    const at = (p: typeof P): string[][] => [...labelSheet(texts, m.shapes, m.list, p).querySelectorAll('.label-page')].map((x) => [...x.querySelectorAll<HTMLElement>('.label')].map((l) => `${l.style.left} ${l.style.top}`));
    // (210 − 3 × 62 − 2 × 2) ÷ 2 = 10, (297 − 8 × 32 − 7 × 2) ÷ 2 = 13.5
    expect(at(P)).toEqual([['10mm 13.5mm', '74mm 13.5mm', '138mm 13.5mm']]);
    expect(at({ ...P, skip: 22 })).toEqual([['74mm 251.5mm', '138mm 251.5mm'], ['10mm 13.5mm']]);
    const sheet = labelSheet(texts, m.shapes, m.list, { ...P, paper: 'a3l' });
    expect(sheet.querySelector('style')!.textContent).toBe('@page{size:420mm 297mm;margin:0}');
  });
  it('윤곽 그림은 부품마다 한 번만 적고 구멍을 함께, 보기 상자는 부품의 크기', () => {
    const sheet = labelSheet(labelTexts(m.list, m.d.units, () => false), m.shapes, m.list, P);
    expect([...sheet.querySelectorAll('use')].map((u) => u.getAttribute('href'))).toEqual(['#label-shape-0', '#label-shape-0', '#label-shape-1']);
    const [a, b] = [...sheet.querySelectorAll('symbol')];
    expect([a!.id, b!.id, a!.querySelector('path')!.getAttribute('d')!.match(/a5 5 0 1 0/g)!.length]).toEqual(['label-shape-0', 'label-shape-1', 2]);
    // 700 × 300에 둘레마다 7. y는 아래로 가므로 위 끝이 −300. 선은 속성으로(use로 부른 그림에는 바깥의 CSS 규칙이 닿지 않는다)
    expect(a!.getAttribute('viewBox')).toBe('-7 -307 714 314');
    const path = a!.querySelector('path')!;
    expect(['fill', 'stroke', 'vector-effect'].map((k) => path.getAttribute(k))).toEqual(['none', '#000', 'non-scaling-stroke']);
    for (const [, x, y] of path.getAttribute('d')!.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)) expect([Number(x) >= 0 && Number(x) <= 700, Number(y) <= 0 && Number(y) >= -300]).toEqual([true, true]);
  });
  it('긴 이름은 자르지 않고 줄인다: 브라우저에서 잰 글자 폭으로 줄을 채워도 칸을 넘지 않는다(낱말째 넘어가는 줄, 한 줄뿐인 칸)', () => {
    // 굵은 글씨에서 잰 폭(글자 높이의 배): 일본어 화면의 W·M·숫자·키릴, 다른 화면의 한글, 작은 그림글자
    const EM: Record<string, number> = { W: 1.06, M: 0.99, O: 0.84, Щ: 1, 선: 0.86, 반: 0.86, '🚪': 1.3, 1: 0.71, 2: 0.71, 8: 0.71, '/': 0.4, ',': 0.27, ' ': 0.3 };
    const wide = (s: string): number => [...s].reduce((n, c) => n + EM[c]!, 0);
    const bad: unknown[] = [];
    for (const [s, w, h, one] of [
      ['선반', 36, 9], ['선반 '.repeat(24), 36, 9], ['W'.repeat(80), 20, 6], ['1', 3, 1], ['WWWWWWWW MMMMMMMM WWWWWWW MMMMM', 36, 9], ['WWWW MMMM WWWW', 12, 9],
      ['Щ'.repeat(40), 36, 9], ['🚪'.repeat(18), 20, 6], ['OOOOOOO OOOOOOO OOOOOOO', 16, 5], ['128 1,128/1,128', 11.4, 5.4, true], ['128 1,128/1,128', 36, 8, true],
    ] as [string, number, number, boolean?][]) {
      const size = fitText(s, w, h, 5, one);
      let [lines, at] = [1, 0];
      for (const word of one ? [s] : s.trim().split(' ')) {
        if (at && at + EM[' ']! + wide(word) > w / size) [lines, at] = [lines + 1, 0];
        // 한 줄보다 긴 낱말은 글자에서 넘긴다. 한 줄뿐인 칸에서는 넘기면 잘린 것이다
        for (const c of (at ? ' ' : '') + word) if (at + EM[c]! > w / size) [lines, at] = [lines + 1, EM[c]!]; else at += EM[c]!;
      }
      if (size > 5 || lines * size * 1.2 > h + 1e-6 || (one && lines > 1)) bad.push([s.slice(0, 12), w, h, +size.toFixed(2), lines]);
    }
    expect(bad).toEqual([]);
  });
  it('인쇄: 쪽을 만들어 인쇄 창을 열고 끝나면 걷는다. 잘못 친 칸은 까닭과 함께 초점을 받는다', () => {
    const print = vi.fn(() => expect(document.querySelectorAll('body > .print-labels .label')).toHaveLength(3));
    vi.stubGlobal('print', print);
    vi.useFakeTimers();
    try {
      const view = new LabelView(m.d, () => false, new EdgeView(m.d));
      view.set(m.list, m.shapes);
      const body = document.body.appendChild(document.createElement('div'));
      view.render(body);
      const cell = (f: string): HTMLInputElement => body.querySelector(`[data-label="${f}"]`)!;
      const type = (f: string, s: string): void => { cell(f).value = s; cell(f).dispatchEvent(new Event('input')); };
      const go = (): void => body.querySelector<HTMLElement>('.label-go')!.click();
      const sum = (): string => body.querySelector('.label-sum')!.textContent!;
      const error = (): string | null => { const e = body.querySelector<HTMLElement>('.nest-error')!; return e.hidden ? null : e.textContent; };
      expect([sum(), body.querySelectorAll('.label-show .label').length]).toEqual(['이름표 3장 · 종이 1장', 1]);
      // 번역층이 글을 바꿔 두었어도 장수가 그대로면 다시 넣지 않는다(화면 읽기가 거듭 읽지 않게)
      body.querySelector('.label-sum')!.firstChild!.nodeValue = 'Labels: 3 · Pages: 1';
      type('gapX', '1');
      expect(sum()).toBe('Labels: 3 · Pages: 1');
      type('gapX', '2');
      type('skip', '22');
      expect(sum()).toBe('이름표 3장 · 종이 2장');
      go();
      expect([print.mock.calls.length, error()]).toEqual([1, null]);
      window.dispatchEvent(new Event('afterprint'));
      expect(document.querySelector('.print-sheet')).toBeNull();
      for (const [f, s, why, back] of [
        ['skip', '24', '0부터 23까지의 정수를 넣으세요.', '0'],
        ['cols', '0', '1부터 999까지의 정수를 넣으세요.', '3'],
        ['width', '69', '이름표가 종이의 너비를 넘습니다. 칸 수나 너비를 줄이세요.', '62'],
        ['height', '36', '이름표가 종이의 높이를 넘습니다. 칸 수나 높이를 줄이세요.', '32'],
        ['gapX', '-1', '0이거나 0보다 큰 길이를 넣으세요.', '2'],
        ['height', '', '0보다 큰 길이를 넣으세요.', '32'],
      ] as const) {
        type(f, s);
        go();
        expect([f, error(), document.activeElement === cell(f), cell(f).getAttribute('aria-invalid'), sum()]).toEqual([f, why, true, 'true', '']);
        type(f, back);
        expect([f, error(), cell(f).hasAttribute('aria-invalid')]).toEqual([f, null, false]);
      }
      expect(print).toHaveBeenCalledTimes(1);
      // 넣은 값은 다시 그려도 남는다
      type('cols', '２');
      body.replaceChildren();
      view.render(body);
      expect([cell('cols').value, sum()]).toEqual(['２', '이름표 3장 · 종이 1장']);
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });
  it('네 언어: 칸의 이름·안내·까닭·이름표에 한국어가 남지 않는다', async () => {
    const e = made(PARTS('Side', 'Shelf', 'Rail'));
    for (const code of LANGS) {
      const text = await inLanguage(code, () => labelSheet(labelTexts(e.list, e.d.units, () => false), e.shapes, e.list, P).textContent!);
      expect([code, /[가-힣]/.exec(text)]).toEqual([code, null]);
      if (code === 'en') expect(text).toContain('← Grain →');
    }
  });
});

describe('573차: 네모난 장부와 장부 구멍의 맞춤, 접시 자리로 벌어진 구멍', () => {
  /** 기둥(500 × 90 × 36)의 넓은 면에 장부 구멍 다섯, 가로대 다섯의 끝에 장부: 들어감 · 폭이 0.6 큼 · 치우침 · 덜 들어감, 그리고 홈에 통째로 끼운 판 */
  const FLAT = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
  const room = (): Model => {
    const one = (name: string, spec: TenonSpec, k: number) => tenonParts(spec, [...FLAT.slice(0, 9), 0, 400 * k, 0]).map(([n, e, at]): [string, typeof e, number[]] => [`${n}${name}`, e, at]);
    const face = { at: 'face', step: [15, 4] } as const;
    return scene([
      ...one('1', { ...face, hole: [50.4, 10.2, 27], tenon: [50, 10, 25] }, 0),
      ...one('2', { ...face, hole: [50, 10, 25], tenon: [50.6, 10, 27] }, 1),
      ...one('3', { ...face, hole: [51, 10.4, 27], tenon: [50, 10, 25], by: [0.8, 0] }, 2),
      ...one('4', { ...face, hole: [50.4, 10.2, 27], tenon: [50, 10, 25], up: 1.5 }, 3),
      ...one('5', { at: 'groove', hole: [90, 18.2, 6], tenon: [90, 18, 5.5], step: [0, 0] }, 4),
      ...one('6', { at: 'through', hole: [50.4, 10, 36], tenon: [50, 10, 36], step: [15, 4] }, 5),
    ]);
  };
  const SAID = [
    '덜 들어간 자리 1곳(50 × 10 mm): 어깨까지 1.5 mm 남음, 여유 폭 0.4, 두께 0.2, 깊이 2 mm',
    '들어가지 않는 자리 1곳(50.6 × 10 mm): 모자람 폭 0.6, 깊이 2 mm',
    '한쪽이 겹친 자리 1곳(50 × 10 mm): 겹침 폭 쪽 0.3 mm, 여유 폭 1, 두께 0.4, 깊이 2 mm',
    '끼운 자리 1곳(50 × 10 mm): 여유 폭 0.4, 두께 0.2, 깊이 2 mm',
    '끼운 자리 1곳(90 × 18 mm): 여유 두께 0.2, 깊이 0.5 mm',
    '끼운 자리 1곳(50 × 10 mm): 여유 폭 0.4, 두께 0 mm',
  ];
  it('여유를 갈라 적고, 들어가지 않거나 겹치거나 덜 들어간 것은 살필 것이다. CSV의 세부 칸에도 같은 말로', () => {
    const m = made(room());
    const got = lines(m);
    expect(got.map((s) => /[^·]*자리 \d+곳\([^·]*$/.exec(s)?.[0].trim())).toEqual(SAID);
    expect(got.map((s) => s[0])).toEqual(['!', '!', '!', ' ', ' ', ' ']);
    const csv = joinsCsv(m.list, m.d.units, 'ko');
    for (const s of SAID) expect(csv).toContain(s);
    // 안내는 끼운 자리가 있을 때만
    const hints = (list: PlateList): boolean => {
      const v = new JoinsView({ overlay: () => null, track: () => undefined }, m.d);
      v.set(list);
      const host = document.body.appendChild(document.createElement('div'));
      v.render(host, () => undefined);
      const on = host.textContent!.includes('끼운 자리의 크기는 들어간 끝의 폭(긴 쪽) × 두께(짧은 쪽)입니다.');
      host.remove();
      return on;
    };
    expect([hints(m.list), hints(made(PARTS('옆판', '선반', '뒷막이')).list)]).toEqual([true, false]);
  });
  it('네 언어: 장부의 여유와 접시 자리의 글에 한국어가 남지 않고 쪽의 이름이 겹치지 않는다', async () => {
    const m = made(room());
    const bored = m.list.joins!.map((j) => ({ ...j, pairs: [{ what: 'screw' as const, a: { d: 5, depth: 18, through: true as const, sink: { d: 10, angle: 90 } }, b: { d: 3, depth: 30 }, p: [0, 0, 0] as [number, number, number] }] }));
    const list = { ...m.list, joins: bored };
    const said = (): string[] => joinRows(list).flatMap((x) => joinDetails(list, x, String, String, 'mm').map(mixText));
    const only = { ...list, joins: list.joins.slice(0, 1).flatMap((j) => ([[-1, 1, 1], [1, -1, 1], [1, 1, -1], [-1, -1, 1], [1, -1, -1]] as const).map((room) => ({ ...j, pairs: [], tenons: [{ ...j.tenons![0]!, room: [...room] as [number, number, number] }] }))) };
    for (const code of ['en', 'de', 'ja', 'zh-CN'])
      await inLanguage(code, () => {
        for (const s of said()) expect([code, s, /[가-힣]/.test(s.replace(/[가나]\d/g, ''))]).toEqual([code, s, false]);
        for (const x of joinRows(only)) for (const s of joinDetails(only, x, String, String, 'mm').map(mixText)) expect([code, s, /[가-힣]/.test(s)]).toEqual([code, s, false]);
      });
    const words = await inLanguage('de', () => said().filter((s) => /Enden/.test(s)));
    expect(words).toContain('Nicht passende Enden: 1 (50.6 × 10 mm) – zu groß um: Breite 0.6, Tiefe 2 mm');
    expect(await inLanguage('en', () => said().find((s) => /diameter/.test(s)))).toContain('diameter 5 (countersunk to 10 at the mouth, 90°) mm');
  });
});
