// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_FOV, projectToScreen, type CameraState } from 'opencad-viewer3d/camera';
import {
  ANNOTATIONS_KEY,
  AnnotationLabels,
  DEFAULT_FILTER,
  LEADER_GAP_PX,
  OCCLUSION_SETTLE_MS,
  annotationCandidates,
  frameKey,
  occludedBy,
  viewDepthOf,
  annotationColor,
  dimensionText,
  estimateEm,
  gapStrip,
  fontFamilyCss,
  isLightInk,
  layoutAnnotations,
  prepareDimensions,
  prepareTexts,
  readableAngle,
  stripTints,
  type AnnotationFilter,
} from '../../src/app/annotations';
import { frameFor } from '../../src/app/overlay';
import { DEFAULT_UNITS, mmPerSceneUnit, readUnits, type UnitsDisplay } from '../../src/app/units';
import { skpToScene } from '../../src/index';
import type { SkpDimensionMeta, SkpTextMeta } from '../../src/meta';
import type { Scene3d } from 'opencad-viewer3d/types';
import { mfcOf, vffOf, type Ents, type Model, type V } from '../twowriters';

const u = (o: Partial<UnitsDisplay>): UnitsDisplay => ({ ...DEFAULT_UNITS, ...o });
const filter = (o: Partial<AnnotationFilter> = {}): AnnotationFilter => ({ ...DEFAULT_FILTER, ...o });

/** 위에서 본 평행 투영, 800 × 600 화면에서 세계 1 = 1화소: 세계 (x, y) → 화면 (400 + x, 300 − y) */
const TOP: CameraState = { target: [0, 0, 0], distance: 300 / Math.tan(DEFAULT_FOV / 2), yaw: 0, pitch: Math.PI / 2, projection: 'orthographic', fovY: DEFAULT_FOV };
const top = frameFor(TOP, 800, 600);

const text = (o: Record<string, unknown>) => ({ text: '글', leaderType: 'none', tag: '', hidden: false, node: -1, ...o });
const dim = (o: Record<string, unknown>) => ({ kind: 'linear', text: '', value: 1200, textPoint: [0, 0, 0], tag: '', hidden: false, node: -1, ...o });

describe('치수 글', () => {
  it('비었거나 <>가 있으면 잰 값을 모형 단위로 채운다', () => {
    const mm = u({ lengthUnit: 'mm', lengthPrecision: 0 });
    expect(dimensionText({ text: '', value: 1200 }, mm)).toBe('1200 mm');
    expect(dimensionText({ text: '<> (마감)', value: 1200 }, mm)).toBe('1200 mm (마감)');
    expect(dimensionText({ text: '고정 글', value: 1200 }, mm)).toBe('고정 글');
    // 553차: 빈칸만 적은 글은 글만 감춘 치수 — 잰 값으로 채우지 않고 라벨도 만들지 않는다(전에는 감춘 값이 보였다). 빈 글은 그대로 잰 값
    expect(dimensionText({ text: ' ', value: 1200 }, mm)).toBe(' ');
    expect(prepareDimensions([dim({ text: '  ' }), dim({ text: '' })], mm)).toHaveLength(1);
    expect(dimensionText({ kind: 'radial', text: '', value: 50 }, mm)).toBe('R50 mm');
    // 장면 단위가 인치면 mm로 바꿔 쓴다
    expect(dimensionText({ text: '<>', value: 10 }, u({ lengthUnit: 'cm', lengthPrecision: 1 }), 25.4)).toBe('25.4 cm');
    expect(dimensionText({ text: '', value: Number.NaN }, mm)).toBe('');
  });
});

describe('글꼴·색', () => {
  it('글꼴 이름은 깨끗이 해 앱 글꼴 앞에, 색은 0~255로', () => {
    expect(fontFamilyCss('Tahoma')).toBe('"Tahoma", var(--font)');
    expect(fontFamilyCss('a"b;}c')).toBe('"abc", var(--font)');
    expect(fontFamilyCss('')).toBe('');
    expect(annotationColor([1, 0.5, 0])).toBe('rgb(255, 128, 0)');
    expect(annotationColor(null)).toBe('');
    expect(isLightInk([1, 1, 1])).toBe(true);
    expect(isLightInk([0, 0, 0])).toBe(false);
  });

  it('어림 크기: 넓은 글자는 1em, 줄 수만큼 높이', () => {
    const [w1] = estimateEm('가나다');
    const [w2, h2] = estimateEm('abc\nd');
    expect(w1).toBe(3);
    expect(w2).toBeCloseTo(1.65, 9);
    expect(h2).toBeCloseTo(2.4, 9);
  });

  it('선 방향 글은 아래·오른쪽에서 읽힌다', () => {
    expect(readableAngle(0, 0, 10, 0)).toBe(0);
    expect(readableAngle(10, 0, 0, 0)).toBeCloseTo(0, 9);
    expect(readableAngle(0, 10, 0, 0)).toBe(-90);
    expect(readableAngle(0, 0, 0, 10)).toBe(-90);
  });
});

