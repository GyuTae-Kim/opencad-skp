/**
 * 562차: 2D 윤곽(outline.ts) → DXF 글(순수). 「3D 파일 저장」에서 DXF를 고른 때만 받는 조각이다.
 *
 * AutoCAD 2000 판(AC1015)의 아스키 DXF. 직선만의 고리는 닫힌 LWPOLYLINE, 원은 CIRCLE, 호는 ARC, 호와 함께 고리를 이루는 직선은 LINE이다.
 * 바깥 윤곽은 OUTLINE, 구멍은 HOLES, 이어지지 않은 선은 OPEN 도면층에 두고 단위는 $INSUNITS에 적는다.
 * 뼈대(CLASSES·TABLES·BLOCKS·OBJECTS의 칸과 차례)와 도면층 이름은 같은 저작자의 OpenCAD STEP 뷰어(src/app/dxf.ts — 면 윤곽 DXF)를 옮겼다.
 * 배치 둘과 출력 모양 사전까지 두는 것은 그것들이 빠진 R2000 파일을 받지 않는 읽개가 있어서다
 */
export type P2 = [number, number];
export type Seg = { kind: 'line'; a: P2; b: P2 } | { kind: 'arc'; c: P2; r: number; from: number; to: number } | { kind: 'circle'; c: P2; r: number };
export interface DxfLoop {
  segs: Seg[];
  /** OUTLINE(바깥)·HOLES(관통)·OPEN(이어지지 않은 선). 563차: 판 부품은 POCKET_깊이·BACK_깊이도. 564차: 옆면 구멍은 SIDE_앞면에서 가운데까지. 566차: 옆면 홈은 SLOT_앞면에서 홈까지_W폭. 567차: 끝이 둥근 옆면 홈은 OBLONG_앞면에서 홈까지_W폭, 한쪽 끝만 둥근 것(569차)은 HALFROUND_앞면에서 홈까지_W폭, 바닥이 둥근 것(570차)은 ROUNDBOTTOM_앞면에서 홈까지_W폭, V홈·주먹장 홈·T홈(573차)은 SLOTVEE·SLOTDOVETAIL·SLOTT_앞면에서 홈까지_W입구의 폭. 573차: 넓은 면의 끝이 뾰족한 구멍은 DRILL_곧은 데까지_TIP_뾰족한 끝까지, 접시 자리는 SINK_깊이_A각, V홈은 VEE_깊이_A각, 주먹장 홈은 DOVETAIL_깊이_W바닥의 폭, T홈은 TSLOT_깊이_W속의 폭이고 뒷면의 것은 앞에 BACK을 붙인다. 585차: 판을 가로질러 얇게 남긴 V홈의 가운데 줄은 FOLD_깊이_A각(이어지지 않은 선 — 재단한 뒤 접는 선, 뒷면의 것은 BACKFOLD). 565차: 원판의 테두리는 SHEET, 569차: 남은 토막의 테두리는 SCRAP, 570차: 자르고 남는 토막은 LEFTOVER, 574차: 엣지로 고른 재질의 변은 EDGE_1·EDGE_2…(이어지지 않은 선). 575차: 테이프의 두께를 뺀 부품의 마감 윤곽은 FINISH(자르는 선이 아니다) */
  layer: string;
}
/** 563차: 글 한 줄(왼쪽 아래 자리·글자 높이) — 자르는 선과 섞이지 않게 TEXT 도면층에만 둔다 */
export interface DxfText {
  at: P2;
  h: number;
  text: string;
  /** 590차: at이 글의 한가운데다. turned면 왼쪽으로 눕혀 아래에서 위로 읽는다(치수 도면) */
  mid?: true;
  turned?: true;
  /** 600차: 글을 돌린 각(도, 왼쪽으로) */
  angle?: number;
}

const LAYERS = [['0', 7], ['HOLES', 1], ['OPEN', 3], ['OUTLINE', 7]] as const;
const CLASSES = [['ACDBDICTIONARYWDFLT', 'AcDbDictionaryWithDefault'], ['ACDBPLACEHOLDER', 'AcDbPlaceHolder'], ['LAYOUT', 'AcDbLayout']] as const;

