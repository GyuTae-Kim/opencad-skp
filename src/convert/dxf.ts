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
  layer: 'OUTLINE' | 'HOLES' | 'OPEN';
}

const LAYERS = [['0', 7], ['HOLES', 1], ['OPEN', 3], ['OUTLINE', 7]] as const;
const CLASSES = [['ACDBDICTIONARYWDFLT', 'AcDbDictionaryWithDefault'], ['ACDBPLACEHOLDER', 'AcDbPlaceHolder'], ['LAYOUT', 'AcDbLayout']] as const;

/** 실수 글: 지수 꼴 없이 소수 dec자리까지, 끝 0은 지우되 한 자리는 둔다 */
function real(v: number, dec: number): string {
  const s = (Math.abs(v) < 0.5 * 10 ** -dec ? 0 : v).toFixed(dec);
  return s.replace(/0+$/, '').replace(/\.$/, '.0');
}

/** 윤곽(왼쪽 아래가 0, 0) → DXF 글. 호의 각은 라디안이고 늘 반시계 방향이다 */
export function outlineDxf(loops: readonly DxfLoop[], size: P2, unit: 'mm' | 'in'): string {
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
    table('LTYPE', 3, (t) => {
      for (const [name, text] of [['ByBlock', ''], ['ByLayer', ''], ['Continuous', 'Solid line']] as const) {
        record('LTYPE', t, 'AcDbLinetypeTableRecord', name);
        put(3, text);
        put(72, 65);
        put(73, 0);
        num(40, 0);
      }
    });
    table('LAYER', LAYERS.length, (t) => {
      for (const [name, color] of LAYERS) {
        record('LAYER', t, 'AcDbLayerTableRecord', name);
        put(62, color);
        put(6, 'Continuous');
        put(370, -3);
        put(390, normal);
      }
    });
    table('STYLE', 1, (t) => {
      record('STYLE', t, 'AcDbTextStyleTableRecord', 'Standard');
      for (const [code, v] of [[40, 0], [41, 1], [50, 0]] as const) num(code, v);
      put(71, 0);
      num(42, 2.5);
      put(3, 'txt');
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
  section('ENTITIES', () => {
    for (const { segs, layer } of loops) {
      const entity = (type: string, marker: string): void => {
        put(0, type);
        put(5, handle());
        put(330, model);
        put(100, 'AcDbEntity');
        put(8, layer);
        put(100, marker);
      };
      const lines = segs.flatMap((s) => (s.kind === 'line' ? [s] : []));
      if (lines.length === segs.length) {
        // 직선만: 고리는 닫힌 한 도형으로, 이어지지 않은 선은 열린 채
        const pts = [...lines.map((s) => s.a), ...(layer === 'OPEN' ? [lines[lines.length - 1]!.b] : [])];
        entity('LWPOLYLINE', 'AcDbPolyline');
        put(90, pts.length);
        put(70, layer === 'OPEN' ? 0 : 1);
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
  });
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
