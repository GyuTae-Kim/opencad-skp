/**
 * 564차: 앞 판과 견주기 — 장면의 그림자·그리기 축·켜진 단면·스타일, 모형 스타일, 문자·치수의 글꼴·색(src/comparelooks.ts).
 * 답을 아는 합성 모형 짝을 2021 이후 꼴과 2020 이하 꼴로 적어 실제 해석기로 읽고 견준다(좌표는 인치, 결과는 mm)
 */
import { describe, expect, it } from 'vitest';
import { CMP, compareModels, type CmpResult, type CmpRow, type CmpSide } from '../src/compare';
import { sameFont } from '../src/comparelooks';
import { partOf } from '../src/comparetypes';
import { skpToScene } from '../src/index';
import type { SkpModel, SkpShadowInfo } from '../src/model';
import { mfcOf, vffOf, type Cam, type Ents, type Model, type Page, type Render, type Shadow, type V } from './twowriters';

const MM = 25.4;
const RING = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]];
const box = (w: number): Ents => ({ pts: [[0, 0, 0], [w, 0, 0], [w, 20, 0], [0, 20, 0], [0, 0, 30], [w, 0, 30], [w, 20, 30], [0, 20, 30]], faces: RING.map((l) => ({ loops: [l] })) });
const cam = (x = 100): Cam => ({ eye: [x, -200, 80], target: [20, 10, 15], up: [0, 0, 1], fov: 35 });
const day = (m: number, d: number, h: number, min = 0, y = 2026): number => Date.UTC(y, m - 1, d, h, min) / 1000;
const sun = (o: Partial<Shadow> = {}): Shadow => ({ time: day(6, 21, 13, 30), city: '서울', country: '대한민국', lon: 126.978, lat: 37.5665, tz: 9, north: [0, 1, 0], light: 80, dark: 45, display: true, ...o });
const look = (o: Partial<Render> = {}): Render => ({ background: [255, 255, 255], foreground: [0, 0, 0], front: [255, 255, 255], back: [160, 170, 180], profiles: true, ...o });
const WORLD = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1];
const page = (o: Partial<Page> = {}): Page => ({ name: '정면', camera: cam(), render: look(), shadow: sun(), axes: WORLD, sections: [{ index: 0 }], ...o });

/** 상자 하나, 글 셋·치수 둘, 단면 둘, 장면 하나 */
const model = (o: { page?: Partial<Page>; pages?: Page[]; edit?: (m: Model) => void } = {}): Model => {
  const m: Model = {
    materials: [{ name: '빨강', rgb: [200, 30, 30] }, { name: '파랑', rgb: [30, 30, 200] }],
    layers: [{ name: 'Layer0' }],
    fonts: [{ face: 'Arial', points: 12 }, { face: 'Arial', points: 18, bold: true }, { face: 'Malgun Gothic', worldSize: 2 }],
    textDefaults: { font: 0, color: [0, 0, 0], leaderColor: [0, 0, 0], leaderType: 2, arrow: 2 },
    dimDefaults: { font: 0, color: [0, 0, 0], arrow: 3, aligned: false, textPos: 1 },
    defs: [{ name: '장', kind: 'component', ents: box(40) }],
    root: {
      insts: [{ kind: 'component', def: 0, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1], name: '왼쪽', guid: Uint8Array.from({ length: 16 }, (_, i) => i + 1) }],
      texts: [{ text: '상부장', type: 1, at: [10, 0, 30], leader: [4, -4, 6], font: 0 }, { text: '하부장', type: 1, at: [30, 0, 0], leader: [4, -4, 6], font: 0 }, { text: '도면 제목', type: 0, screen: [0.1, 0.1] }],
      dims: [{ start: [0, 0, 0], end: [40, 0, 0], normal: [0, 0, 1], xaxis: [1, 0, 0], alignment: 0, offset: -8, font: 0 }, { start: [0, 0, 0], end: [0, 0, 30], normal: [0, 1, 0], xaxis: [0, 0, 1], alignment: 0, offset: -8, font: 0 }],
      sections: [{ plane: [0, 1, 0, -10], name: '정면도', symbol: '1' }, { plane: [0, 0, 1, -15], name: '평면도', symbol: '2' }],
    },
    render: look(),
    shadow: sun(),
    pages: o.pages ?? [page(o.page)],
  };
  o.edit?.(m);
  return m;
};
const read = (bytes: Uint8Array): CmpSide => {
  let got: CmpSide | undefined;
  skpToScene(bytes, { takeModel: (m, materials, styles) => (got = { model: m, materials, ...(styles ? { styles } : {}) }) });
  return got!;
};
const NEW = (m: Model): CmpSide => read(vffOf(m));
const OLD = (m: Model): CmpSide => read(mfcOf(m));
const FORMS = [['2021 이후끼리', NEW, NEW], ['2020 이하끼리', OLD, OLD], ['2020 이하 → 2021 이후', OLD, NEW], ['2021 이후 → 2020 이하', NEW, OLD]] as const;
const bits = (x: CmpRow): string => Object.entries(CMP).filter(([, b]) => x.what & b).map(([k]) => k).join('+');
const brief = (r: CmpResult): string[] => r.rows.map((x) => `${x.kind} ${bits(x)} ${x.name}${x.count ? `×${x.count}` : ''}`.trim());
const one = (r: CmpResult): CmpRow => {
  expect(brief(r)).toHaveLength(1);
  return r.rows[0]!;
};

