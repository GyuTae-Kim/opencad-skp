// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { MAX_EXPORT_RATIO, exportFileName, exportSizes, frameCrop, labelBoxOrigin, labelOps, unmatte } from '../../src/app/exportimage';
import { ExportDialog, matteShots, renderExport, type ExportContext } from '../../src/app/exporter';
import type { AnnotationItem, Placement } from '../../src/app/annotations';

describe('그림 내보내기 셈', () => {
  it('크기: 화면(기기 비율, 2에서 자름)과 2배(화면이 2배보다 작을 때만)', () => {
    expect(exportSizes(800, 600, 1)).toEqual([
      { ratio: 1, width: 800, height: 600 },
      { ratio: 2, width: 1600, height: 1200 },
    ]);
    expect(exportSizes(400, 700, 3)).toEqual([{ ratio: MAX_EXPORT_RATIO, width: 800, height: 1400 }]);
    expect(exportSizes(801.4, 600.6, 1.5)[0]).toEqual({ ratio: 1.5, width: 1202, height: 902 });
    expect(exportSizes(10, 10, NaN)[0]!.ratio).toBe(1);
  });

  it('556차: 장면 틀 안만 — 그림 한가운데 틀만큼, 양쪽을 같은 화소 수로, 틀이 화면보다 넓으면 화면 끝까지만', () => {
    // [그림 크기, [틀 높이 ÷ 화면 높이, 종횡비], 오려 낼 네모]: 손으로 센 값
    const EACH: [number, number, [number, number], number[]][] = [
      // 950×685에 2.35:1 — 가로를 다 채우고 높이 950/2.35 = 404.3 → 위아래 140
      [950, 685, [950 / 2.35 / 685, 2.35], [0, 140, 950, 405]],
      // 2배
      [1900, 1370, [950 / 2.35 / 685, 2.35], [0, 281, 1900, 808]],
      // 844×269(화소 비율 2)에 0.6:1 — 높이를 다 채우고 가로 322.8 → 양옆 683
      [1688, 538, [1, 0.6], [683, 0, 322, 538]],
      // 세로 화면에서 시야각 한도(90°)에 걸려 틀(1728)이 화면(780)보다 넓다 — 가로는 화면 끝까지
      [780, 1450, [576 / 725, 1.5], [0, 149, 780, 1152]],
      // 틀이 화면과 같거나 화면보다 크면 그대로, 아무리 작아도 한 화소는 남는다
      [800, 600, [1, 4 / 3], [0, 0, 800, 600]],
      [800, 600, [1.2, 4 / 3], [0, 0, 800, 600]],
      [11, 10, [1e-6, 1], [5, 4, 1, 2]],
    ];
    for (const [w, h, frame, want] of EACH) {
      const r = frameCrop(w, h, frame);
      expect.soft([r.x, r.y, r.width, r.height], `${w}×${h} ${frame}`).toEqual(want);
    }
  });

  it('556차: 틀 안만 고르면 틀 자리만 오려 담고, 틀이 보이지 않으면 화면 그대로 — 투명 배경도', async () => {
    const wrap = document.createElement('div');
    const canvas = wrap.appendChild(document.createElement('canvas'));
    Object.defineProperty(canvas, 'clientWidth', { value: 300 });
    Object.defineProperty(canvas, 'clientHeight', { value: 200 });
    const band = document.createElement('div');
    band.className = 'scene-frame';
    band.style.height = '50%';
    (band.style as unknown as Record<string, string>).aspectRatio = '2 / 1';
    const drawn: unknown[][] = [];
    const g = { drawImage: (...x: unknown[]) => void drawn.push(x), getImageData: (_x: number, _y: number, w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(4 * w * h) }), createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(4 * w * h) }), putImageData: () => {} };
    const proto = HTMLCanvasElement.prototype;
    const old = { getContext: proto.getContext, toBlob: proto.toBlob };
    const sizes: string[] = [];
    proto.getContext = (() => g) as unknown as typeof proto.getContext;
    proto.toBlob = function (this: HTMLCanvasElement, cb: BlobCallback) {
      sizes.push(`${this.width}×${this.height}`);
      cb(new Blob(['x']));
    };
    vi.stubGlobal('createImageBitmap', async () => ({ width: 300, height: 200, close: () => {} }));
    const viewer = { canvas, toBlob: async () => new Blob(['x']), renderNow: () => {}, background: null, setBackground: () => {}, setTheme: () => {} };
    const ctx = { viewer, overlay: null, labels: null, base: 'light', restoreTheme: () => {} } as unknown as ExportContext;
    try {
      const save = (o: object): Promise<Blob> => renderExport(ctx, { ratio: 1, transparent: false, overlays: false, ...o });
      await save({ frame: true });
      expect(sizes.splice(0), '틀이 없으면 화면 그대로').toEqual(['300×200']);
      wrap.append(band);
      await save({});
      expect(sizes.splice(0), '고르지 않으면 화면 그대로').toEqual(['300×200']);
      drawn.length = 0;
      await save({ frame: true });
      expect([sizes.splice(0), drawn.at(-1)!.slice(1)]).toEqual([['200×100'], [-50, -50]]);
      await save({ frame: true, transparent: true });
      expect([sizes.splice(0), drawn.at(-1)!.slice(1)]).toEqual([['200×100'], [-50, -50]]);
    } finally {
      Object.assign(proto, old);
      vi.unstubAllGlobals();
    }
  });

  it('차이 매트: 두 장이 같으면 불투명, 검정·흰이면 투명, 반투명은 색을 되돌린다', () => {
    // 화소 셋: 불투명 빨강, 배경, 50 % 파랑(검정 위 0,0,128 / 흰 위 127,127,255)
    const black = Uint8ClampedArray.from([255, 0, 0, 255, 0, 0, 0, 255, 0, 0, 128, 255]);
    const white = Uint8ClampedArray.from([255, 0, 0, 255, 255, 255, 255, 255, 127, 127, 255, 255]);
    const out = new Uint8ClampedArray(12);
    unmatte(black, white, out);
    expect(Array.from(out.slice(0, 4))).toEqual([255, 0, 0, 255]);
    expect(Array.from(out.slice(4, 8))).toEqual([0, 0, 0, 0]);
    expect(out[11]).toBe(128);
    expect(out[10]).toBe(255);
  });

  it('투명 배경: 하늘·땅 바탕을 쓰는 보기도 바탕이 투명해지고, 찍은 뒤 바탕·테마를 되돌린다', async () => {
    // 가짜 뷰어: 화소 0 = 모형(불투명 빨강), 화소 1 = 바탕(하늘·땅이 있으면 하늘 색, 없으면 테마 바탕)
    const sky = { sky: '#87ceeb', ground: '#8b7d6b' };
    let bg: typeof sky | null = sky;
    let theme = '#1b2027';
    const calls: string[] = [];
    const themes: object[] = [];
    const hex = (c: string): number[] => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    const viewer = {
      get background() {
        return bg ? { ...bg } : null;
      },
      setBackground: (o: typeof sky | null) => {
        calls.push(`bg ${o ? 'sky' : 'none'}`);
        bg = o;
      },
      setTheme: (t: { background: string }) => {
        calls.push(`theme ${t.background}`);
        themes.push(t);
        theme = t.background;
      },
    };
    const restoreTheme = vi.fn(() => {
      theme = '#1b2027';
    });
    const ctx = { viewer: viewer as unknown as ExportContext['viewer'], base: 'dark' as const, restoreTheme };
    const shoot = async (): Promise<Uint8ClampedArray> => Uint8ClampedArray.from([255, 0, 0, 255, ...hex(bg ? bg.sky : theme), 255]);
    const [black, white] = await matteShots(ctx, shoot);
    const out = new Uint8ClampedArray(8);
    unmatte(black, white, out);
    expect(Array.from(out.slice(0, 4))).toEqual([255, 0, 0, 255]);
    expect(out[7]).toBe(0);
    // 바탕(하늘·땅)과 테마를 되돌렸다
    expect(bg).toEqual(sky);
    expect(restoreTheme).toHaveBeenCalledTimes(1);
    expect(calls).toEqual(['bg none', 'theme #000000', 'theme #ffffff', 'bg sky']);
    // 66차: 두 장은 좌표축 대비(axisContrast) 없이 — 코어가 바탕마다 축 색을 고치면 두 장의 축 색이 달라 매트가 축을 반투명으로 푼다
    expect(themes).toStrictEqual([
      { base: 'dark', background: '#000000' },
      { base: 'dark', background: '#ffffff' },
    ]);
    // 찍다가 실패해도 되돌린다, 하늘·땅이 없는 보기는 바탕을 건드리지 않는다
    await expect(matteShots(ctx, async () => Promise.reject(new Error('x')))).rejects.toThrow('x');
    expect(bg).toEqual(sky);
    bg = null;
    calls.length = 0;
    await matteShots(ctx, shoot);
    expect(calls).toEqual(['theme #000000', 'theme #ffffff']);
  });

  it('라벨 명령: 같은 자리·정렬·돌림, 글꼴(굵게·기울임·크기)·색·테두리, 흐린 라벨', () => {
    const item = (o: Partial<AnnotationItem>): AnnotationItem => ({
      kind: 'text',
      text: '글',
      at: [0, 0, 0],
      anchor: null,
      screen: null,
      dir: null,
      tag: '',
      why: 0,
      node: -1,
      px: null,
      worldHeight: null,
      family: '',
      bold: false,
      italic: false,
      color: '',
      light: false,
      em: [1, 1.2],
      ...o,
    });
    const items = [item({ text: '첫 줄\n둘째 줄', bold: true, italic: true, family: 'Tahoma', color: '#ff0000' }), item({ light: true }), item({ text: '' })];
    const p = (i: number, o: Partial<Placement> = {}): Placement => ({ item: i, x: 10, y: 20, align: 'center', angle: 0, px: 12, box: { x: 0, y: 0, w: 1, h: 1 }, crowded: false, ...o });
    const ops = labelOps([p(0, { angle: 30 }), p(1, { crowded: true }), p(2)], items);
    expect(ops).toHaveLength(2);
    expect(ops[0]).toMatchObject({ lines: ['첫 줄', '둘째 줄'], x: 10, y: 20, angle: 30, font: 'italic 700 12px Tahoma', color: '#ff0000', halo: '#ffffff', alpha: 1 });
    expect(ops[1]).toMatchObject({ color: '#1d2530', halo: 'rgba(0,0,0,0.85)', alpha: 0.35 });
    // 553차: 치수선을 끊는 토막은 바탕 색, 바탕이 한 색이 아니거나 투명이면(색 없음) 글 테 색으로
    const gap = { x: 1, y: 2, w: 30, angle: 45 };
    expect(ops[0]!.gap).toBeUndefined();
    const cut = (ground?: string): unknown[] => labelOps([p(0, { gap }), p(1, { gap })], items, undefined, undefined, ground).map((o) => o.gap);
    expect(cut('#212830')).toEqual([{ ...gap, color: '#212830' }, { ...gap, color: '#212830' }]);
    expect(cut()).toEqual([{ ...gap, color: '#ffffff' }, { ...gap, color: '#262626' }]);
    // 554차: 그림에서 고른 색(선 방향 차례)은 토막과 함께 넘어간다
    const tint = ['rgb(1, 2, 3)', 'rgb(4, 5, 6)'];
    expect(labelOps([p(0, { gap: { ...gap, tint } })], items)[0]!.gap).toEqual({ ...gap, tint, color: '#ffffff' });
    expect(labelBoxOrigin('center', 10, 4)).toEqual([-5, -2]);
    expect(labelBoxOrigin('right', 10, 4)).toEqual([0, -2]);
    expect(labelBoxOrigin('left', 10, 4)).toEqual([-10, -2]);
    expect(labelBoxOrigin('above', 10, 4)).toEqual([-5, -4]);
    expect(labelBoxOrigin('below', 10, 4)).toEqual([-5, 0]);
    expect(labelBoxOrigin('topLeft', 10, 4)).toEqual([0, 0]);
  });

  it('파일 이름: 문서 이름에 2배·투명 표시', () => {
    expect(exportFileName('집.skp', false, false)).toBe('집.png');
    expect(exportFileName('집.skp', true, true)).toBe('집@2x-transparent.png');
    expect(exportFileName('', false, false)).toBe('model.png');
  });
});