/** 실수 글: 지수 꼴 없이 소수 dec자리까지, 끝 0은 지우되 한 자리는 둔다 */
function real(v: number, dec: number): string {
  const s = (Math.abs(v) < 0.5 * 10 ** -dec ? 0 : v).toFixed(dec);
  return s.replace(/0+$/, '').replace(/\.$/, '.0');
}

/**
 * 563차: 글 값. AC1015는 $DWGCODEPAGE의 글자만 그대로 적고 그 밖은 \U+nnnn으로 적는다(ezdxf 문서 「DXF File Encoding」 — R2004까지). 한글·일본어가 읽는 쪽의 코드 페이지에 따라
 * 깨지지 않게 아스키 밖은 모두 그렇게 적는다(BMP 밖은 UTF-16 두 자리). 제어 글자는 빈칸으로, `^`(제어 글자 적기)도 \U+로, `%%`(글 제어 부호)는 떼어 적는다.
 * 한 값은 2,049자까지라 아주 긴 이름은 그 앞에서 줄인다
 */
export function dxfString(s: string): string {
  let out = '';
  for (const c of s.replace(/%(?=%)/g, '% ')) {
    let x = '';
    for (let i = 0; i < c.length; i++) {
      const n = c.charCodeAt(i);
      x += n < 32 || n === 127 ? ' ' : n > 126 || n === 94 ? `\\U+${n.toString(16).toUpperCase().padStart(4, '0')}` : c[i];
    }
    if (out.length + x.length > 2030) return `${out}...`;
    out += x;
  }
  return out;
}

/** 도면층 이름에 붙이는 깊이(파일 단위) */
export const depthName = (d: number, unit: 'mm' | 'in'): string => String(Number((d + 1e-6).toFixed(unit === 'in' ? 3 : 1)));
/** 글 한 줄의 폭(글자 높이의 배 — 한글·한자·가나는 넓다). 넉넉하게 어림한다 */
export const wide = (s: string): number => [...s].reduce((w, ch) => w + (ch.codePointAt(0)! >= 0x1100 ? 1.6 : 0.9), 0);

/** 573차: 단면이 네모가 아닌 옆면 홈과 넓은 면 홈의 이름 */
const SHAPED = { vee: ['SLOTVEE', 'VEE'], dove: ['SLOTDOVETAIL', 'DOVETAIL'], tee: ['SLOTT', 'TSLOT'] } as const;
/** 573차: 넓은 면의 원뿔과 단면이 고른 홈의 도면층. 깊이는 접시 자리와 홈의 가장 깊은 데, 끝이 뾰족한 구멍은 곧은 데(드릴의 어깨)와 뾰족한 끝을 모두 */
export const carveLayer = (kind: 'tip' | 'sink' | keyof typeof SHAPED, deep: number, more: number, back: boolean, unit: 'mm' | 'in'): string =>
  `${back ? 'BACK' : ''}${kind === 'tip' ? `DRILL_${depthName(deep, unit)}_TIP_${depthName(more, unit)}` : kind === 'sink' ? `SINK_${depthName(deep, unit)}_A${Math.round(more)}` : `${SHAPED[kind][1]}_${depthName(deep, unit)}_${kind === 'vee' ? `A${Math.round(more)}` : `W${depthName(more, unit)}`}`}`;

/** 585차: 접는 선(판을 가로질러 얇게 남긴 V홈의 가운데 줄)의 도면층 */
export const foldLayer = (deep: number, angle: number, back: boolean, unit: 'mm' | 'in'): string => carveLayer('vee', deep, angle, back, unit).replace('VEE', 'FOLD');
/** 이어지지 않은 선의 도면층인가 */
const OPEN = /^(OPEN$|EDGE|(BACK)?FOLD_|VISIBLE$|HIDDEN$|DIM$|SECTION$)/;

