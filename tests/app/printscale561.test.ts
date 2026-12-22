// @vitest-environment jsdom
/**
 * 561차: 축척이 있는 인쇄(src/app/printscale.ts, exporter.ts renderPaper).
 * (ㄱ) 셈: 답을 아는 상자(1,000 mm·40 in·30° 돌린 것)의 모서리를 인쇄 카메라로 투영해, 종이 위 길이가 손셈과 같은지
 * (ㄴ) 고를 수 있는 보기와 까닭, 종이를 넘을 때 권하는 축척, 보이는 것만 센 가운데
 * (ㄷ) 창: 고르기·직접 넣기·막힌 보기·인쇄(카메라를 되돌리고 종이 크기로 놓는다)
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { projectToScreen, type CameraState } from 'opencad-viewer3d/camera';
import type { Box3 } from 'opencad-viewer3d';
import { fake2d } from '../fakegl/fakegl';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { ExportDialog, renderPaper } from '../../src/app/exporter';
import { fittingScale, MARGIN, PAPERS, pageStyle, paperArea, parseScale, planPaper, scaleBar, ScalePicker, scaleChoice, scaleName, shotScale, shownExtent, whyNoScale } from '../../src/app/printscale';
import { frameFor } from '../../src/app/overlay';
import { DEFAULT_UNITS } from '../../src/app/units';
import { skpToScene } from '../../src/index';
import { vffOf, type Ents, type Model } from '../twowriters';

const RING = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]];
const box = (a: number, b: number, c: number): Ents => ({ pts: [[0, 0, 0], [a, 0, 0], [a, b, 0], [0, b, 0], [0, 0, c], [a, 0, c], [a, b, c], [0, b, c]], faces: RING.map((l) => ({ loops: [l] })) });
/** 상자 하나(인치), unit: 0 인치, 2 mm */
const model = (unit: number, w: number, d: number, h: number, turn = [1, 0, 0, 0, 1, 0, 0, 0, 1], more: Partial<Model> = {}): Model => ({
  layers: [{ name: 'Layer0' }, { name: '멀리' }],
  defs: [{ name: '상자', kind: 'component', ents: box(w, d, h) }],
  root: { insts: [{ kind: 'component', def: 0, m: [...turn, 4, 2, 0, 1], name: '상자' }, { kind: 'component', def: 0, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, 900, 0, 0, 1], name: '먼 상자', layer: 1 }] },
  options: [['UnitsOptions', [['LengthUnit', { i32: unit }]]]],
  ...more,
});
const docOf = async (m: Model): Promise<SkpDoc> => {
  const d = createDoc('상자.skp', 1, { scene: await skpToScene(vffOf(m), { name: 'x.skp' }) } as never);
  // 먼 상자는 태그로 꺼 둔다(보이는 것만 세는지)
  d.hiddenTags.add('멀리');
  return d;
};
const mm = (v: number): number => v / 25.4;
const cam = (yaw: number, pitch = 0, more: Partial<CameraState> = {}): CameraState => ({ target: [10, 0, 3], distance: 200, yaw, pitch, projection: 'orthographic', fovY: 0.6, ...more });
const boundsOf = (d: SkpDoc, skip = '멀리'): Box3 => {
  const b: Box3 = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  for (const m of d.scene.meshes)
    if (!m.group?.includes(skip))
      for (let i = 0; i < m.positions.length; i++) {
        const v = m.positions[i]! + (m.origin?.[i % 3] ?? 0);
        b.min[i % 3] = Math.min(b.min[i % 3]!, v);
        b.max[i % 3] = Math.max(b.max[i % 3]!, v);
      }
  return b;
};
let MM: SkpDoc;
let IN: SkpDoc;
let TURN: SkpDoc;
/** 30°(소수 여섯째 자리로 반올림한 행렬) */
const [C30, S30] = [0.866025, 0.5];
beforeAll(async () => {
  MM = await docOf(model(2, mm(1000), mm(500), mm(300)));
  IN = await docOf(model(0, 40, 20, 10));
  TURN = await docOf(model(2, mm(1000), mm(500), mm(300), [C30, S30, 0, -S30, C30, 0, 0, 0, 1]));
});
/** 앞에서 본 요(눈이 −Y 쪽) */
const FRONT = (() => {
  for (const y of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
    const f = frameFor(cam(y), 100, 100);
    if (f.basis.back[1]! < -0.999) return y;
  }
  throw new Error('앞 보기를 찾지 못함');
})();