describe('라벨 준비', () => {
  it('화면 고정 글·지시선 글·지시선 없는 글, 빈 글은 뺀다', () => {
    const items = prepareTexts([
      text({ text: '제목', screen: [0.1, 0.2], font: { face: 'Arial', pointSize: 18, bold: true, italic: false } }),
      text({ text: '창문', point: [0, 0, 0], textPoint: [50, 0, 0], leaderType: 'view_based', color: [0, 0, 1] }),
      text({ text: '메모', point: [10, 10, 0], font: { face: '', bold: false, italic: true, worldHeight: 20 } }),
      text({ text: '   ', point: [0, 0, 0] }),
      text({ text: '자리 없음' }),
      'broken',
    ]);
    expect(items.map((i) => i.kind)).toEqual(['screen', 'text', 'text']);
    expect(items[0]!).toMatchObject({ screen: [0.1, 0.2], px: 24, bold: true, family: '"Arial", var(--font)' });
    expect(items[1]!).toMatchObject({ at: [50, 0, 0], anchor: [0, 0, 0], color: 'rgb(0, 0, 255)', px: null });
    expect(items[2]!).toMatchObject({ at: [10, 10, 0], anchor: null, worldHeight: 20, italic: true, px: 16 });
  });

  it('치수: 글 자리가 없으면 빼고, 선에 맞춘 글은 방향을 단위로', () => {
    const items = prepareDimensions([dim({}), dim({ textPoint: undefined }), dim({ alignedText: true, direction: [0, 2, 0] })], u({ lengthPrecision: 0 }), 1);
    expect(items).toHaveLength(2);
    expect(items[0]!.text).toBe('1200 mm');
    expect(items[0]!.dir).toBeNull();
    expect(items[1]!.dir).toEqual([0, 1, 0]);
  });
});

describe('거르기', () => {
  const items = [
    ...prepareTexts([
      text({ text: 'a', point: [0, 0, 0], tag: '벽' }),
      text({ text: 'b', point: [0, 0, 0], node: 5 }),
      text({ text: 'c', point: [0, 0, 0], hidden: true }),
      text({ text: 'd', point: [0, 0, 100] }),
      text({ text: 'e', screen: [0, 0] }),
    ]),
    ...prepareDimensions([dim({})]),
  ];

  it('종류·태그·노드·숨긴 형상·단면, 차례는 화면 고정 글 → 치수 → 문자', () => {
    const names = (f: AnnotationFilter): string[] => annotationCandidates(items, f).map((i) => items[i]!.text);
    expect(names(filter())).toEqual(['e', '1200 mm', 'a', 'b', 'd']);
    expect(names(filter({ texts: false }))).toEqual(['1200 mm']);
    expect(names(filter({ dimensions: false, showHidden: true }))).toEqual(['e', 'a', 'b', 'c', 'd']);
    expect(names(filter({ hiddenTags: new Set(['벽']) }))).toEqual(['e', '1200 mm', 'b', 'd']);
    const isNodeHidden = vi.fn((n: number) => n === 5);
    expect(names(filter({ isNodeHidden }))).toEqual(['e', '1200 mm', 'a', 'd']);
    // 같은 노드는 한 번만 묻는다
    expect(isNodeHidden.mock.calls.map((c) => c[0]).sort()).toEqual([-1, 5]);
    // z > 50 쪽을 잘라 낸다
    expect(names(filter({ section: { normal: [0, 0, 1], offset: 50 } }))).toEqual(['e', '1200 mm', 'a', 'b']);
    // 여러 단면: 그룹 안 단면(scope)은 그 노드 라벨만 — 노드 5의 'b'만 z > −1 쪽에서 잘린다
    const inNode5 = (n: number): boolean => n === 5;
    expect(names(filter({ sections: [{ normal: [0, 0, 1], offset: -1, scope: inNode5 }] }))).toEqual(['e', '1200 mm', 'a', 'd']);
    expect(names(filter({ sections: [{ normal: [0, 0, 1], offset: 50 }, { normal: [0, 0, 1], offset: -1, scope: inNode5 }] }))).toEqual(['e', '1200 mm', 'a']);
  });
});