describe.each(FORMS)('두 꼴로 적은 짝(%s)', (_, was, now) => {
  const cmp = (a: Model, b: Model): CmpResult => compareModels(was(a), now(b));
  const scene = (o: Partial<Page>, from: Partial<Page> = {}): CmpRow => one(cmp(model({ page: from }), model({ page: o })));

  it('아무것도 바꾸지 않으면 줄도 견주지 못한 것도 없다', () => {
    const r = cmp(model(), model());
    expect([brief(r), r.blind]).toEqual([[], undefined]);
  });

  it('그림자 시각만 바꾼 장면', () => {
    const r = scene({ shadow: sun({ time: day(12, 21, 9) }) });
    expect([r.kind, r.name, r.what, r.looks]).toEqual(['scene', '정면', CMP.SHADOW, [['time', day(6, 21, 13, 30), day(12, 21, 9)]]]);
  });
  it('그림자를 끄거나, 위치·북쪽·밝기를 바꾼 장면', () => {
    expect(scene({ shadow: sun({ display: false }) }).looks).toEqual([['shadow', true, false]]);
    expect(scene({ shadow: sun({ lat: 35.1796, lon: 129.0756 }) }).looks).toEqual([['place', [37.5665, 126.978], [35.1796, 129.0756]]]);
    expect(scene({ shadow: sun({ north: [1, 0, 0] }) }).looks).toEqual([['north', 0, 90]]);
    expect(scene({ shadow: sun({ light: 60, onFaces: false }) }).looks).toEqual([['light', [80, 45], [60, 45]], ['onFaces', true, false]]);
  });
  it('해를 쓰지 않는 장면의 날짜와 밝기, 해(年)만 다른 날짜, 1분 안의 차이는 같은 그림이다', () => {
    const quiet = (a: Partial<Shadow>, b: Partial<Shadow>): void => {
      const r = cmp(model({ page: { shadow: sun(a) } }), model({ page: { shadow: sun(b) } }));
      expect([brief(r), r.blind]).toEqual([[], undefined]);
    };
    quiet({ display: false }, { display: false, time: day(1, 2, 8), light: 10, dark: 90 });
    quiet({}, { time: day(6, 21, 13, 30, 2019) });
    quiet({}, { time: day(6, 21, 13, 30) + 40 });
    quiet({ time: day(12, 31, 23, 59) + 50 }, { time: day(1, 1, 0) });
    // 도시 이름만 다른 같은 자리
    quiet({}, { city: 'Seoul', country: 'Korea' });
  });

  it('축을 옮긴 장면과 돌린 장면', () => {
    const r = scene({ axes: [10, 0, 4, 1, 0, 0, 0, 1, 0, 0, 0, 1] });
    expect([r.what, r.looks]).toEqual([CMP.AXES, [['origin', [0, 0, 0], [254, 0, expect.closeTo(101.6, 9)]]]]);
    const t = scene({ axes: [0, 0, 0, 0, 1, 0, -1, 0, 0, 0, 0, 1] });
    expect(t.looks).toEqual([['turn', null, expect.closeTo(90, 9)]]);
  });
  it('기본 축과, 0.1 mm·0.05° 안으로만 다른 축은 같다', () => {
    const e = 5e-4;
    expect(brief(cmp(model(), model({ page: { axes: [0.003, 0, 0, 1, e, 0, -e, 1, 0, 0, 0, 1] } })))).toEqual([]);
  });

  it('켜진 단면을 바꾼 장면', () => {
    const r = scene({ sections: [{ index: 1 }] });
    expect([r.what, r.looks]).toEqual([CMP.CUT, [['cut', ['정면도'], ['평면도']]]]);
    expect(scene({ sections: [] }).looks).toEqual([['cut', ['정면도'], []]]);
  });
  it('켜진 단면을 옮기거나 이름만 바꾼 것은 단면의 줄이지 장면의 줄이 아니다', () => {
    const go = (f: (s: { plane: number[]; name: string }) => void): CmpResult => cmp(model(), model({ edit: (m) => f(m.root.sections![0]!) }));
    expect(brief(go((s) => (s.plane = [0, 1, 0, -12])))).toEqual(['section MOVED 정면도']);
    expect(brief(go((s) => (s.name = '앞면도')))).toEqual(['section NAME 앞면도']);
  });
  it('켜 둔 단면을 지우면 단면과 그 장면에 적는다', () => {
    const r = cmp(model(), model({ page: { sections: [] }, edit: (m) => m.root.sections!.shift() }));
    expect(brief(r)).toEqual(['section REMOVED 정면도', 'scene CUT 정면']);
  });

  it('한쪽 장면만 기억하는 설정', () => {
    const bare: Partial<Page> = { shadow: undefined, axes: undefined, sections: undefined, render: undefined };
    const r = one(cmp(model({ page: bare }), model()));
    expect([bits(r), r.looks]).toEqual(['SHADOW+AXES+CUT+STYLE', [['keepShadow', false, true], ['keepAxes', false, true], ['keepCut', false, true], ['keepStyle', false, true]]]);
    expect(brief(cmp(model({ page: bare }), model({ page: bare })))).toEqual([]);
  });

  it('배경만 바꾼 장면 스타일과 모형 스타일', () => {
    const dark = look({ background: [40, 44, 52] });
    expect([scene({ render: dark }).what, scene({ render: dark }).looks]).toEqual([CMP.STYLE, [['background', '#ffffff', '#282c34']]]);
    const r = one(cmp(model(), model({ edit: (m) => (m.render = dark) })));
    expect([r.kind, r.what, partOf(r), r.looks]).toEqual(['style', CMP.STYLE, 'scene', [['background', '#ffffff', '#282c34']]]);
  });
  it('면과 모서리 꼴, 하늘·땅, 안개, 단면 보기', () => {
    const r = one(cmp(model(), model({ edit: (m) => (m.render = look({ mode: 1, xray: true, profiles: false, foreground: [90, 90, 90], front: [250, 240, 230], sky: [100, 150, 255], hiddenGeometry: true, sectionFill: true, texts: false, dims: false })) })));
    expect(r.looks).toEqual([
      ['faceStyle', 'textured', 'hiddenLine'], ['xray', false, true], ['profiles', true, false], ['edgeColor', '#000000', '#5a5a5a'], ['sky', null, '#6496ff'], ['front', '#ffffff', '#faf0e6'],
      ['hiddenGeometry', false, true], ['texts', true, false], ['dimensions', true, false], ['sectionFill', false, true],
    ]);
    const fog = (o: Partial<NonNullable<Render['fog']>>): Partial<Page> => ({ render: look({ fog: { useBackground: true, start: 100, end: 400, ...o } }) });
    expect(scene(fog({})).looks).toEqual([['fog', false, true]]);
    expect(scene(fog({ end: 500 }), fog({})).looks).toEqual([['fogRange', [2540, 10160], [2540, 12700]]]);
    expect(scene(fog({ useBackground: false, color: [200, 200, 210] }), fog({})).looks).toEqual([['fogColor', null, '#c8c8d2']]);
  });
  it('저장할 때 켜 둔 장면만 다르면 모형 스타일의 줄이 없고, 스타일을 정말 고쳤으면 줄이 있다', () => {
    const night = look({ background: [20, 20, 30] });
    const two = (on: Render): Model => model({ pages: [page(), page({ name: '밤', render: night })], edit: (m) => (m.render = on) });
    expect(brief(cmp(two(look()), two(night)))).toEqual([]);
    expect(brief(cmp(two(look()), two(look({ background: [1, 2, 3] }))))).toEqual([expect.stringMatching(/^style STYLE/)]);
    // 장면의 스타일이 바뀌고 모형도 그 장면을 켜 둔 채면 장면의 줄에 나온다
    expect(brief(cmp(model(), model({ page: { render: night }, edit: (m) => (m.render = night) })))).toEqual(['scene STYLE 정면']);
  });

  it('글꼴만 바꾼 치수와 글만 바꾼 지시선', () => {
    const d = one(cmp(model(), model({ edit: (m) => (m.root.dims![1]!.font = 1) })));
    expect([d.kind, d.what, d.font, d.count]).toEqual(['dim', CMP.FONT, [{ face: 'Arial', bold: false, italic: false, size: 12 }, { face: 'Arial', bold: true, italic: false, size: 18 }], undefined]);
    const t = one(cmp(model(), model({ edit: (m) => (m.root.texts![0]!.text = '상부장 A') })));
    expect([t.kind, t.what, t.text, t.font]).toEqual(['text', CMP.TEXT, ['상부장', '상부장 A'], undefined]);
  });
  it('모형 크기 글꼴은 높이(mm)로 적는다', () => {
    const r = one(cmp(model(), model({ edit: (m) => (m.root.texts![1]!.font = 2) })));
    expect(r.font![1]).toEqual({ face: 'Malgun Gothic', bold: false, italic: false, height: 2 * MM });
  });
  it('색만 바꾼 글(재질·모형 기본색)', () => {
    const r = one(cmp(model(), model({ edit: (m) => (m.root.texts![0]!.mat = 0) })));
    expect([r.what, r.color]).toEqual([CMP.COLOR, ['#000000', '#c81e1e']]);
    const all = cmp(model(), model({ edit: (m) => (m.textDefaults!.color = [0, 0, 255]) }));
    expect(brief(all)).toEqual(['text COLOR ×3']);
  });
  it('글꼴이 똑같이 바뀐 글은 한 줄로 묶고, 다른 것도 바뀐 글은 따로 적는다', () => {
    const r = cmp(model(), model({ edit: (m) => {
      for (const t of [...m.root.texts!, ...m.root.dims!]) t.font = 1;
      m.root.texts![1]!.text = '하부장 B';
    } }));
    expect(brief(r)).toEqual(['text TEXT+FONT 하부장 B', 'text FONT ×2', 'dim FONT ×2']);
    expect(r.rows[1]!.off).toBe(false);
  });

  it('전에 보이던 것(모양·옮김·카메라·글)은 그대로 보인다', () => {
    const r = cmp(model(), model({ page: { camera: cam(160) }, edit: (m) => {
      m.root.insts![0]!.m = [1, 0, 0, 0, 1, 0, 0, 0, 1, 5, 0, 0, 1];
      m.root.texts![0]!.text = '벽장';
    } }));
    expect(brief(r)).toEqual(['component MOVED 왼쪽', 'text TEXT 벽장', 'scene VIEW 정면']);
  });
});

