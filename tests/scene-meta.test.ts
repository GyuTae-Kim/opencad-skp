import { describe, expect, it } from 'vitest';
import type { SkpCamera, SkpEntities, SkpModel, SkpPage } from '../src/model';
import { AttrPool, attrValueMeta, cameraMeta, pagesMeta, styleFor, unitsFor } from '../src/scene-meta';
import { DEFAULT_UNITS } from '../src/app/units';
import { edgesFrom, facesFrom } from '../src/entities';
import { skpToScene } from '../src/index';
import { mfcOf, vffOf, type Cam, type Model } from './twowriters';

/** 소수 한 자리 mm 모형 */
const MM1 = { ...DEFAULT_UNITS, lengthPrecision: 1 };

const ents = (): SkpEntities => ({ points: new Float64Array(), faces: facesFrom([]), edges: edgesFrom([]), instances: [] });

function model(o: Partial<SkpModel> = {}): SkpModel {
  return {
    materials: new Map(),
    layers: new Map([[1, 'Layer0']]),
    defaultLayer: 1,
    definitions: new Map(),
    root: ents(),
    counts: { vertices: 0, edges: 0, faces: 0, instances: 0 },
    warnings: [],
    ...o,
  };
}

const page = (o: Partial<SkpPage>): SkpPage => ({ name: '장면', description: '', flags: 0, hiddenIds: [], hiddenTags: [], sectionIds: [], ...o });

describe('단위', () => {
  it('길이 단위 코드 → 장면 단위·배율·표시 글(야드는 인치 장면)', () => {
    expect(unitsFor(0)).toEqual({ units: 'inch', scale: 1, label: 'inch' });
    expect(unitsFor(1)).toEqual({ units: 'inch', scale: 1, label: 'ft' });
    expect(unitsFor(2)).toEqual({ units: 'mm', scale: 25.4, label: 'mm' });
    expect(unitsFor(3)).toEqual({ units: 'mm', scale: 25.4, label: 'cm' });
    expect(unitsFor(4)).toEqual({ units: 'm', scale: 0.0254, label: 'm' });
    expect(unitsFor(5)).toEqual({ units: 'inch', scale: 1, label: 'yd' });
    expect(unitsFor(undefined).label).toBe('inch');
    expect(unitsFor(9).label).toBe('inch');
  });
});