describe('배치', () => {
  const place = (raw: Record<string, unknown>[], o = {}) => {
    const items = prepareTexts(raw);
    return { items, list: layoutAnnotations(items, annotationCandidates(items, filter()), top, o) };
  };

  it('세계 점을 화면에 투영하고, 화면 밖은 놓지 않는다', () => {
    const { list } = place([text({ text: 'A', point: [100, 50, 0] }), text({ text: 'B', point: [1000, 0, 0] })]);
    expect(list).toHaveLength(1);
    expect(list[0]!.x).toBeCloseTo(500, 6);
    expect(list[0]!.y).toBeCloseTo(250, 6);
    expect(list[0]!.align).toBe('center');
  });

  it('눈 뒤(원근)는 놓지 않는다', () => {
    const persp: CameraState = { target: [0, 0, 0], distance: 100, yaw: 0, pitch: 0, projection: 'perspective', fovY: DEFAULT_FOV };
    const f = frameFor(persp, 800, 600);
    const items = prepareTexts([text({ text: '앞', point: [0, 0, 0] }), text({ text: '뒤', point: [0, -200, 0] })]);
    const list = layoutAnnotations(items, annotationCandidates(items, filter()), f);
    expect(list.map((p) => items[p.item]!.text)).toEqual(['앞']);
  });

  it('지시선 글은 붙는 점의 반대쪽 옆에 둔다', () => {
    const { list } = place([
      text({ text: '오른쪽', point: [0, 0, 0], textPoint: [100, 0, 0], leaderType: 'view_based' }),
      text({ text: '왼쪽', point: [0, 100, 0], textPoint: [-100, 100, 0], leaderType: 'pushpin' }),
      text({ text: '위', point: [0, -200, 0], textPoint: [0, -150, 0], leaderType: 'view_based' }),
    ]);
    expect(list.map((p) => p.align)).toEqual(['right', 'left', 'above']);
    expect(list[0]!.x).toBeCloseTo(500 + LEADER_GAP_PX, 6);
    expect(list[1]!.x).toBeCloseTo(300 - LEADER_GAP_PX, 6);
    expect(list[2]!.y).toBeCloseTo(450 - LEADER_GAP_PX, 6);
  });

  it('화면 고정 글은 화면 비율 자리(왼쪽 위 기준)', () => {
    const { list } = place([text({ text: '제목', screen: [0.25, 0.5] })]);
    expect(list[0]).toMatchObject({ x: 200, y: 300, align: 'topLeft' });
  });

  it('세계 크기 글은 깊이에서 화소로, 너무 작으면 숨기고 크면 자른다', () => {
    const { list } = place([
      text({ text: '큰', point: [0, 0, 0], font: { face: '', bold: false, italic: false, worldHeight: 30 } }),
      text({ text: '작은', point: [100, 100, 0], font: { face: '', bold: false, italic: false, worldHeight: 1 } }),
      text({ text: '아주 큰', point: [-200, -200, 0], font: { face: '', bold: false, italic: false, worldHeight: 5000 } }),
    ], { crowd: 'off' });
    expect(list.map((p) => p.px)).toEqual([30, 512]);
  });

  it('선에 맞춘 치수 글은 화면에서 선 방향으로 돌린다', () => {
    const items = prepareDimensions([dim({ alignedText: true, direction: [0, 1, 0] }), dim({ textPoint: [0, 200, 0] })]);
    const list = layoutAnnotations(items, annotationCandidates(items, filter()), top);
    expect(list[0]!.angle).toBeCloseTo(-90, 6);
    expect(list[1]!.angle).toBe(0);
  });

  it('552차: 「위」로 둔 치수 글은 상자 아랫변이 치수선에 닿는다 — 가로·세로·비스듬한 선, 거꾸로 적은 방향도 글의 위쪽(전에는 늘 선 가운데)', () => {
    for (const direction of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [1, 1, 0], [-1, 2, 0]]) {
      const items = prepareDimensions([dim({ alignedText: true, direction }), dim({ alignedText: true, direction, textAbove: true })]);
      const [mid, up] = layoutAnnotations(items, annotationCandidates(items, filter()), top, { crowd: 'off' });
      const r = (mid!.angle * Math.PI) / 180;
      const [dx, dy] = [up!.x - mid!.x, up!.y - mid!.y];
      const high = items[0]!.em[1] * mid!.px + 2;
      expect(up!.angle).toBe(mid!.angle);
      // 선을 따라서는 그대로, 글의 위쪽(화면 위 또는 — 세로 글이면 — 왼쪽)으로 글 상자 높이의 반
      expect(dx * Math.cos(r) + dy * Math.sin(r)).toBeCloseTo(0, 6);
      expect(dx * Math.sin(r) - dy * Math.cos(r)).toBeCloseTo(high / 2, 6);
      expect(dy < -1e-6 || dx < -1e-6).toBe(true);
    }
    // 화면에 맞춘 글(정렬 안 함)은 「위」여도 그대로
    const flat = prepareDimensions([dim({ textAbove: true, direction: [1, 0, 0] })]);
    expect(flat[0]!.above).toBeUndefined();
  });

  it('553차: 「바깥」 글은 잰 것에서 먼 쪽 — 화면에서 그쪽이 글의 위면 위, 아래면 아래, 세로면 왼쪽·오른쪽(거꾸로 적은 방향도, 뒤에서 봐도)', () => {
    const under = frameFor({ ...TOP, pitch: -Math.PI / 2 }, 800, 600);
    for (const f of [top, under])
      for (const [direction, textOut] of [[[1, 0, 0], [0, 1, 0]], [[-1, 0, 0], [0, 1, 0]], [[1, 0, 0], [0, -1, 0]], [[0, 1, 0], [1, 0, 0]], [[0, 1, 0], [-1, 0, 0]], [[1, 1, 0], [1, -1, 0]]] as V[][]) {
        const items = prepareDimensions([dim({ alignedText: true, direction }), dim({ alignedText: true, direction, textOut })]);
        const [mid, out] = layoutAnnotations(items, annotationCandidates(items, filter()), f, { crowd: 'off' });
        const at = projectToScreen(f, [0, 0, 0])!;
        const to = projectToScreen(f, textOut!)!;
        const l = Math.hypot(to[0] - at[0], to[1] - at[1]);
        const high = items[0]!.em[1] * mid!.px + 2;
        // 띄움 쪽 화면 방향으로 글 상자 높이의 반(선을 따라서는 그대로), 글은 선을 끊지 않는다.
        // 554차: 글의 아래쪽(글 머리가 선을 봄)으로 놓이면 글 크기의 0.2배 더 — 전에는 글자 머리가 선에 닿았다
        const r = (mid!.angle * Math.PI) / 180;
        const below = ((to[0] - at[0]) * Math.sin(r) - (to[1] - at[1]) * Math.cos(r)) / l < -1e-6;
        const far = high / 2 + (below ? 0.2 * mid!.px : 0);
        expect(out!.x - mid!.x).toBeCloseTo(((to[0] - at[0]) / l) * far, 4);
        expect(out!.y - mid!.y).toBeCloseTo(((to[1] - at[1]) / l) * far, 4);
        expect([mid!.gap === undefined, out!.gap]).toEqual([false, undefined]);
      }
  });

  it('553차: 치수선 위에 놓인 글은 글 자리에서 선을 끊는다 — 맞춘 글은 글 길이만큼, 화면에 맞춘 글은 선이 글 상자를 지나는 만큼, 끝 표시는 남긴다', () => {
    const one = (o: Record<string, unknown>, f = top) => {
      const items = prepareDimensions([dim(o)]);
      return { it: items[0]!, p: layoutAnnotations(items, annotationCandidates(items, filter()), f)[0]! };
    };
    const size = ({ it, p }: ReturnType<typeof one>): [number, number] => [it.em[0] * p.px + 4, it.em[1] * p.px + 2];
    // 맞춘 글: 글 폭 + 앞뒤 2화소, 라벨과 함께 도니 각도 0
    const flat = one({ alignedText: true, direction: [0, 1, 0], value: 400 });
    expect(flat.p.gap!.w).toBeCloseTo(size(flat)[0] + 4, 6);
    expect(flat.p.gap!.angle).toBeCloseTo(0, 6);
    // 화면에 맞춘 글: 가로 선은 글 폭, 세로 선은 글 높이, 45° 선은 높이 × √2
    expect(one({ direction: [1, 0, 0], value: 400 }).p.gap!.w).toBeCloseTo(size(flat)[0] + 4, 6);
    const tall = one({ direction: [0, 1, 0], value: 400 });
    expect(tall.p.gap).toMatchObject({ x: 0, y: 0 });
    expect(tall.p.gap!.w).toBeCloseTo(size(tall)[1] + 4, 6);
    expect(Math.abs(tall.p.gap!.angle)).toBeCloseTo(90, 6);
    const bent = one({ direction: [1, 1, 0], value: 400 });
    expect(bent.p.gap!.w).toBeCloseTo(size(bent)[1] * Math.SQRT2 + 4, 6);
    expect(bent.p.gap!.angle).toBeCloseTo(-45, 6);
    // 짧은 선: 양 끝 10화소(끝 표시 자리)는 남긴다. 그보다 짧으면 끊지 않는다. 눈 쪽을 향한 선·방향 없는 치수도
    expect(one({ direction: [1, 0, 0], value: 30 }).p.gap!.w).toBeCloseTo(10, 6);
    for (const o of [{ direction: [1, 0, 0], value: 20 }, { direction: [0, 0, 1], value: 400 }, { value: 400 }, { alignedText: true, direction: [1, 0, 0], textAbove: true, value: 400 }]) expect(one(o).p.gap).toBeUndefined();
  });

  it('553차: 반지름·지름 — 글이 선 위면 끊고(남은 길이까지만), 선 끝이면 끝 너머에 둔다(맞춘 글은 선 방향, 화면에 맞춘 글은 옆)', () => {
    const items = prepareDimensions([
      dim({ kind: 'diameter', direction: [1, 0, 0], value: 200, lineSpan: [150, 14] }),
      dim({ kind: 'radial', direction: [1, 0, 0], value: 100, lineSpan: [100, 0], textPoint: [0, 100, 0] }),
      dim({ kind: 'radial', direction: [-1, 0, 0], value: 100, lineSpan: [100, 0], textPoint: [0, -100, 0] }),
      dim({ kind: 'radial', direction: [0, 1, 0], value: 100, lineSpan: [100, 0], textPoint: [200, 0, 0], alignedText: true, textAbove: true }),
      dim({ kind: 'radial', direction: [1, 0, 0], value: 100, textPoint: [-200, 0, 0] }),
    ]);
    const list = layoutAnnotations(items, annotationCandidates(items, filter()), top);
    const w = items[0]!.em[0] * list[0]!.px + 4;
    // 앞으로 14화소 남은 선: 4화소까지만(끝 표시 10화소를 남김), 뒤는 글 끝 + 2화소
    expect(list[0]!.gap!.w).toBeCloseTo(4 + w / 2 + 2, 6);
    expect(list[0]!.gap!.x).toBeCloseTo((4 - w / 2 - 2) / 2, 6);
    expect(list.map((p) => [p.align, !!p.gap])).toEqual([['center', true], ['right', false], ['left', false], ['center', false], ['center', false]]);
    expect(list[1]!.x).toBeCloseTo(400 + LEADER_GAP_PX, 6);
    expect(list[2]!.x).toBeCloseTo(400 - LEADER_GAP_PX, 6);
    // 맞춘 글: 위(+y)로 뻗은 선 끝에서 글 폭의 반 + 띄움만큼 더 위, 옆으로는 그대로(「위」 자리는 선 끝에 쓰지 않는다)
    const w3 = items[3]!.em[0] * list[3]!.px + 4;
    expect(list[3]!.x).toBeCloseTo(600, 6);
    expect(list[3]!.y).toBeCloseTo(300 - w3 / 2 - LEADER_GAP_PX, 6);
  });

  it('553차: 라벨 요소 — 끊는 토막은 is-cut과 CSS 변수로, 다시 배치해 없어지면 is-cut을 뗀다. 바탕 색은 층의 --anno-bg', () => {
    const labels = document.createElement('div');
    const l = new AnnotationLabels({ labels, set: () => undefined, invalidate: () => undefined } as never);
    l.setData([], [dim({ direction: [1, 0, 0], value: 400 })], 'mm');
    l.setGround('#212830');
    l.paint(top);
    const el = labels.querySelector<HTMLElement>('.anno-label')!;
    expect(el.classList.contains('is-cut')).toBe(true);
    expect(parseFloat(el.style.getPropertyValue('--cut'))).toBeCloseTo(l.placements[0]!.gap!.w, 0);
    expect(el.style.getPropertyValue('--cut-at')).toBe('translate(0px, 0px)');
    expect(l.el.style.getPropertyValue('--anno-bg')).toBe('#212830');
    l.setData([], [dim({ direction: [1, 0, 0], value: 5 })], 'mm');
    l.setGround('');
    l.paint(top);
    expect(el.classList.contains('is-cut')).toBe(false);
    expect(l.el.style.getPropertyValue('--anno-bg')).toBe('');
    l.dispose();
  });

  /** 화면 그림 조각(칠하기 함수가 화소마다 색을 준다) */
  const pixels = (x0: number, y0: number, width: number, height: number, at: (x: number, y: number) => number[]) => {
    const data = new Uint8ClampedArray(4 * width * height);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set(at(x + x0, y + y0), 4 * (y * width + x));
    return { data, x0, y0, width, height };
  };

  it('554차: 끊는 토막은 선 바로 옆 그림의 색 — 선 자체와 옆을 지나는 가는 선은 섞이지 않고, 색이 바뀌는 자리는 선 방향 차례로', () => {
    // 왼쪽 절반 벽(빨강), 오른쪽 절반 하늘(파랑). y = 50에 검은 치수선, x = 30에 검은 모서리
    const px = pixels(0, 0, 100, 100, (x, y) => (Math.abs(y - 50) <= 1 || x === 30 ? [0, 0, 0, 255] : x < 50 ? [150, 70, 60, 255] : [170, 200, 240, 255]));
    const [t] = stripTints(px, [{ x: 50, y: 50, w: 60, angle: 0 }]);
    expect(t).toHaveLength(5);
    expect([t![0], t![1], t![3], t![4]]).toEqual(['rgb(150, 70, 60)', 'rgb(150, 70, 60)', 'rgb(170, 200, 240)', 'rgb(170, 200, 240)']);
    // 세로 선(90°): 같은 그림을 돌려 읽어도 선 옆의 색
    const tall = pixels(20, 10, 60, 90, (x) => (Math.abs(x - 50) <= 1 ? [0, 0, 0, 255] : [90, 130, 80, 255]));
    expect(stripTints(tall, [{ x: 50, y: 50, w: 40, angle: 90 }, { x: 50, y: 50, w: 40, angle: -90 }])).toEqual([Array(5).fill('rgb(90, 130, 80)'), Array(5).fill('rgb(90, 130, 80)')]);
    // 그림 밖·읽지 못한(빈) 그림은 고르지 않는다. 투명 배경 저장은 비치는 만큼 그대로
    expect(stripTints(tall, [{ x: 500, y: 50, w: 40, angle: 0 }])).toEqual([null]);
    const blank = pixels(0, 0, 60, 60, () => [0, 0, 0, 0]);
    expect(stripTints(blank, [{ x: 30, y: 30, w: 20, angle: 0 }])).toEqual([null]);
    expect(stripTints(blank, [{ x: 30, y: 30, w: 20, angle: 0 }], true)).toEqual([Array(5).fill('rgba(0, 0, 0, 0)')]);
  });

  it('554차: 토막의 화면 자리 — 라벨과 함께 돈다', () => {
    const p = { item: 0, x: 100, y: 200, align: 'center' as const, angle: 90, px: 12, box: { x: 0, y: 0, w: 1, h: 1 }, crowded: false };
    const s = gapStrip(p, { x: 10, y: 0, w: 30, angle: -30 });
    expect([s.x, s.y, s.w, s.angle].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([100, 210, 30, 60]);
  });

  it('554차: 카메라가 멈추면 3D 그림을 한 번 다시 그려 토막 색을 고르고, 카메라·바탕·강조가 바뀔 때만 다시 고른다', () => {
    vi.useFakeTimers();
    const wall = [150, 70, 60, 255];
    const get = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({
      drawImage: () => undefined,
      getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: pixels(0, 0, w, h, () => wall).data }),
    })) as never);
    try {
      const labels = document.createElement('div');
      const l = new AnnotationLabels({ labels, set: () => undefined, invalidate: () => undefined } as never);
      const textures = { count: 0, ready: 0, failed: 0, missing: 0 };
      const view = { canvas: document.createElement('canvas'), renderNow: vi.fn(), stats: { textures } };
      l.setOcclusion(() => false);
      l.setPicture(view);
      l.setData([], [dim({ direction: [1, 0, 0], value: 400 })], 'mm');
      l.setGround('#ffffff');
      const band = (): string => labels.querySelector<HTMLElement>('.anno-label')!.style.getPropertyValue('--cut-bg');
      const settle = (f = top): void => {
        l.paint(f);
        vi.advanceTimersByTime(OCCLUSION_SETTLE_MS + 1);
        l.paint(f);
      };
      l.paint(top);
      expect([band(), view.renderNow.mock.calls.length], '움직이는 동안은 바탕 색').toEqual(['', 0]);
      settle();
      expect(band()).toContain('rgb(150, 70, 60)');
      expect(l.placements[0]!.gap!.tint).toHaveLength(5);
      l.paint(top);
      l.paint(top);
      expect(view.renderNow, '멈춘 채 다시 그려도 한 번').toHaveBeenCalledTimes(1);
      // 고른 것 강조·빛이 바뀌면(retint) 다시, 옮긴 카메라는 멈춘 뒤 다시
      wall[0] = 40;
      l.retint();
      l.paint(top);
      expect(band()).toContain('rgb(40, 70, 60)');
      settle(frameFor({ ...TOP, target: [5, 0, 0] }, 800, 600));
      expect(view.renderNow).toHaveBeenCalledTimes(3);
      // 무늬를 푸는 중이면 다 풀릴 때까지 다시 고르고, 끝없이 되풀이하지 않는다
      Object.assign(textures, { count: 2, ready: 1 });
      l.retint();
      const n = view.renderNow.mock.calls.length;
      for (let i = 0; i < 40; i++) settle(frameFor({ ...TOP, target: [5, 0, 0] }, 800, 600));
      expect(view.renderNow.mock.calls.length - n).toBeGreaterThan(1);
      expect(view.renderNow.mock.calls.length - n).toBeLessThan(30);
      // 끊는 글이 없으면 다시 그리지 않는다
      l.setData([], [dim({ direction: [1, 0, 0], value: 5 })], 'mm');
      const m = view.renderNow.mock.calls.length;
      settle();
      expect(view.renderNow).toHaveBeenCalledTimes(m);
      l.dispose();
    } finally {
      get.mockRestore();
      vi.useRealTimers();
    }
  });

  it('겹치면 먼저 놓인 것을 남긴다(숨김·흐림·끔), 한도에서 멈춘다', () => {
    const raw = [text({ text: '첫째', point: [0, 0, 0] }), text({ text: '둘째', point: [2, 1, 0] }), text({ text: '멀리', point: [200, 200, 0] })];
    expect(place(raw).list.map((p) => p.item)).toEqual([0, 2]);
    const fade = place(raw, { crowd: 'fade' }).list;
    expect(fade.map((p) => [p.item, p.crowded])).toEqual([
      [0, false],
      [1, true],
      [2, false],
    ]);
    expect(place(raw, { crowd: 'off' }).list).toHaveLength(3);
    expect(place(raw, { crowd: 'off', limit: 2 }).list).toHaveLength(2);
  });

  it('겹친 후보가 아주 많아도 한 번 놓은 자리만 남는다', () => {
    const many = Array.from({ length: 20000 }, (_, i) => text({ text: `겹친 글 ${i}`, point: [(i % 3) * 0.5, 0, 0] }));
    expect(place(many).list).toHaveLength(1);
  });

  it('상자는 화면 가장자리 안에 둔다', () => {
    const { list } = place([text({ text: '가장자리 글', point: [399, 0, 0] })]);
    const b = list[0]!.box;
    expect(b.x + b.w).toBeLessThanOrEqual(800 - 2 + 1e-9);
    expect(list[0]!.x).toBeLessThan(799);
  });
});