/** 상자의 점들을 인쇄 카메라로 투영한 종이 위 자리(mm, 그림 자리의 왼쪽 위에서) */
function onPaper(p: ReturnType<typeof planPaper>, w: number, h: number, pts: readonly number[][]): [number, number][] {
  const a = paperArea(p.paper);
  const perPx = Math.max(a.h, (a.w * h) / w) / h;
  const f = frameFor(p.camera, w, h);
  return pts.map((q) => {
    const s = projectToScreen(f, q)!;
    return [(s[0] - w / 2) * perPx + a.w / 2, (s[1] - h / 2) * perPx + a.h / 2];
  });
}

describe('561차 축척 인쇄의 셈', () => {
  it('1,000 mm 상자를 1:10으로 — 넓은 화면에서도 휴대폰에서도 종이 위 100.0 mm × 30.0 mm이고 가운데다', () => {
    const b = boundsOf(MM);
    for (const [w, h] of [[1280, 700], [390, 500]] as const)
      for (const paper of Object.keys(PAPERS)) {
        const p = planPaper(MM, cam(FRONT), b, 10, paper, 1 * (MM.scene.units === 'inch' ? 25.4 : 1), w / h);
        expect(p.fits).toBe(true);
        const [q0, q1] = onPaper(p, w, h, [b.min, b.max]);
        expect(Math.abs(q1![0] - q0![0])).toBeCloseTo(100, 2);
        expect(Math.abs(q1![1] - q0![1])).toBeCloseTo(30, 2);
        const a = paperArea(paper);
        expect((q0![0] + q1![0]) / 2).toBeCloseTo(a.w / 2, 2);
        expect((q0![1] + q1![1]) / 2).toBeCloseTo(a.h / 2, 2);
      }
  });
  it('인치 모형 40 in은 1:10에서 101.6 mm', () => {
    const b = boundsOf(IN);
    const p = planPaper(IN, cam(FRONT), b, 10, 'a4p', IN.scene.units === 'inch' ? 25.4 : 1, 1.6);
    const [q0, q1] = onPaper(p, 1120, 700, [b.min, b.max]);
    expect(Math.abs(q1![0] - q0![0])).toBeCloseTo(101.6, 2);
  });
  it('30° 돌린 상자는 그 앞면에 똑바로 선 보기에서만 고를 수 있고, 반올림한 방향에서도 범위가 1,000 mm로 딱 맞는다', () => {
    const straight = cam(FRONT + Math.PI / 6);
    const other = cam(FRONT - Math.PI / 6);
    const [a, b] = [straight, other].map((c) => whyNoScale(TURN, c));
    // 돌린 방향의 부호와 상관없이 하나만 똑바르다
    expect([a, b].sort()).toEqual([null, 'skew']);
    const c = a === null ? straight : other;
    // 저장한 카메라의 소수 넷째 자리 반올림
    expect(whyNoScale(TURN, { ...c, yaw: Number(c.yaw.toFixed(4)) })).toBeNull();
    expect(whyNoScale(TURN, { ...c, yaw: c.yaw + 0.01 })).toBe('skew');
    expect(whyNoScale(TURN, c, true)).toBe('skew');
    const e = shownExtent(TURN, c, boundsOf(TURN))!;
    const per = TURN.scene.units === 'inch' ? 25.4 : 1;
    expect((e.x[1] - e.x[0]) * per).toBeCloseTo(1000, 1);
    expect((e.y[1] - e.y[0]) * per).toBeCloseTo(300, 1);
  });
  it('원근은 persp, 등각은 skew, 위·앞과 굴린 앞은 고를 수 있다', () => {
    expect(whyNoScale(MM, cam(FRONT, 0, { projection: 'perspective' }))).toBe('persp');
    expect(whyNoScale(MM, cam(FRONT + Math.PI / 4, 0.6))).toBe('skew');
    expect(whyNoScale(MM, cam(FRONT, Math.PI / 2))).toBeNull();
    expect(whyNoScale(MM, cam(FRONT, 0, { roll: 0.3 }))).toBeNull();
  });
  it('종이를 넘으면 들어가는 축척을 권하고 화면 가운데를 중심으로 둔다', () => {
    const b = boundsOf(MM);
    const per = MM.scene.units === 'inch' ? 25.4 : 1;
    const c = cam(FRONT);
    const p = planPaper(MM, c, b, 5, 'a4p', per, 1.6);
    expect([p.fits, p.better, p.camera.target]).toEqual([false, 10, c.target]);
    expect(planPaper(MM, c, b, 5, 'a4l', per, 1.6).fits).toBe(true);
    // 딱 맞는 크기는 좌표 반올림 때문에 넘은 것으로 보지 않는다
    const a = paperArea('a4p');
    expect(fittingScale(a.w * 10 + 0.001, 10, a)).toBe(10);
    expect([fittingScale(a.w * 10 + 1, 10, a), fittingScale(1e6, 1e6, a), fittingScale(1, 1, a)]).toEqual([20, 10_000, 1]);
  });
  it('축척 글: 친 꼴 여럿을 읽고, 0·글은 받지 않는다', () => {
    expect(['25', '1:25', ' 1 : 25 ', '1/25', '2:1', '1:2,5', '1:2.5', '4:100'].map(parseScale)).toEqual([25, 25, 25, 25, 0.5, 2.5, 2.5, 25]);
    // 일본어·중국어 입력기의 전각 글자
    expect(['１：２５', '２５'].map(parseScale)).toEqual([25, 25]);
    expect(['', '0', '1:0', '0:1', 'x', '-5', '1:', '1:2:3'].map(parseScale)).toEqual([null, null, null, null, null, null, null, null]);
    expect([scaleName(10), scaleName(2.5), scaleName(0.5), scaleName(2.5, true)]).toEqual(['1:10', '1:2.5', '2:1', '1:2,5']);
  });
  it('축척 막대: 문서 단위로 떨어지는 길이이고 종이 위에서 25~62.5 mm', () => {
    const inch = { ...DEFAULT_UNITS, lengthUnit: 'inch' as const };
    expect(scaleBar(10, DEFAULT_UNITS)).toEqual({ length: 500, cells: 5 });
    expect(scaleBar(20, DEFAULT_UNITS)).toEqual({ length: 1000, cells: 5 });
    expect(scaleBar(10, inch).length / 25.4).toBeCloseTo(20, 9);
    for (const s of [0.5, 1, 3, 5, 12, 25, 50, 100, 333, 5000])
      for (const u of [DEFAULT_UNITS, inch]) {
        const on = scaleBar(s, u).length / s;
        expect(on).toBeGreaterThan(24.9);
        expect(on).toBeLessThan(62.6);
      }
  });
});