/** 566차: 옆면 홈의 도면층: 앞면에서 홈까지와 홈의 폭(파일 단위). 567차: 두 끝이 둥근 것과 한쪽 끝만 둥근 것(569차), 바닥이 둥근 것(570차)은 위에서 본 네모가 같으므로 이름으로 가른다. 579차: 모퉁이가 둥근 것은 끝에 그 반지름을(몇 개만 둥글면 그 수도) */
export const slotLayer = (deep: number, tall: number, unit: 'mm' | 'in', round?: true | 'end' | 'floor', form?: keyof typeof SHAPED, corner?: { r: number; some?: number } | null): string => `${form ? SHAPED[form][0] : round === 'floor' ? 'ROUNDBOTTOM' : round === 'end' ? 'HALFROUND' : round ? 'OBLONG' : 'SLOT'}_${depthName(deep, unit)}_W${depthName(tall, unit)}${corner ? `_R${depthName(corner.r, unit)}${corner.some ? `X${corner.some}` : ''}` : ''}`;

/** 도면층 이름의 깊이(POCKET_8, BACK_12.7, SLOT_6_W4의 6) */
const deepOf = (name: string): number => Number(name.split('_')[1]) || 0;

/** 윤곽(왼쪽 아래가 0, 0) → DXF 글. 호의 각은 라디안이고 늘 반시계 방향이다 */
export function outlineDxf(loops: readonly DxfLoop[], size: P2, unit: 'mm' | 'in', texts: readonly DxfText[] = []): string {
  const steps = dxfSteps(loops, size, unit, texts);
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}
/** 565차: 같은 글을 조금씩 나눠 적는다(재단 배치는 화면 쪽에서 적으므로 도형이 많아도 화면이 멈추지 않게). dash(590차): 도면층 HIDDEN의 파선 한 토막의 길이(파일 단위) */
export function* dxfSteps(loops: readonly DxfLoop[], size: P2, unit: 'mm' | 'in', texts: readonly DxfText[], dash = 1): Generator<void, string> {
  // 563차: 판 부품의 홈 도면층(깊이마다 하나)은 쓰인 것만 더한다. 앞면은 파랑, 뒷면은 자홍, 옆면 구멍(564차)은 하늘색, 옆면 홈(566차)은 주황, 끝이 둥근 홈(567차)은 노랑, 한쪽 끝만 둥근 홈(569차)은 진한 초록, 바닥이 둥근 홈(570차)은 보라, 573차의 것은 앞면·뒷면·옆면 홈과 같은 색, 원판 테두리(565차)와 마감 윤곽(575차)은 회색, 남은 토막의 테두리(569차)는 갈색, 자르고 남는 토막(570차)은 연두, 엣지로 고른 변(574차)은 진한 분홍, 앞면의 접는 선(585차)은 초록
  const known = new Set<string>(LAYERS.map(([n]) => n));
  const more = [...new Set(loops.map((l) => l.layer))].filter((n) => !known.has(n)).sort((a, b) => deepOf(a) - deepOf(b));
  const layers: (readonly [string, number])[] = [...LAYERS, ...more.map((n) => [n, n.startsWith('BACK') ? 6 : n.startsWith('SIDE') ? 4 : n.startsWith('SLOT') ? 30 : n.startsWith('OBLONG') ? 2 : n.startsWith('HALFROUND') ? 94 : n.startsWith('ROUNDBOTTOM') ? 190 : n === 'SHEET' || n === 'FINISH' ? 8 : n === 'SCRAP' ? 34 : n === 'LEFTOVER' ? 72 : n === 'SAW' ? 40 : n === 'VISIBLE' ? 7 : n === 'SECTION' ? 1 : n === 'HIDDEN' ? 8 : n.startsWith('EDGE') ? 230 : n.startsWith('FOLD') ? 3 : 5] as const), ...(texts.length ? [['TEXT', 8] as const] : [])];
  const out: string[] = [];
  const put = (code: number, value: string | number): void => void out.push(String(code).padStart(3), String(value));
  const num = (code: number, v: number, dec = 10): void => put(code, real(v, dec));
  const xyz = (code: number, x: number, y: number, z = 0): void => [x, y, z].forEach((v, k) => num(code + 10 * k, v));
  let next = 1;
  const handle = (): string => (next++).toString(16).toUpperCase();
  const section = (name: string, fill: () => void): void => {
    put(0, 'SECTION');
    put(2, name);
    fill();
    put(0, 'ENDSEC');
  };
  const table = (name: string, count: number, fill: (h: string) => void = () => {}): void => {
    const h = handle();
    put(0, 'TABLE');
    put(2, name);
    put(5, h);
    put(330, 0);
    put(100, 'AcDbSymbolTable');
    put(70, count);
    fill(h);
    put(0, 'ENDTAB');
  };
  const record = (type: string, owner: string, marker: string, name: string): string => {
    const h = handle();
    put(0, type);
    put(type === 'DIMSTYLE' ? 105 : 5, h);
    put(330, owner);
    put(100, 'AcDbSymbolTableRecord');
    put(100, marker);
    put(2, name);
    // R2000의 BLOCK_RECORD에는 70이 없다(이어지는 340이 그 공간의 배치)
    if (type !== 'BLOCK_RECORD') put(70, 0);
    return h;
  };
  const owned = (owner: string): void => {
    put(102, '{ACAD_REACTORS');
    put(330, owner);
    put(102, '}');
    put(330, owner);
  };
  const [root, group, layouts, modelLayout, paperLayout, mlines, mline, plots, styles, normal] = Array.from({ length: 10 }, handle) as [string, string, string, string, string, string, string, string, string, string];
  const [w, tall] = size;
  const metric = unit === 'mm';
  let vport = '';
  let model = '';
  let paper = '';

  section('CLASSES', () => {
    for (const [name, cpp] of CLASSES) {
      put(0, 'CLASS');
      put(1, name);
      put(2, cpp);
      put(3, 'ObjectDBX Classes');
      for (const code of [90, 280, 281]) put(code, 0);
    }
  });
  section('TABLES', () => {
    table('VPORT', 1, (t) => {
      vport = record('VPORT', t, 'AcDbViewportTableRecord', '*ACTIVE');
      const aspect = 1.5;
      for (const [code, v] of [[10, 0], [20, 0], [11, 1], [21, 1], [12, w / 2], [22, tall / 2], [40, Math.max(tall, w / aspect) * 1.1 || 1], [41, aspect]] as const) num(code, v);
    });
    // 590차: 가려진 선의 파선
    const dashed = known.has('HIDDEN') || more.includes('HIDDEN');
    table('LTYPE', dashed ? 4 : 3, (t) => {
      for (const [name, text] of [['ByBlock', ''], ['ByLayer', ''], ['Continuous', 'Solid line']] as const) {
        record('LTYPE', t, 'AcDbLinetypeTableRecord', name);
        put(3, text);
        put(72, 65);
        put(73, 0);
        num(40, 0);
      }
      if (!dashed) return;
      record('LTYPE', t, 'AcDbLinetypeTableRecord', 'HIDDEN');
      put(3, 'Hidden __ __ __ __');
      put(72, 65);
      put(73, 2);
      num(40, 1.5 * dash);
      for (const l of [dash, -0.5 * dash]) {
        num(49, l);
        put(74, 0);
      }
    });
    table('LAYER', layers.length, (t) => {
      for (const [name, color] of layers) {
        record('LAYER', t, 'AcDbLayerTableRecord', name);
        put(62, color);
        put(6, name === 'HIDDEN' ? 'HIDDEN' : 'Continuous');
        put(370, -3);
        put(390, normal);
      }
    });
    // 563차: 글이 있으면 트루타입 글꼴 모양을 하나 더 둔다(txt 선 글꼴에는 한글·한자 모양이 없다)
    const fonts = [['Standard', 'txt'], ...(texts.length ? [['LABEL', 'arial.ttf']] : [])] as [string, string][];
    table('STYLE', fonts.length, (t) => {
      for (const [name, font] of fonts) {
        record('STYLE', t, 'AcDbTextStyleTableRecord', name);
        for (const [code, v] of [[40, 0], [41, 1], [50, 0]] as const) num(code, v);
        put(71, 0);
        num(42, 2.5);
        put(3, font);
      }
    });
    table('VIEW', 0);
    table('UCS', 0);
    table('APPID', 1, (t) => void record('APPID', t, 'AcDbRegAppTableRecord', 'ACAD'));
    table('DIMSTYLE', 1, (t) => void record('DIMSTYLE', t, 'AcDbDimStyleTableRecord', 'Standard'));
    table('BLOCK_RECORD', 2, (t) => {
      model = record('BLOCK_RECORD', t, 'AcDbBlockTableRecord', '*Model_Space');
      put(340, modelLayout);
      paper = record('BLOCK_RECORD', t, 'AcDbBlockTableRecord', '*Paper_Space');
      put(340, paperLayout);
    });
  });
  section('BLOCKS', () => {
    for (const [name, owner] of [['*Model_Space', model], ['*Paper_Space', paper]] as const) {
      const head = (type: string, marker: string): void => {
        put(0, type);
        put(5, handle());
        put(330, owner);
        put(100, 'AcDbEntity');
        if (owner === paper) put(67, 1);
        put(8, '0');
        put(100, marker);
      };
      head('BLOCK', 'AcDbBlockBegin');
      put(2, name);
      put(70, 0);
      xyz(10, 0, 0);
      put(3, name);
      put(1, '');
      head('ENDBLK', 'AcDbBlockEnd');
    }
  });
  put(0, 'SECTION');
  put(2, 'ENTITIES');
  {
    const on = (layer: string) => (type: string, marker: string): void => {
      put(0, type);
      put(5, handle());
      put(330, model);
      put(100, 'AcDbEntity');
      put(8, layer);
      put(100, marker);
    };
    let seen = 0;
    for (const { segs, layer } of loops) {
      if (++seen % 256 === 0) yield;
      const entity = on(layer);
      const lines = segs.flatMap((s) => (s.kind === 'line' ? [s] : []));
      const open = OPEN.test(layer);
      if (lines.length === segs.length) {
        // 직선만: 고리는 닫힌 한 도형으로, 이어지지 않은 선은 열린 채
        const pts = [...lines.map((s) => s.a), ...(open ? [lines[lines.length - 1]!.b] : [])];
        entity('LWPOLYLINE', 'AcDbPolyline');
        put(90, pts.length);
        put(70, open ? 0 : 1);
        for (const [x, y] of pts) {
          num(10, x);
          num(20, y);
        }
        continue;
      }
      for (const s of segs) {
        if (s.kind === 'line') {
          entity('LINE', 'AcDbLine');
          xyz(10, ...s.a);
          xyz(11, ...s.b);
          continue;
        }
        entity(s.kind === 'arc' ? 'ARC' : 'CIRCLE', 'AcDbCircle');
        xyz(10, ...s.c);
        num(40, s.r);
        if (s.kind === 'circle') continue;
        put(100, 'AcDbArc');
        for (const [code, t] of [[50, s.from], [51, s.to]] as const) num(code, (((t * 180) / Math.PI % 360) + 360) % 360, 12);
      }
    }
    for (const { at, h, text, mid, turned, angle } of texts) {
      on('TEXT')('TEXT', 'AcDbText');
      // 맞춤 점(11)을 보지 않는 읽개도 비슷한 자리에 놓게 왼쪽 아래도 어림해 적는다
      const [u, v] = [0.35 * h * text.length, 0.5 * h];
      xyz(10, ...(mid ? ((turned ? [at[0] + v, at[1] - u] : [at[0] - u, at[1] - v]) as P2) : at));
      num(40, h);
      put(1, dxfString(text));
      if (turned || angle) num(50, angle ?? 90);
      put(7, 'LABEL');
      if (mid) {
        put(72, 1);
        xyz(11, ...at);
      }
      put(100, 'AcDbText');
      if (mid) put(73, 2);
    }
  }
  put(0, 'ENDSEC');
  section('OBJECTS', () => {
    const dictionary = (h: string, owner: string, entries: readonly (readonly [string, string])[], fallback?: string): void => {
      put(0, fallback ? 'ACDBDICTIONARYWDFLT' : 'DICTIONARY');
      put(5, h);
      if (owner === '0') put(330, 0);
      else owned(owner);
      put(100, 'AcDbDictionary');
      put(281, 1);
      for (const [name, ref] of entries) {
        put(3, name);
        put(350, ref);
      }
      if (!fallback) return;
      put(100, 'AcDbDictionaryWithDefault');
      put(340, fallback);
    };
    dictionary(root, '0', [['ACAD_GROUP', group], ['ACAD_LAYOUT', layouts], ['ACAD_MLINESTYLE', mlines], ['ACAD_PLOTSETTINGS', plots], ['ACAD_PLOTSTYLENAME', styles]]);
    dictionary(group, root, []);
    dictionary(layouts, root, [['Model', modelLayout], ['Layout1', paperLayout]]);
    const far = 1e20;
    for (const [h, name, space, tab] of [[modelLayout, 'Model', model, 0], [paperLayout, 'Layout1', paper, 1]] as const) {
      const isModel = tab === 0;
      put(0, 'LAYOUT');
      put(5, h);
      owned(layouts);
      put(100, 'AcDbPlotSettings');
      put(1, '');
      put(2, 'none_device');
      put(4, metric ? 'ISO_full_bleed_A3_(420.00_x_297.00_MM)' : 'ANSI_full_bleed_A_(11.00_x_8.50_Inches)');
      put(6, '');
      for (const code of [40, 41, 42, 43]) num(code, 0);
      num(44, metric ? 420 : 279.4);
      num(45, metric ? 297 : 215.9);
      for (const code of [46, 47, 48, 49, 140, 141]) num(code, 0);
      num(142, 1);
      num(143, 1);
      put(70, isModel ? 1712 : 688);
      put(72, metric ? 1 : 0);
      put(73, 0);
      put(74, isModel ? 0 : 5);
      put(7, '');
      put(75, isModel ? 0 : 16);
      put(100, 'AcDbLayout');
      put(1, name);
      put(70, 1);
      put(71, tab);
      for (const [code, v] of [[10, 0], [20, 0], [11, metric ? 420 : isModel ? 12 : 11], [21, metric ? 297 : isModel ? 9 : 8.5]] as const) num(code, v);
      xyz(12, 0, 0);
      // 도형이 없는 배치는 빈 범위(최소 > 최대)
      if (isModel) {
        xyz(14, 0, 0);
        xyz(15, w, tall);
      } else {
        xyz(14, far, far, far);
        xyz(15, -far, -far, -far);
      }
      num(146, 0);
      xyz(13, 0, 0);
      xyz(16, 1, 0);
      xyz(17, 0, 1);
      put(76, 0);
      put(330, space);
      if (isModel) put(331, vport);
    }
    dictionary(mlines, root, [['Standard', mline]]);
    put(0, 'MLINESTYLE');
    put(5, mline);
    owned(mlines);
    put(100, 'AcDbMlineStyle');
    put(2, 'Standard');
    put(70, 0);
    put(3, '');
    put(62, 256);
    num(51, 90);
    num(52, 90);
    put(71, 2);
    for (const offset of [0.5, -0.5]) {
      num(49, offset);
      put(62, 256);
      put(6, 'BYLAYER');
    }
    dictionary(plots, root, []);
    dictionary(styles, root, [['Normal', normal]], normal);
    put(0, 'ACDBPLACEHOLDER');
    put(5, normal);
    owned(styles);
  });
  put(0, 'EOF');

  // 머리는 핸들을 다 쓴 뒤에($HANDSEED = 다음 핸들)
  const rest = out.splice(0);
  section('HEADER', () => {
    put(9, '$ACADVER');
    put(1, 'AC1015');
    put(9, '$DWGCODEPAGE');
    put(3, 'ANSI_1252');
    put(9, '$EXTMIN');
    xyz(10, 0, 0);
    put(9, '$EXTMAX');
    xyz(10, w, tall);
    put(9, '$INSUNITS');
    put(70, metric ? 4 : 1);
    put(9, '$MEASUREMENT');
    put(70, metric ? 1 : 0);
    put(9, '$PSTYLEMODE');
    put(290, 1);
    put(9, '$HANDSEED');
    put(5, next.toString(16).toUpperCase());
  });
  return [...out, ...rest].join('\r\n') + '\r\n';
}