describe('그림 저장 창', () => {
  it('크기 후보·투명 배경·글 넣기를 보이고 Esc·닫기로 닫는다', () => {
    const parent = document.createElement('div');
    document.body.append(parent);
    const canvas = document.createElement('canvas');
    Object.defineProperty(canvas, 'clientWidth', { value: 640 });
    Object.defineProperty(canvas, 'clientHeight', { value: 480 });
    const ctx = { viewer: { canvas }, overlay: null, labels: null, base: 'light', restoreTheme: vi.fn() };
    const x = new ExportDialog({ docName: () => '집.skp', context: () => ctx as never, notify: vi.fn(), track: vi.fn() }, parent);
    x.open();
    expect(x.isOpen).toBe(true);
    const el = parent.querySelector('.export-dialog')!;
    expect(el.getAttribute('role')).toBe('dialog');
    const sizes = [...el.querySelectorAll('.ex-opt small')].map((s) => s.textContent);
    expect(sizes[0]).toMatch(/× /);
    // 「장면 틀 안만」(556차)은 틀이 보일 때만
    expect([...el.querySelectorAll('input[type=checkbox]')].map((x) => !!x.closest('[hidden]'))).toEqual([true, false, false]);
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(x.isOpen).toBe(false);
    x.open();
    (parent.querySelector('.export-dialog .icon-btn') as HTMLButtonElement).click();
    expect(parent.querySelector('.export-dialog')).toBeNull();
    // 연 단추로 초점을 돌려준다(Esc·닫기 모두). 사용자가 상자 밖을 눌러 초점이 옮겨 갔으면 그대로 둔다
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    x.open();
    expect(parent.querySelector('.export-dialog')!.contains(document.activeElement)).toBe(true);
    parent.querySelector('.export-dialog')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.activeElement).toBe(opener);
    opener.focus();
    x.open();
    (parent.querySelector('.export-dialog .icon-btn') as HTMLButtonElement).focus();
    (parent.querySelector('.export-dialog .icon-btn') as HTMLButtonElement).click();
    expect(document.activeElement).toBe(opener);
    const other = document.createElement('input');
    document.body.append(other);
    opener.focus();
    x.open();
    other.focus();
    x.close();
    expect(document.activeElement).toBe(other);
    // 문서가 없으면 열지 않는다
    const none = new ExportDialog({ docName: () => '', context: () => null, notify: vi.fn(), track: vi.fn() }, parent);
    none.open();
    expect(none.isOpen).toBe(false);
  });
});