// ───────────────────────── 한쪽이 적지 않은 값 ─────────────────────────

describe('한쪽 파일에 값이 없을 때', () => {
  /** 읽은 모형을 고쳐 견준다 */
  const alter = (f: (m: SkpModel) => void, a = NEW(model())): CmpResult => {
    const b = NEW(model());
    f(b.model);
    return compareModels(a, b);
  };
  const shade = (o: Partial<SkpShadowInfo>) => (m: SkpModel): void => void Object.assign(m.pages![0]!.shadowInfo!, o);

  it('기본값과 같은 값을 한쪽만 적었으면 같은 것이다', () => {
    const r = alter((m) => {
      const s = m.pages![0]!.shadowInfo!;
      for (const k of ['light', 'dark', 'onFaces', 'onGround', 'north', 'useSun'] as const) delete s[k];
      m.pages![0]!.rendering!.values.delete(0x735f); // 안개 켜기
      m.pages![0]!.rendering!.values.delete(0x7344); // 글 보기
      m.rendering!.values.delete(0x7376); // 단면 채우기
    });
    expect([brief(r), r.blind]).toEqual([[], undefined]);
  });
  it('기본값을 모르는 값을 한쪽만 적었으면 달라졌다고 하지 않고 센다', () => {
    const r = alter((m) => {
      delete m.pages![0]!.shadowInfo!.time;
      m.pages![0]!.rendering!.values.delete(0x7357); // 배경
      m.root.texts!.forEach((t) => (t.font = 999));
      delete m.annotationDefaults!.dimColor;
    });
    expect([brief(r), r.blind]).toEqual([[], { shadow: 1, style: 1, font: 3, color: 2 }]);
  });
  it('2020 이하가 적지 않는 「해로 음영」은 켜져 있어도 달라졌다고 하지 않는다', () => {
    const a = OLD(model({ page: { shadow: sun({ display: false }) } }));
    const b = NEW(model({ page: { shadow: sun({ display: false }) } }));
    b.model.pages![0]!.shadowInfo!.useSun = true;
    const r = compareModels(a, b);
    expect([brief(r), r.blind]).toEqual([[], { shadow: 1 }]);
    // 둘 다 적었으면 바뀐 것이다
    const c = NEW(model({ page: { shadow: sun({ display: false }) } }));
    c.model.pages![0]!.shadowInfo!.useSun = false;
    expect(one(compareModels(c, b)).looks![0]).toEqual(['sun', false, true]);
  });
  it('그림자를 보이는 장면끼리는 「해로 음영」이 달라도 같은 그림이다', () => {
    expect(brief(alter(shade({ useSun: true })))).toEqual([]);
  });
  it('읽지 못한 축은 세기만 한다', () => {
    const r = alter((m) => delete m.pages![0]!.axes);
    expect([brief(r), r.blind]).toEqual([[], { axes: 1 }]);
  });
  it('모서리 색 방식은 적지 않았으면 「모두 같게」로 본다', () => {
    const mode = (n: number) => (m: SkpModel): void => void m.rendering!.values.set(0x7348, Uint8Array.of(n, 0, 0, 0));
    expect(brief(alter(mode(1)))).toEqual([]);
    expect(alter(mode(0)).blind).toEqual({ style: 1 });
    const a = NEW(model());
    mode(1)(a.model);
    expect(one(alter(mode(2), a)).looks).toEqual([['edgeColorMode', 'same', 'axis']]);
  });
  it('숨긴 개체 보기를 따로 적지 않은 판과는 숨긴 형상 보기로 견준다', () => {
    const own = (v: number) => (m: SkpModel): void => void m.rendering!.values.set(0x7381, Uint8Array.of(v));
    expect([brief(alter(own(0))), alter(own(0)).blind]).toEqual([[], undefined]);
    expect([brief(alter(own(1))), alter(own(1)).blind]).toEqual([[], { style: 1 }]);
  });
});