describe('AnnotationLabels(DOM)', () => {
  const host = () => {
    const labels = document.createElement('div');
    return { labels, set: vi.fn(), invalidate: vi.fn() };
  };

  it('덧그림 층에 두고, 라벨 요소를 다시 쓰며, 닫으면 뺀다', () => {
    const h = host();
    const a = new AnnotationLabels(h);
    expect(h.set).toHaveBeenCalledWith(ANNOTATIONS_KEY, a.painter);
    a.setData(
      [text({ text: '창문', point: [100, 0, 0], color: [1, 1, 1], font: { face: 'Tahoma', pointSize: 9, bold: true, italic: true } })],
      [dim({ text: '<>', value: 1500, textPoint: [0, 100, 0] })],
      'mm',
      u({ lengthPrecision: 0 }),
    );
    expect(h.invalidate).toHaveBeenCalled();
    a.painter(top);
    const els = [...a.el.children] as HTMLDivElement[];
    expect(els).toHaveLength(2);
    // 치수가 먼저(우선순위)
    expect(els[0]!.textContent).toBe('1500 mm');
    expect(els[0]!.className).toBe('anno-label anno-dim');
    expect(els[1]!.textContent).toBe('창문');
    expect(els[1]!.className).toBe('anno-label anno-text is-light');
    expect(els[1]!.style.fontSize).toBe('12px');
    expect(els[1]!.style.fontWeight).toBe('700');
    expect(els[1]!.style.fontStyle).toBe('italic');
    expect(els[1]!.style.transform).toBe('translate(500px, 300px) translate(-50%, -50%)');
    expect(els[0]!.style.pointerEvents).toBe('none');
    // 글을 끄면 남는 요소는 숨기고, 다시 켜면 같은 요소를 쓴다
    a.setFilter({ texts: false });
    a.paint(top);
    expect(a.el.children).toHaveLength(2);
    expect(els[1]!.style.display).toBe('none');
    a.setFilter({ texts: true });
    a.paint(top);
    expect(a.el.children[1]).toBe(els[1]);
    expect(els[1]!.style.display).toBe('');
    expect(a.placements).toHaveLength(2);
    expect(h.labels.contains(a.el)).toBe(true);
    a.dispose();
    expect(h.set).toHaveBeenLastCalledWith(ANNOTATIONS_KEY, null);
    expect(h.labels.contains(a.el)).toBe(false);
  });

  it('라벨이 아주 많아도 한도까지만 요소를 만든다', () => {
    const h = host();
    const a = new AnnotationLabels(h, { crowd: 'off', limit: 50 });
    a.setData(
      Array.from({ length: 2000 }, (_, i) => text({ text: `글 ${i}`, point: [(i % 40) * 10 - 200, Math.floor(i / 40) * 5 - 150, 0] })),
      [],
      'mm',
    );
    a.paint(top);
    expect(a.size).toBe(2000);
    expect(a.el.children).toHaveLength(50);
  });

  it('형상 가림: 카메라가 멈추면 판정해 가린 라벨을 숨기고, 보기 상태가 바뀌면 다시 판정한다', () => {
    vi.useFakeTimers();
    try {
      const h = host();
      const a = new AnnotationLabels(h);
      a.setData([text({ text: '앞', point: [100, 0, 0] }), text({ text: '뒤', point: [-100, 0, 0] }), text({ text: '화면', screen: [0.1, 0.1] })], [], 'mm');
      // 왼쪽(x < 400 화소) 글만 가린다고 판정
      const test = vi.fn((_p: readonly number[], x: number) => x < 400);
      a.setOcclusion(test);
      a.paint(top);
      // 멈추기 전에는 모두 보인다
      expect(a.placements.length).toBe(3);
      vi.advanceTimersByTime(OCCLUSION_SETTLE_MS + 5);
      // 화면 고정 글은 판정하지 않는다
      expect(test).toHaveBeenCalledTimes(2);
      expect(a.occludedCount).toBe(1);
      a.paint(top);
      expect(a.placements.map((p) => (a.el.children[a.placements.indexOf(p)] as HTMLElement).textContent).sort()).toEqual(['앞', '화면']);
      // 같은 카메라로 다시 그려도 다시 판정하지 않는다
      a.paint(top);
      vi.advanceTimersByTime(OCCLUSION_SETTLE_MS + 5);
      expect(test).toHaveBeenCalledTimes(2);
      // 태그 숨김 등 보기 상태가 바뀌면 지우고 다시 판정
      a.setFilter({ texts: true });
      expect(a.occludedCount).toBe(0);
      a.paint(top);
      vi.advanceTimersByTime(OCCLUSION_SETTLE_MS + 5);
      expect(test).toHaveBeenCalledTimes(4);
      // 끄면 가리지 않는다
      a.setOcclusion(null);
      a.paint(top);
      expect(a.placements.length).toBe(3);
      a.dispose();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('가림 셈', () => {
  it('시선 방향 깊이로 고른 점이 기준점보다 앞이면 가렸다(깊이 0.5 % 또는 주어진 거리 안은 같은 면)', () => {
    // 위에서 본 평행 투영: 눈은 +z 쪽, 깊이는 z가 작을수록 크다
    const dTop = viewDepthOf(top, [0, 0, 0]);
    expect(viewDepthOf(top, [0, 0, -10])).toBeCloseTo(dTop + 10);
    expect(occludedBy(top, [0, 0, -10], [0, 0, 0])).toBe(true);
    expect(occludedBy(top, [0, 0, 0], [0, 0, -10])).toBe(false);
    // 같은 면 위의 점(아주 조금 앞)
    expect(occludedBy(top, [0, 0, -10], [0, 0, -9.999])).toBe(false);
    expect(occludedBy(top, [0, 0, -10], [0, 0, -5], 6)).toBe(false);
    expect(frameKey(top)).toBe(frameKey(frameFor(TOP, 800, 600)));
    expect(frameKey(top)).not.toBe(frameKey(frameFor({ ...TOP, yaw: 0.1 }, 800, 600)));
  });
});

/** 552차: 치수·문자·보조선 값을 손셈과 — 같은 명세를 두 꼴로 적은 그룹을 그대로, 축마다 다른 배율 + 거울(−2, 3, 0.5) + 옮김(100)으로 놓는다 */
describe.each([['2021+', vffOf], ['2020 이하', mfcOf]] as const)('552차 %s: 치수·문자·보조선의 값', (_form, write) => {
  const Z: V = [0, 0, 1];
  const X: V = [1, 0, 0];
  const N = 24;
  const ring: V[] = Array.from({ length: N }, (_, i) => [10 * Math.cos((2 * Math.PI * i) / N), 10 * Math.sin((2 * Math.PI * i) / N), 0]);
  const ents: Ents = {
    pts: ring,
    faces: [{ loops: [ring.map((_, i) => i)] }],
    edge: () => ({ arc: 0 }),
    arcs: [{ center: [0, 0, 0], normal: Z, xaxis: [10, 0, 0], start: 0, end: 2 * Math.PI }],
    dims: [
      { start: [0, 0, 0], end: [30, 40, 0], normal: Z, xaxis: X, alignment: 0, offset: 10, aligned: true, textPos: 0 },
      { start: [0, 0, 0], end: [30, 40, 0], normal: Z, xaxis: X, alignment: 1, offset: 60, text: '폭 <> (안쪽)', aligned: true, textPos: 1 },
      { start: [0, 0, 0], end: [30, 40, 0], normal: Z, xaxis: X, alignment: 2, offset: -5, text: '<>/<>', aligned: false, textPos: 0 },
      { start: [5, 5, 5], end: [5, 5, 12.5], normal: X, xaxis: Z, alignment: 0, offset: 0, text: '직접 적음', aligned: true, textPos: 3 },
    ],
    radials: [{ edge: [0, 1], angle: Math.PI / 2, leader: 1.5 }, { edge: [0, 1], angle: 0, leader: 0.4, diameter: true }],
    texts: [{ text: '글', at: [1, 2, 3], leader: [4, 5, 6], type: 1 }],
    guides: [{ point: [3, 0, 0], dir: [0, 1, 0], range: [2, 6] }],
    guidePoints: [{ point: [8, 9, 1] }],
  };
  const units = (unit: number, format: number, precision: number): NonNullable<Model['options']> => [['UnitsOptions', [['LengthUnit', { i32: unit }], ['LengthFormat', { i32: format }], ['LengthPrecision', { i32: precision }], ['SuppressUnitsDisplay', false]]]];
  const read = (m: number[], options: NonNullable<Model['options']>): Scene3d => skpToScene(write({ layers: [{ name: 'Layer0' }], defs: [{ name: '정의', kind: 'group', ents }], root: { insts: [{ kind: 'group', def: 0, m, name: 'G' }] }, options }), { outline: true, extras: true });
  const SAME = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1];
  const BENT = [-2, 0, 0, 0, 3, 0, 0, 0, 0.5, 100, 0, 0, 1];

  it.each([
    ['그대로', SAME, (p: V): V => p, [50, 30, 40, 7.5, 10, 20]],
    ['늘리고 거울', BENT, ([x, y, z]: V): V => [100 - 2 * x, 3 * y, z / 2], [Math.hypot(60, 120), 60, 120, 3.75, 30, 40]],
  ] as const)('%s: 잰 값과 글 자리·지시선·보조선·보조점', (_name, m, at, values) => {
    const s = read([...m], units(0, 0, 2));
    const k = mmPerSceneUnit(s.units) / 25.4;
    const near = (got: readonly number[], want: readonly number[]): void => got.forEach((x, i) => expect(x * k).toBeCloseTo(want[i]!, 4));
    const meta = s.meta as { dimensions: SkpDimensionMeta[]; texts: SkpTextMeta[] };
    near(meta.dimensions.map((d) => d.value), values);
    // 글 자리: 치수선 가운데(잰 두 점 가운데 + 띄움) · 반지름·지름은 지시선 끝(반지름 배)
    const text: V[] = [[7, 26, 0], [15, 60, 0], [5, 20, 0], [5, 5, 8.75], [0, 15, 0], [4, 0, 0]];
    meta.dimensions.forEach((d, i) => near(d.textPoint, at(text[i]!)));
    near(meta.texts[0]!.point!, at([1, 2, 3]));
    near(meta.texts[0]!.textPoint!, at([5, 7, 9]));
    // 「위」는 치수선에 맞춘 글만(셋째는 화면에 맞춘 글). 넷째는 「바깥」인데 띄움이 0이라 바깥쪽이 없어 「위」와 같게(553차)
    expect(meta.dimensions.map((d) => d.textAbove === true)).toEqual([true, false, false, true, false, false]);
    // 553차: 글 자리에서 치수선이 뒤·앞으로 뻗는 길이 — 글이 호 밖(1.5배)이면 앞이 0, 지름 안(0.4배)이면 앞뒤
    const [R, D] = [values[4], values[5] / 2];
    near(meta.dimensions[4]!.lineSpan!, [1.5 * R, 0]);
    near(meta.dimensions[5]!.lineSpan!, [1.4 * D, 0.6 * D]);
    const world = (l: { positions: Float32Array; origin?: readonly number[] | null }): number[] => Array.from(l.positions, (x, i) => x + (l.origin?.[i % 3] ?? 0));
    near(world(s.lines.find((l) => l.id.startsWith('skp-guides-'))!), [...at([3, 2, 0]), ...at([3, 6, 0])]);
    near(world(s.points!.find((p) => p.id.startsWith('skp-guide-points-'))! as never), at([8, 9, 1]));
  });

  it('553차: 「바깥」의 방향은 잰 두 점에서 치수선 쪽(띄움의 부호·거울을 따른다). 화면에 맞춘 글과 「위」에는 없다', () => {
    const line = (offset: number, o: object = {}): NonNullable<Ents['dims']>[number] => ({ start: [0, 0, 0], end: [30, 0, 0], normal: Z, xaxis: X, alignment: 0, offset, aligned: true, textPos: 3, ...o });
    const dims = [line(10), line(-10), line(10, { aligned: false }), line(10, { textPos: 0 })];
    const out = (m: number[]): unknown[] => {
      const s = skpToScene(write({ layers: [{ name: 'Layer0' }], defs: [{ name: '정의', kind: 'group', ents: { ...ents, dims, radials: [] } }], root: { insts: [{ kind: 'group', def: 0, m, name: 'G' }] } }), { outline: true });
      return (s.meta as { dimensions: SkpDimensionMeta[] }).dimensions.map((d) => [d.textOut?.map((x) => Math.round(x * 1e6) / 1e6 + 0) ?? null, d.textAbove === true]);
    };
    expect(out(SAME)).toEqual([[[0, 1, 0], false], [[0, -1, 0], false], [null, false], [null, true]]);
    expect(out([1, 0, 0, 0, -2, 0, 0, 0, 1, 0, 0, 0, 1])).toEqual([[[0, -1, 0], false], [[0, 1, 0], false], [null, false], [null, true]]);
  });

  it.each([
    ['mm 0자리', units(2, 0, 0), ['1270 mm', '폭 762 mm (안쪽)', '1016 mm/1016 mm', '직접 적음', 'R254 mm', 'DIA 508 mm']],
    ['cm 2자리', units(3, 0, 2), ['127.00 cm', '폭 76.20 cm (안쪽)', '101.60 cm/101.60 cm', '직접 적음', 'R25.40 cm', 'DIA 50.80 cm']],
    ['건축 1/16', units(0, 1, 4), [`4' 2"`, `폭 2' 6" (안쪽)`, `3' 4"/3' 4"`, '직접 적음', 'R10"', `DIA 1' 8"`]],
    ['분수 1/8', units(0, 3, 3), ['50"', '폭 30" (안쪽)', '40"/40"', '직접 적음', 'R10"', 'DIA 20"']],
  ] as const)('치수 글 — %s', (_name, options, want) => {
    const s = read(SAME, options);
    const meta = s.meta as { dimensions: SkpDimensionMeta[]; units?: unknown; lengthUnit?: string };
    expect(prepareDimensions(meta.dimensions, readUnits(meta.units, meta.lengthUnit), mmPerSceneUnit(s.units)).map((i) => i.text)).toEqual(want);
  });
});