describe('카메라', () => {
  const persp: SkpCamera = { eye: [120, -150, 90], target: [20, 15, 10], up: [0, 0, 1], perspective: true, fov: 40, height: 99, twoPoint: false };
  it('원근: 위치는 × 배율, 시야각(도)은 그대로, 평행 높이는 버린다', () => {
    const c = cameraMeta(persp, 25.4)!;
    expect(c.eye).toEqual([120 * 25.4, -150 * 25.4, 90 * 25.4]);
    expect(c.target).toEqual([20 * 25.4, 15 * 25.4, 10 * 25.4]);
    expect(c.up).toEqual([0, 0, 1]);
    expect(c.perspective).toBe(true);
    expect(c.fovY).toBe(40);
    expect(c.height).toBeUndefined();
    expect(c.twoPoint).toBeUndefined();
  });
  it('평행: 화면 높이 × 배율, 종횡비·2점 투시', () => {
    const c = cameraMeta({ ...persp, perspective: false, height: 80, aspect: 1.5, twoPoint: true }, 0.0254)!;
    expect(c.perspective).toBe(false);
    expect(c.fovY).toBeUndefined();
    expect(c.height).toBeCloseTo(80 * 0.0254, 12);
    expect(c.aspect).toBe(1.5);
    expect(c.twoPoint).toBe(true);
  });
  it('554차: 종횡비를 고정한 원근 카메라의 시야각은 가로 — 세로로 바꿔 적는다(고정하지 않았거나 평행이면 그대로)', () => {
    const c = cameraMeta({ ...persp, fov: 60, aspect: 2.35 }, 1)!;
    expect(c.aspect).toBe(2.35);
    expect(Math.tan((c.fovY! * Math.PI) / 360) * 2.35).toBeCloseTo(Math.tan(Math.PI / 6), 12);
    expect(c.fovY).toBeCloseTo(27.606, 3);
    // 정사각은 가로 = 세로, 세로로 긴 틀은 세로가 더 넓다
    expect(cameraMeta({ ...persp, aspect: 1 }, 1)!.fovY).toBeCloseTo(40, 12);
    expect(cameraMeta({ ...persp, aspect: 0.5 }, 1)!.fovY).toBeGreaterThan(70);
    // 0·못 쓰는 종횡비는 고정하지 않은 것
    for (const aspect of [0, NaN, -1]) expect(cameraMeta({ ...persp, aspect }, 1)!.fovY).toBe(40);
  });
  it('554차: 두 꼴(2021 이후·2020 이하) 모두 — 고정 종횡비 장면은 가로 60°가 세로 27.6°로, 고정하지 않은 장면은 세로 그대로', () => {
    const c = (o: Partial<Cam>): Cam => ({ eye: [0, -200, 40], target: [0, 0, 40], up: [0, 0, 1], perspective: true, fov: 60, ...o });
    const m: Model = {
      root: { pts: [[0, 0, 0], [10, 0, 0], [10, 10, 0]], faces: [{ loops: [[0, 1, 2]] }] },
      camera: c({}),
      pages: [{ name: '보통', camera: c({}) }, { name: '넓은 화면', camera: c({ aspect: 2.35 }) }],
    };
    for (const bytes of [vffOf(m), mfcOf(m)]) {
      const pages = (skpToScene(bytes).meta as { pages: { camera: { fovY: number; aspect?: number } }[] }).pages;
      expect(pages.map((p) => [Math.round(p.camera.fovY * 1000) / 1000, p.camera.aspect])).toEqual([[60, undefined], [27.606, 2.35]]);
    }
  });
  it('눈 = 목표이거나 비유한이면 없다', () => {
    expect(cameraMeta({ ...persp, eye: [1, 2, 3], target: [1, 2, 3] }, 1)).toBeUndefined();
    expect(cameraMeta({ ...persp, eye: [NaN, 0, 0] }, 1)).toBeUndefined();
    expect(cameraMeta(undefined, 1)).toBeUndefined();
  });
});