// ───────────────────────── 창과 인쇄 ─────────────────────────

const undo: (() => void)[] = [];
/** 2D 캔버스에 한 일(그린 그림과 자리) */
const drawn: { on: HTMLCanvasElement; args: number[]; from: HTMLCanvasElement }[] = [];
const written: string[] = [];
beforeAll(() => {
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
    const g = fake2d() as unknown as Record<string, unknown>;
    g.drawImage = (from: HTMLCanvasElement, ...args: number[]) => void drawn.push({ on: this, args, from });
    g.fillText = (t: string) => void written.push(t);
    return g;
  } as unknown as typeof getContext;
  const toBlob = HTMLCanvasElement.prototype.toBlob;
  HTMLCanvasElement.prototype.toBlob = function (cb: BlobCallback) {
    cb(new Blob([new Uint8Array(4)], { type: 'image/png' }));
  };
  const u = URL as unknown as Record<string, unknown>;
  const urls = [u.createObjectURL, u.revokeObjectURL];
  u.createObjectURL = () => 'blob:a.test/1';
  u.revokeObjectURL = () => undefined;
  const complete = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'complete')!;
  Object.defineProperty(HTMLImageElement.prototype, 'complete', { configurable: true, get: () => true });
  undo.push(
    () => (HTMLCanvasElement.prototype.getContext = getContext),
    () => (HTMLCanvasElement.prototype.toBlob = toBlob),
    () => ([u.createObjectURL, u.revokeObjectURL] = urls),
    () => Object.defineProperty(HTMLImageElement.prototype, 'complete', complete),
  );
});
afterAll(() => undo.forEach((f) => f()));
beforeEach(() => {
  drawn.length = written.length = 0;
  vi.stubGlobal('print', vi.fn());
  vi.stubGlobal('createImageBitmap', async (b: Blob & { size2?: [number, number] }) => ({ width: b.size2![0], height: b.size2![1], close() {} }));
});
afterEach(() => {
  window.dispatchEvent(new Event('afterprint'));
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

/** 3D 보기 흉내: 카메라를 쥐고, 그림을 뜰 때의 카메라와 선택을 적는다 */
function stage(doc: SkpDoc, camera: CameraState, w = 1280, h = 700) {
  const canvas = document.body.appendChild(document.createElement('canvas'));
  Object.defineProperties(canvas, { clientWidth: { value: w }, clientHeight: { value: h } });
  let c = camera;
  const shots: { camera: CameraState; scale: number; transparent: boolean }[] = [];
  const steps: string[] = [];
  const viewer = {
    canvas,
    getCamera: () => c,
    setCamera: (x: CameraState) => void ((c = x), steps.push('camera')),
    snapshotSize: () => ({ width: w * 2, height: h * 2, scale: 1 }),
    fitBounds: boundsOf(doc),
    toBlob: async (o: { scale: number; transparent: boolean }) => {
      shots.push({ camera: c, ...o });
      steps.push('shot');
      return Object.assign(new Blob([]), { size2: [Math.round(w * 2 * o.scale), Math.round(h * 2 * o.scale)] });
    },
  };
  const el = document.body.appendChild(document.createElement('div'));
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const overlay = { svg, el, labels: el, paintNow: () => void steps.push('paint'), set: vi.fn() };
  return { viewer, overlay, shots, steps, set: (x: CameraState) => (c = x), ctx: { viewer, overlay, labels: null, base: 'light', restoreTheme: vi.fn(), doc, settle: () => void steps.push('settle') } as never };
}
const print = (): HTMLElement => document.querySelector<HTMLElement>('.print-sheet')!;

describe('561차 축척 인쇄의 창', () => {
  function dialog(doc: SkpDoc, camera: CameraState) {
    const s = stage(doc, camera);
    const notify = vi.fn();
    const track = vi.fn();
    const x = new ExportDialog({ docName: () => '상자.skp', context: () => s.ctx, notify, track }, document.body);
    x.open();
    const [scale, paper] = document.querySelectorAll<HTMLSelectElement>('.ex-print select');
    const own = document.querySelector<HTMLInputElement>('.ex-print input')!;
    const note = document.querySelector<HTMLElement>('.ex-print p')!;
    const set = (el: HTMLSelectElement | HTMLInputElement, v: string): void => {
      el.value = v;
      el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input'));
    };
    const go = (label: string): void => [...document.querySelectorAll<HTMLButtonElement>('.ex-acts button')].find((b) => b.textContent === label)!.click();
    return { ...s, x, notify, track, scale: scale!, paper: paper!, own, note, set, go };
  }

  it('처음은 종이에 맞춤(예전 인쇄 그대로)이고, 축척을 고르면 그 종이 크기로 인쇄한 뒤 카메라가 그대로다', async () => {
    const d = dialog(MM, cam(FRONT));
    expect([d.scale.value, d.paper.hidden, d.own.hidden, d.note.textContent]).toEqual(['', true, true, '']);
    d.set(d.scale, '10');
    expect(d.paper.hidden).toBe(false);
    expect(d.note.textContent).toBe('종이에 다 들어갑니다. 인쇄 창의 배율을 100%(실제 크기)로 두세요.');
    const before = d.viewer.getCamera();
    d.go('인쇄');
    // 카메라는 누른 그 자리에서 되돌린다(기다리는 사이 화면이 다른 보기를 보이지 않게)
    expect(d.viewer.getCamera()).toBe(before);
    expect(d.steps).toEqual(['camera', 'paint', 'settle', 'paint', 'shot', 'camera', 'paint']);
    await vi.waitFor(() => expect(print()).not.toBeNull(), { interval: 5 });
    const img = print().querySelector('img')!;
    const size = pageStyle('a4p');
    expect([img.style.width, img.style.height]).toEqual([size.width, size.height]);
    expect(print().querySelector('style')!.textContent).toBe(`@page{size:210mm 297mm;margin:${MARGIN}mm}`);
    expect(print().classList.contains('print-scaled')).toBe(true);
    // 그림에서 자른 몫 ÷ 놓은 크기 = 상자 100.0 mm
    const cut = drawn.at(-1)!;
    const [sx, sy, sw, sh] = cut.args as [number, number, number, number];
    const f = frameFor(d.shots[0]!.camera, 1280, 700);
    const k = cut.from.width / 1280;
    const b = d.viewer.fitBounds;
    const [p, q] = [b.min, b.max].map((v) => projectToScreen(f, v)!);
    const area = paperArea('a4p');
    expect((Math.abs(q![0] - p![0]) * k * area.w) / sw).toBeCloseTo(100, 1);
    expect((Math.abs(q![1] - p![1]) * k * area.h) / sh).toBeCloseTo(30, 1);
    expect(sx).toBeGreaterThanOrEqual(0);
    expect(sy).toBeGreaterThanOrEqual(-1);
    // 300 dpi 언저리
    expect(sw / (area.w / 25.4)).toBeGreaterThan(290);
    expect(written).toEqual(expect.arrayContaining(['축척 1:10', '500 mm', '상자.skp']));
    expect(d.track).toHaveBeenCalledWith('print');
    expect(d.notify).not.toHaveBeenCalled();
  });

  it('종이를 넘으면 알리고 단추로 들어가는 축척을 고른다', () => {
    const d = dialog(MM, cam(FRONT));
    d.set(d.scale, '5');
    expect(d.note.textContent).toContain('종이를 넘습니다.');
    const b = d.note.querySelector('button')!;
    expect(b.textContent).toBe('들어가는 축척으로 1:10');
    b.click();
    expect(d.scale.value).toBe('10');
    expect(document.activeElement).toBe(d.scale);
    d.set(d.scale, '5');
    d.set(d.paper, 'a4l');
    expect(d.note.textContent).toContain('종이에 다 들어갑니다.');
  });

  it('직접 넣기: 읽지 못하는 글이면 인쇄하지 않고 칸으로 간다', async () => {
    const d = dialog(MM, cam(FRONT));
    d.set(d.scale, 'own');
    expect([d.own.hidden, d.own.value]).toEqual([false, '1:25']);
    d.set(d.own, '1:');
    expect([d.note.textContent, d.own.hasAttribute('aria-invalid')]).toEqual(['축척을 1:25처럼 적으세요.', true]);
    d.go('인쇄');
    expect(document.activeElement).toBe(d.own);
    expect([d.shots.length, d.x.isOpen]).toEqual([0, true]);
    d.set(d.own, '2:1');
    expect(d.own.hasAttribute('aria-invalid')).toBe(false);
    d.set(d.own, '1:12,5');
    d.go('인쇄');
    await vi.waitFor(() => expect(print()).not.toBeNull(), { interval: 5 });
    expect(written).toContain('축척 1:12.5');
  });

  it('원근·비스듬한 보기에서는 까닭을 적고 종이에 맞춤으로 두되, 고른 축척은 잊지 않는다', () => {
    const d = dialog(MM, cam(FRONT));
    d.set(d.scale, '20');
    d.scale.focus();
    d.viewer.setCamera(cam(FRONT, 0, { projection: 'perspective' }));
    d.x.refit();
    expect([d.scale.disabled, d.scale.value, d.paper.hidden]).toEqual([true, '', true]);
    expect(d.note.textContent).toContain('원근 보기에서는');
    // 막힌 칸에 있던 초점은 저장 단추로(Esc가 듣게)
    expect(document.activeElement?.textContent).toBe('PNG 저장');
    d.viewer.setCamera(cam(FRONT));
    d.x.refit();
    expect([d.scale.disabled, d.scale.value]).toEqual([false, '20']);
    d.x.close();
    d.x.open();
    expect(document.querySelector<HTMLSelectElement>('.ex-print select')!.value).toBe('20');
  });

  it('비스듬히 돌리는 동안은 면을 살피지 않고, 멈춘 뒤에 한 번 살핀다', () => {
    vi.useFakeTimers();
    try {
      const s = stage(TURN, cam(FRONT));
      const pick = new ScalePicker(() => s.ctx, { ...scaleChoice(), scale: '10' }, () => undefined);
      document.body.append(pick.el);
      pick.refresh();
      const note = (): string => pick.el.querySelector('p')!.textContent!;
      expect(note()).toContain('들어갑니다');
      s.set(cam(FRONT + 0.3));
      pick.moved();
      expect(note()).toContain('들어갑니다');
      vi.runAllTimers();
      expect(note()).toContain('비스듬히');
      pick.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it('그림 뜨기가 실패해도 카메라는 되돌아온다', async () => {
    const s = stage(MM, cam(FRONT));
    const before = s.viewer.getCamera();
    s.viewer.toBlob = () => {
      throw new Error('그리지 못함');
    };
    const p = planPaper(MM, before, s.viewer.fitBounds, 10, 'a4p', 25.4, 1.6);
    await expect(renderPaper(s.ctx, p, { transparent: false, overlays: true }, 'x')).rejects.toThrow('그리지 못함');
    expect(s.viewer.getCamera()).toBe(before);
    expect(shotScale(p, 700, 1280 / 700, 2)).toBeGreaterThan(1);
  });
});