// ───────────────────────── 거짓 차이를 만들기 쉬운 것 ─────────────────────────

describe('다시 저장한 파일', () => {
  /** 모든 수를 소수 셋째 자리로 */
  const round = <T,>(v: T): T => (typeof v === 'number' ? (Number(v.toFixed(3)) as T) : Array.isArray(v) ? (v.map(round) as T) : v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype ? (Object.fromEntries(Object.entries(v).map(([k, x]) => [k, round(x)])) as T) : v);
  it.each(FORMS)('수를 소수 셋째 자리로 반올림해 적어도 같다(%s)', (_, was, now) => {
    const [c, s] = [Math.cos(0.7), Math.sin(0.7)];
    const m = (): Model => model({ page: { axes: [12.3456789, 1 / 3, 0, c, s, 0, -s, c, 0, 0, 0, 1], shadow: sun({ lat: 37.56654321, lon: 126.97812345, tz: 9.0004, north: [s, c, 0] }) }, edit: (x) => (x.fonts![2]!.worldSize = 2.0004999) });
    const r = compareModels(was(m()), now(round(m())));
    expect([brief(r), r.blind]).toEqual([[], undefined]);
  });
  it('스타일 이름만 바뀐 것은 줄이 아니고, 값도 바뀌었으면 이름을 앞에 적는다', () => {
    const go = (dark: boolean): CmpResult => {
      const b = NEW(model(dark ? { edit: (m) => (m.render = look({ background: [0, 0, 0] })) } : {}));
      b.model.rendering!.activeName = '새 스타일';
      return compareModels(NEW(model()), b);
    };
    expect(brief(go(false))).toEqual([]);
    expect(one(go(true)).looks).toEqual([['style', '스타일', '새 스타일'], ['background', '#ffffff', '#000000']]);
  });
  it('모형을 통째로 옮기면 함께 옮긴 축도 그대로 둔 축도 장면의 줄이 아니다', () => {
    const far = (axes: number[]): Model => model({ pages: [{ name: '정면', camera: cam(), axes }], edit: (m) => {
      m.root = { insts: [0, 60, 120].map((x, i) => ({ kind: 'component' as const, def: 0, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, x + axes[12]!, 0, 0, 1], name: `장 ${i}`, guid: Uint8Array.from({ length: 16 }, () => i + 1) })) };
    } });
    const at = (axis: number, dx: number): number[] => [axis, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, dx];
    const strip = (m: Model): Model => ({ ...m, pages: m.pages!.map((p) => ({ ...p, axes: p.axes!.slice(0, 12) })) });
    const go = (axis: number): string[] => brief(compareModels(NEW(strip(far(at(10, 0)))), NEW(strip(far(at(axis, 1000))))));
    expect(go(10)).toEqual(['whole MOVED']);
    expect(go(1010)).toEqual(['whole MOVED']);
    expect(go(500)).toEqual(['whole MOVED', 'scene AXES 정면']);
  });
  it('재질의 색이 바뀌면 재질의 줄만 — 그 재질로 칠한 글마다 적지 않는다. 형상이 쓰지 않는 재질이면 글에 적는다', () => {
    const red = (painted: boolean, rgb: V): Model => model({ edit: (m) => {
      m.materials![0]!.rgb = rgb;
      m.root.texts![0]!.mat = 0;
      if (painted) m.root.insts![0]!.mat = 0;
    } });
    const go = (painted: boolean): string[] => brief(compareModels(NEW(red(painted, [200, 30, 30])), NEW(red(painted, [30, 200, 30]))));
    expect(go(true)).toEqual(['mat MATERIAL 빨강']);
    expect(go(false)).toEqual(['text COLOR 상부장']);
  });
  it('글꼴: 이름의 대소문자는 가리지 않고, 크기를 한쪽만 알면 모른다고 한다', () => {
    const f = (o: object) => ({ face: 'Arial', bold: false, italic: false, ...o });
    expect(sameFont(f({ size: 12 }), f({ face: 'ARIAL', size: 12 }))).toBe(true);
    expect(sameFont(f({ size: 12 }), f({}))).toBeNull();
    expect(sameFont(f({ size: 12 }), f({ height: 12 }))).toBe(false);
    expect(sameFont(f({ height: 50 }), f({ height: 50.09 }))).toBe(true);
    expect(sameFont(f({ size: 12 }), f({ size: 12, italic: true }))).toBe(false);
  });
});