describe('장면(페이지)', () => {
  const tags = [
    { id: 1, name: 'Layer0', visible: true, sceneHidden: false },
    { id: 17, name: 'Walls', visible: true, sceneHidden: false },
    { id: 19, name: 'Roof', visible: true, sceneHidden: false },
  ];
  const cam: SkpCamera = { eye: [0, -10, 5], target: [0, 0, 0], up: [0, 0, 1], perspective: true, fov: 35, twoPoint: false };

  it('use 깃발이 켜진 칸만 적는다: 카메라·숨긴 태그·단면·숨긴 개체(노드)', () => {
    const m = model({
      tags,
      pages: [
        page({ name: 'All', description: '설명', flags: 0x0ff1, camera: cam, hiddenTags: [1, 2], sectionIds: [500, 999], hiddenIds: [11, 404] }),
        page({ name: '카메라 없음', flags: 0x002 | 0x020, camera: cam, hiddenTags: [] }),
      ],
      activePage: 1,
    });
    const { pages, activePage } = pagesMeta(m, 2, { nodePids: [11, 12, 11, undefined], sectionPids: [undefined, 500, 500] });
    expect(activePage).toBe(1);
    expect(pages[0]!.name).toBe('All');
    expect(pages[0]!.description).toBe('설명');
    expect(pages[0]!.camera!.eye).toEqual([0, -20, 10]);
    expect(pages[0]!.hiddenTags).toEqual(['Walls', 'Roof']);
    // 단면 번호 하나 = 그 단면이 든 정의의 모든 배치, 못 찾은 번호는 버린다
    expect(pages[0]!.sectionPlanes).toEqual([1, 2]);
    // 정의 안 인스턴스 하나를 숨기면 그 정의가 놓인 모든 자리의 노드
    expect(pages[0]!.hiddenNodes).toEqual([0, 2]);
    expect(pages[1]!.camera).toBeUndefined();
    expect(pages[1]!.hiddenTags).toEqual([]);
    expect(pages[1]!.hiddenNodes).toBeUndefined();
    expect(pages[1]!.sectionPlanes).toBeUndefined();
    expect(pages[1]!.description).toBeUndefined();
  });

  it('나무가 없으면 숨긴 개체를 노드로 바꾸지 않는다, 활성 장면이 범위 밖이면 없다', () => {
    const m = model({ pages: [page({ flags: 0x100, hiddenIds: [5] })], activePage: 3 });
    const r = pagesMeta(m, 1);
    expect(r.pages[0]!.hiddenNodes).toBeUndefined();
    expect(r.activePage).toBeUndefined();
    expect(pagesMeta(model(), 1).pages).toEqual([]);
  });

  it('전환·지연 시간: 장면 값 → 없으면 모형 기본, 길이로 자르지 않고(539차 — 전에는 60초·3,600초) 전환을 끈 모형은 0초', () => {
    const m = model({
      pages: [page({ transition: 100, delay: 5000 }), page({}), page({ transition: -1 })],
      animation: { transitionTime: 1.5, sceneDelay: 1 },
    });
    const p = pagesMeta(m, 1).pages;
    expect([p[0]!.transition, p[0]!.delay]).toEqual([100, 5000]);
    expect([p[1]!.transition, p[1]!.delay]).toEqual([1.5, 1]);
    expect(p[2]!.transition).toBe(1.5);
    const off = pagesMeta(model({ pages: [page({ transition: 2 })], animation: { showTransition: false } }), 1).pages;
    expect(off[0]!.transition).toBe(0);
    expect(pagesMeta(model({ pages: [page({})] }), 1).pages[0]!.transition).toBeUndefined();
  });

  it('68차: 숨긴 태그 폴더는 숨긴 태그를 기억하는 장면(0x20)이고 모형에 폴더가 있을 때만, 범위 밖·겹친 차례는 버린다', () => {
    const tagFolders = [
      { name: '가구', visible: true, parent: -1 },
      { name: '철물', visible: false, parent: 0 },
    ];
    const m = model({
      tags,
      tagFolders,
      pages: [
        page({ flags: 0x020, hiddenFolders: [1, 0, 1, 5] }),
        page({ flags: 0x020, hiddenFolders: [] }),
        page({ flags: 0x001, hiddenFolders: [0] }),
        page({ flags: 0x020 }),
      ],
    });
    const p = pagesMeta(m, 1).pages;
    expect(p.map((x) => x.hiddenFolders)).toEqual([[0, 1], [], undefined, undefined]);
    // 폴더가 없는 모형은 칸을 두지 않는다(장면 정보가 예전과 같다)
    expect(pagesMeta(model({ tags, pages: [page({ flags: 0x020, hiddenFolders: [] })] }), 1).pages[0]!.hiddenFolders).toBeUndefined();
  });

  it('스타일을 기억하는 장면(0x2)만 그 렌더링 + style.xml로 스타일을 푼다', () => {
    const styles = new Map([['Scene style', new Map([[2002, '-1']])]]);
    const rendering = { values: new Map<number, Uint8Array>(), styleName: 'Scene style' };
    const m = model({ pages: [page({ flags: 0x2, rendering }), page({ flags: 0, rendering }), page({ flags: 0x2, thumbnail: 'scene_thumbnails/x.png' })] });
    const p = pagesMeta(m, 1, { styles }).pages;
    expect(p[0]!.style!.front).toEqual([1, 1, 1]);
    expect(p[0]!.style!.name).toBe('Scene style');
    expect(p[1]!.style).toBeUndefined();
    expect(p[2]!.style).toBeUndefined();
    expect(p[2]!.thumbnail).toBe('scene_thumbnails/x.png');
    expect(styleFor(undefined, styles)).toBeUndefined();
  });
});

describe('속성 사전', () => {
  it('형 있는 값을 화면용 글·수로 푼다(길이·점은 모형 단위 글)', () => {
    expect(attrValueMeta(null)).toBeNull();
    expect(attrValueMeta(true)).toBe(true);
    expect(attrValueMeta(42)).toBe(42);
    expect(attrValueMeta('한글 text')).toBe('한글 text');
    expect(attrValueMeta([1, 2.5, 'three', [true, false]])).toBe('[1, 2.5, "three", [true, false]]');
    expect(attrValueMeta({ kind: 'color', rgba: [10, 20, 30, 255] })).toBe('rgba(10, 20, 30, 255)');
    expect(attrValueMeta({ kind: 'time', epoch: 1760000000 })).toBe('2025-10-09T08:53:20Z');
    // 550차: 길이·점은 모형 단위 글(전에는 장면 단위로 바꾼 수 50.8·「(10, 20, 30)」)
    expect(attrValueMeta({ kind: 'length', inch: 2 }, MM1)).toBe('50.8 mm');
    expect(attrValueMeta({ kind: 'point', xyz: [1, 2, 3] }, MM1)).toBe('(25.4 mm, 50.8 mm, 76.2 mm)');
    expect(attrValueMeta({ kind: 'vector', xyz: [1, -2, 0.5] }, MM1)).toBe('(1, -2, 0.5)');
  });

  // 531차: 목록 안의 수와 점·벡터 성분은 선택 탭이 홀로 있는 수에 쓰는 꼴(attrNumberText)과 같다. 고치기 전: 목록은 날 String(「[0.30000000000000004]」·
  // 길이 2.54인치 × 25.4 「[64.51599999999999]」·「[1e+21]」), 점은 1e-9 반올림(1e-10 → 0), 수가 아닌 수는 「["NaN"]」(홀로는 NaN)
  it('531차: 목록 안의 수·점·벡터 성분이 홀로 있는 수와 같은 꼴', () => {
    expect(attrValueMeta([0.1 + 0.2, 1234567890123.4, 1e21, 1e-7])).toBe('[0.3, 1234567890123.4, 1000000000000000000000, 0.0000001]');
    expect(attrValueMeta([{ kind: 'length', inch: 2.54 }], MM1)).toBe('[64.516 mm]');
    // 실제 파일의 행렬 속성 꼴(0 둘레 잡음 -2.22e-16 — 고치기 전 「-2.2204460492503126e-16」, 1e-6 밑은 소수 15자리까지라 0)
    expect(attrValueMeta([1, -2.2204460492503126e-16, 30.866141732283463])).toBe('[1, 0, 30.8661417322835]');
    expect(attrValueMeta({ kind: 'point', xyz: [0.1, 1e-7, -1234567890123.4] }, MM1)).toBe('(2.54 mm, 0.00000254 mm, -31358024409134.4 mm)');
    expect(attrValueMeta({ kind: 'vector', xyz: [0.1 + 0.2, NaN, -0] })).toBe('(0.3, NaN, 0)');
    // 글 값만 따옴표 — 수가 아닌 수는 홀로 있을 때(「NaN」)와 같다
    expect(attrValueMeta([NaN, 'NaN', Infinity])).toBe('[NaN, "NaN", Infinity]');
    expect(attrValueMeta(NaN)).toBe('NaN');
  });

  it('모음은 같은 내용을 한 번만 넣고, 빈 사전은 -1', () => {
    const pool = new AttrPool();
    const a = { d: { k: 1 } };
    expect(pool.add(a)).toBe(0);
    expect(pool.add(a)).toBe(0);
    expect(pool.add({ d: { k: 1 } })).toBe(0);
    expect(pool.add({ d: { k: 2 } })).toBe(1);
    expect(pool.add({})).toBe(-1);
    expect(pool.add(undefined)).toBe(-1);
    expect(pool.list).toEqual([{ d: { k: 1 } }, { d: { k: 2 } }]);
  });
});
