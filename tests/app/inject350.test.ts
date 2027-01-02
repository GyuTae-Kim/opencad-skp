// @vitest-environment jsdom
/**
 * 350차 (A): 파일 글이 마크업·코드로 해석되는 길 감사(방어 보안 — NC 336차와 같은 주제). 사용자가 연 파일의 글(파일 이름, 태그·재질·그룹·컴포넌트·장면 이름,
 * 속성 사전 이름·열쇠·값, 재질 XML의 개체 참조)이 ① HTML 자리(innerHTML·insertAdjacentHTML·h(…, { html }))에 들어가 태그로 해석되거나 ② href·src에 들어가
 * `javascript:` 주소가 되거나 ③ 파일 이름을 열쇠로 쓰는 `{}` 표가 물려받은 값(constructor·__proto__)을 돌려주거나 객체 꼴을 바꾸거나 ④ 파일 글로 정규식·코드를 만드는지.
 * 표·까닭은 .runtime/r350/inject-table.md.
 * (가) 소스: HTML 자리 57줄(파일별)·끼움 식 이름(아이콘·고정 원문 매개·고정 상수)·label 매개를 부르는 쪽이 고정 원문 · 이름 표 꼴(XML 개체 참조 표는
 *     Object.create(null), 속성 사전 넣기는 put) · new RegExp 넷이 코드 글로만 · eval·new Function 0.
 * (나) 해석기: 재질 XML `&constructor;`가 「function Object()」 글로 풀리지 않고 0x10FFFF 넘는 수 참조가 재질을 버리지 않음 · 2021 이후·2020 이하 파일의
 *     `__proto__`·`constructor`·`toString` 사전·열쇠가 제 칸으로 화면용 정보·선택 탭까지 가고 Object.prototype·객체 원형이 그대로 · `(a+)+$` 꼴 글도 한도 안 ·
 *     `?open=javascript:…`는 열지 않음.
 * (다) 실제 앱(bidi342 꼴 — 가짜 WebGL2·matchMedia·그림 틀): 「javascript:…<img src=x onerror=…><b>굵게</b>」 이름을 파일·태그·재질·그룹·장면·속성 사전에 흘려
 *     여는 중 덮개·문서 제목·탭·고른 뒤·정보·알림·최근 문서·인쇄 쪽 머리에서 글로만 보이고(img·b 요소 0·on 속성 0·주소 속성에 이름 0) 예외가 없다.
 * 위험 글은 이 jsdom 시험 파일 안 글로만 쓴다(실제 브라우저·망에서 돌리지 않는다). 기다림은 조건과 마감 시간(공용 규칙 13번), 파일 끝에 시계·가짜를 되돌린다(18·19번).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { edge, entities, face, materialXml, modelDat, skpFile, val, vertex } from '../build';
import { mfcFile, mv, squareEntities } from '../mfcwrite';
import { skpToScene } from '../../src/index';
import { parseMaterialAttrs, parseMaterialXml } from '../../src/materials';
import { createDoc, selectionEntity, type SkpDoc } from '../../src/app/doc';
import { entityInfo } from '../../src/app/entity';
import { DEFAULT_UNITS } from '../../src/app/units';
import { parseLaunch } from '../../src/app/launch';
import { sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';
import { installLocalization } from '../../src/app/i18n';
import * as filetext from '../../src/app/filetext';

const ROOT = resolve(__dirname, '../..');
const read = (f: string): string => readFileSync(join(ROOT, f), 'utf8');
const SRC = (readdirSync(join(ROOT, 'src'), { recursive: true }) as string[])
  .filter((f) => f.endsWith('.ts'))
  .map((f) => `src/${f.split(sep).join('/')}`)
  .sort();

/** 위험 이름(파일 안 글) — 주소 꼴로 시작하고 태그 둘이 든다 */
const N = 'javascript:alert(1)<img src=x onerror=alert(1)><b>굵게</b>';
const MARK = '<b>굵게</b>';

// ───────────────────────── (가) 소스 ─────────────────────────

/** HTML 자리 줄(innerHTML·insertAdjacentHTML·html: — 풀이 줄 포함) 파일별 수 — 350차 표(.runtime/r350/inject-table.md ①) */
const HTML_LINES: Record<string, number> = {
  'src/app/app.ts': 33,
  // 561차: 견주기 탭 「이전 차이」·「다음 차이」 단추(아이콘뿐)
  // 579차: 원재의 배치도 SVG(sheetSvg — 좌표와 줄 번호뿐, 파일 글 없음). 581차: 인쇄 쪽에도 같은 것(barSvg도 좌표와 줄 번호뿐)
  'src/app/barview.ts': 2,
  'src/app/compareview.ts': 1,
  'src/app/dom.ts': 2,
  // 588차: 가공 도면의 SVG(viewSvg — 좌표와 수, 앱이 붙인 이름 A · B1뿐, 파일 글 없음)
  'src/app/drawview.ts': 1,
  'src/app/exporter.ts': 2,
  // 559차: 3D 파일 저장 창 — 단추(아이콘 + 고정 이름)·닫기 아이콘
  'src/app/exportmesh.ts': 2,
  'src/app/infotab.ts': 4,
  // 571차: 이름표의 윤곽 그림 SVG(좌표와 줄 번호뿐, 파일 글 없음)
  // 619차 +1: 이름표의 QR(qr.ts의 qrPath — 칸의 좌표뿐, 글은 칸으로만 든다)
  'src/app/labelview.ts': 3,
  'src/app/measure.ts': 5,
  // 565차: 원판 배치 그림 SVG(sheetSvg — 좌표와 줄 번호뿐, 파일 글 없음)
  'src/app/nestview.ts': 1,
  'src/app/panel.ts': 7,
  // 601차: 작업장 화면의 원판 그림 SVG(nestview.ts의 sheetSvg — 좌표와 번호, 옮긴 「가구 N」뿐, 파일 글 없음)
  // 603차 +1: 조립 설명서의 단계 그림 SVG(steplay.ts의 figSvg — 좌표와 부품 번호, 묶음의 글자뿐, 파일 글 없음)
  // 612차 +1: 켜는 한 걸음의 그림(sawview.ts의 sawPic — 좌표와 부품 번호, 옮긴 「조기대 400 mm」뿐, 파일 글 없음)
  'src/app/shopview.ts': 3,
  // 622차: 칠할 데와 가릴 데의 그림(paintpaper.ts의 faceSvg — 좌표와 정해 둔 색뿐, 글 없음) — 화면과 종이
  'src/app/paintview.ts': 1,
  'src/app/paintpaper.ts': 1,
  // 623차: 문의 앞모습(hingepaper.ts의 doorSvg — 좌표와 수뿐, 이름은 넣지 않는다) — 화면과 종이
  'src/app/hingeview.ts': 1,
  'src/app/hingepaper.ts': 1,
  // 624차: 라우터의 길(routepaper.ts의 routeSvg — 좌표와 부품 번호, X · Y뿐) — 화면과 종이, 선의 본(공구의 차례로 정한 색과 점선)
  'src/app/routeview.ts': 2,
  'src/app/routepaper.ts': 1,
  // 625차: 판에 낼 구멍의 그림(좌표와 수뿐)과 위에서 본 서랍(railpaper.ts의 drawerSvg — 좌표와 수뿐, 이름은 넣지 않는다) — 화면과 종이
  'src/app/holeview.ts': 1,
  'src/app/railview.ts': 1,
  'src/app/railpaper.ts': 1,
  // 631차: 벽을 앞에서 본 그림(hangpaper.ts의 hangLay를 laySvg로 — 좌표와 수, 가구 번호뿐이고 글은 laySvg가 막는다) — 화면과 종이가 나눠 쓴다
  'src/app/hangpaper.ts': 1,
  'src/app/hangview.ts': 1,
  // 632차: 판의 그림과 앞에서 본 전선의 그림(lightpaper.ts의 boardPic · wirePic — 좌표와 수, 안정기의 차례뿐이고 이름은 그림 밖의 글로 둔다) — 화면과 종이가 나눠 쓴다
  'src/app/lightpaper.ts': 1,
  'src/app/lightview.ts': 1,
  // 633차: 위 · 앞 · 옆에서 본 그림(droppaper.ts의 dropSvgs — 좌표와 수뿐이고 이름은 그림 밖의 글로 둔다)
  'src/app/droppaper.ts': 1,
  // 634차: 앞에서 본 줄의 그림(rowpaper.ts의 rowSvg — 좌표와 수뿐이고 이름은 그림 밖의 표로 둔다)을 종이와 탭에
  'src/app/rowpaper.ts': 1,
  'src/app/rowview.ts': 1,
  // 638차: 앞에서 본 장의 칸과 선반의 그림(insideview.ts의 drawing — 좌표와 칸의 번호뿐, 이름은 넣지 않는다)
  'src/app/insideview.ts': 1,
  // 636차: 앞에서 본 앞판의 그림(frontview.ts의 picture — 좌표와 수뿐, 이름은 넣지 않는다)
  'src/app/frontview.ts': 1,
  // 630차: 칸과 가전의 그림 셋(nichepaper.ts의 placeSvgs — 좌표와 수뿐, 이름은 넣지 않는다) — 화면과 종이가 나눠 쓴다
  'src/app/nichepaper.ts': 1,
  // 627차: 위에서 본 상판(toppaper.ts의 topSvg — 좌표와 수뿐, 이름은 넣지 않는다) — 화면과 종이
  'src/app/toppaper.ts': 1,
  'src/app/topview.ts': 1,
  // 621차: 다시 만들 한 장의 자리(nestview.ts의 sheetSvg — 좌표와 번호, 옮긴 「다시」뿐, 파일 글 없음) — 화면과 종이
  'src/app/remakeview.ts': 1,
  'src/app/remakepaper.ts': 1,
  'src/app/shortcuts.ts': 1,
  // 590차: 치수 도면의 SVG(sizeSvg — 좌표와 수, 앱이 붙인 그림 이름 셋뿐, 파일 글 없음) — 탭의 미리 보기와 인쇄할 쪽
  'src/app/sizeview.ts': 2,
  // 616차: 잰 벽의 입면과 평면(fitlay.ts를 installlay.ts의 laySvg로 — 좌표와 수, 가구 번호뿐, 파일 글 없음) — 탭과 인쇄할 쪽
  // 617차: 채운 벽의 정면(installlay.ts laySvg — 글은 이스케이프해 적는다)
  'src/app/runview.ts': 1,
  'src/app/fitview.ts': 2,
  // 615차: 제안서의 정면도와 평면도(〃)
  'src/app/proposalpaper.ts': 1,
  // 603차: 조립 설명서의 SVG(〃) — 탭의 단계마다와 인쇄할 쪽의 다 된 모양 · 단계
  'src/app/stepview.ts': 3,
  // 605차: 견적서의 가구 그림(〃 — 좌표뿐, 번호도 없다)과 장면의 선 그림(글은 빼고 outerHTML) — 탭의 작은 그림과 인쇄할 쪽
  'src/app/quoteview.ts': 1,
  'src/app/quotepaper.ts': 1,
  // 604차: 만들기 전 점검의 SVG(〃 — 부품 번호와 좌표뿐) — 인쇄할 쪽의 두 부품
  'src/app/checkview.ts': 1,
  // 608차 설치도: 탭과 종이의 그림(installlay.ts laySvg — 좌표와 수, 번호, 이스케이프한 앱의 말뿐이다)
  // 609차 +1: 작업 묶음에 넣을 쪽의 그림(〃)
  'src/app/installview.ts': 3,
  'src/app/vcb.ts': 3,
};
/** HTML 자리 끼움 식(`${…}`)의 첫 이름: 아이콘 · 부르는 쪽이 고정 원문인 매개(label·paths) · 고정 상수 */
/** draw · s: 638차 insideview.ts의 drawing — 수(toFixed)로만 지은 네모와 칸의 번호 */
const SLOTS = ['GUIDE_DELETE_TEXT', 'GUIDE_HIDE_TEXT', 'GUIDE_SELECT_ALL_TEXT', 'SELECT_ALL_PATHS', 'draw', 'icon', 'label', 'paths', 's'];
/** label을 HTML 자리에 넣는 도우미와 그 첫 인자로 받는 꼴(고정 원문 — 표의 「아이콘 + label 매개」) */
const LABEL_CALLS: [file: string, call: RegExp, ok: RegExp][] = [
  ['src/app/app.ts', /\btbtn\(\s*([^,]+),/g, /^'[^']*'$|^label$/],
  ['src/app/app.ts', /\blink\(\s*([^,]+),/g, /^'[^']*'$/],
  ['src/app/app.ts', /\bmenuBtn\(\s*([^,]+),/g, /^'[^']*'$/],
  ['src/app/panel.ts', /\bact\(\s*([^,]+),/g, /^'[^']*'$|^this\.host\.isolated \? '[^']*' : '[^']*'$/],
  ['src/app/exporter.ts', /\bbtn\(\s*([^,]+),/g, /^'[^']*'$/],
  ['src/app/exportmesh.ts', /\bbtn\(\s*([^,]+),/g, /^'[^']*'$/],
];
/** new RegExp 자리: 파일 · 만드는 글(코드 상수·코드가 준 꼬리표 이름뿐) */
const REGEXPS: [string, RegExp][] = [
  ['src/materials.ts', /new RegExp\(`<\(\?:\[\\\\w-\]\+:\)\?\$\{tag\}\\\\b\(\[\^>\]\*\)>`\)/],
  ['src/materials.ts', /new RegExp\(XML_TOKEN\.source, 'g'\)/],
  // 615차: 수와 분수의 식(NUM · MIXED)은 parseLength 안의 고정 상수다
  ['src/app/units.ts', /new RegExp\(`\^\(\$\{NUM\}\) \?\(\?:'\|ft\|feet\|foot\) \?/],
  ['src/app/units.ts', /new RegExp\(`\^\$\{MIXED\} \?\(\[a-z\]\+\|"\|'\)\?\$`\)/],
];

describe('350차 (가) 소스 — HTML 자리 값 출처·이름 표 꼴·정규식', () => {
  it('HTML 자리 109줄은 표 그대로, 끼움 식은 아이콘·고정 원문 매개·고정 상수뿐, label 매개를 부르는 쪽은 모두 고정 원문', () => {
    const bad: string[] = [];
    const lines: Record<string, number> = {};
    const slots = new Set<string>();
    for (const f of SRC) {
      read(f)
        .split('\n')
        .forEach((l) => {
          const at = l.search(/innerHTML|insertAdjacentHTML|html: /);
          if (at < 0) return;
          lines[f] = (lines[f] ?? 0) + 1;
          for (const m of l.slice(at).matchAll(/\$\{\s*([A-Za-z_$][\w$]*)/g)) slots.add(m[1]!);
        });
    }
    expect(lines, '파일별 HTML 자리 줄(새 자리는 값 출처를 표에 판정한 뒤)').toEqual(HTML_LINES);
    expect(Object.values(lines).reduce((s, n) => s + n, 0)).toBe(109);
    expect([...slots].sort(), '끼움 식 이름(파일 글이 HTML 자리에 들 수 있는 새 이름이면 textContent·글 마디로)').toEqual(SLOTS);
    for (const [f, call, ok] of LABEL_CALLS) {
      const args = [...read(f).matchAll(call)].map((m) => m[1]!.trim());
      if (!args.length) bad.push(`${f} ${call.source} 부름 0`);
      for (const x of args) if (!ok.test(x)) bad.push(`${f} ${call.source}: 첫 인자 「${x}」 — 고정 원문이 아님`);
    }
    // tbtn의 label 인자는 그리기 방식 표(RENDER_MODES)의 고정 이름 한 줄뿐
    expect(read('src/app/app.ts').match(/\btbtn\(label,/g)?.length, 'tbtn(label…) 줄').toBe(1);
    expect(read('src/app/app.ts')).toContain('RENDER_MODES.map(([m, label, ico]) => [m, tbtn(label, ico,');
    // measure.ts 되돌리기 단추 그림(paths)은 고정 상수 둘
    const measure = read('src/app/measure.ts');
    expect([...measure.matchAll(/\bmake\('[^']*', \w+, (\w+),/g)].map((m) => m[1])).toEqual(['UNDO_PATHS', 'REDO_PATHS']);
    for (const c of ['UNDO_PATHS', 'REDO_PATHS', 'SELECT_ALL_PATHS']) expect(measure, c).toMatch(new RegExp(`\\nconst ${c} =\\s*'`));
    for (const c of ['GUIDE_DELETE_TEXT', 'GUIDE_HIDE_TEXT', 'GUIDE_SELECT_ALL_TEXT']) expect(measure, c).toMatch(new RegExp(`\\nexport const ${c} = '`));
    // h()의 html 칸 풀이(우리가 만든 글만)
    expect(read('src/app/dom.ts')).toContain('속성 html은 innerHTML(아이콘 SVG 등 우리가 만든 글만)');
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('파일 글 열쇠 표: XML 개체 참조 표는 Object.create(null), 속성 사전 넣기(2021 이후 해석·화면용 바꿈)는 put — new RegExp 넷은 코드 글, eval·new Function 0', () => {
    const bad: string[] = [];
    const materials = read('src/materials.ts');
    if (!/const XML_ENT: Record<string, string> = Object\.assign\(Object\.create\(null\), \{ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" \}\);/.test(materials))
      bad.push('materials.ts XML_ENT — Object.assign(Object.create(null), …)이 아님(&constructor; 꼴이 물려받은 함수로 풀림)');
    if (!/code <= 0x10ffff/.test(materials)) bad.push('materials.ts unescapeXml — 수 참조 0x10FFFF 한도 없음(String.fromCodePoint가 던져 재질을 버림)');
    const body = (src: string, head: string): string => {
      const i = src.indexOf(head);
      return i < 0 ? '' : src.slice(i, src.indexOf('\n}\n', i));
    };
    const attrList = body(read('src/vffcommon.ts'), 'export function readAttrList(');
    if (!attrList) bad.push('vffcommon.ts readAttrList 없음');
    if (/entries\[key\] =|\[name\] = entries/.test(attrList)) bad.push('vffcommon.ts readAttrList — 파일 글 열쇠를 대괄호 넣기로(__proto__가 원형을 바꿈)');
    if (!attrList.includes('put(entries, key, v);') || !attrList.includes('put((out ??= {}), name, entries);')) bad.push('vffcommon.ts readAttrList — put 넣기 없음');
    const metaDicts = body(read('src/scene-meta.ts'), 'export function attrDictsMeta(');
    if (!metaDicts) bad.push('scene-meta.ts attrDictsMeta 없음');
    if (/o\[k\] =|out\[name\] =/.test(metaDicts)) bad.push('scene-meta.ts attrDictsMeta — 파일 글 열쇠를 대괄호 넣기로');
    if (!metaDicts.includes('put(o, k, attrValueMeta(v, units));') || !metaDicts.includes('put(out, name, o);')) bad.push('scene-meta.ts attrDictsMeta — put 넣기 없음');
    for (const f of ['src/vffcommon.ts', 'src/scene-meta.ts', 'src/mfcmodel.ts', 'src/materials.ts'])
      if (!/function put<T>\(o: Record<string, T>, k: string, v: T\): void \{\n {2}Object\.defineProperty\(o, k, \{ value: v, enumerable: true, writable: true, configurable: true \}\);\n\}/.test(read(f))) bad.push(`${f} — put(defineProperty) 도우미 꼴이 다름`);
    // new RegExp·eval·new Function
    const seen: string[] = [];
    for (const f of SRC)
      read(f)
        .split('\n')
        .forEach((l, i) => {
          if (/^\s*(\/\/|\*)/.test(l)) return;
          if (/\beval\(|new Function\(/.test(l)) bad.push(`${f}:${i + 1} eval·new Function`);
          if (!l.includes('new RegExp(')) return;
          seen.push(f);
          if (!REGEXPS.some(([file, re]) => file === f && re.test(l))) bad.push(`${f}:${i + 1} 표에 없는 new RegExp(파일 글로 만들지 않는지 판정한 뒤 표에): ${l.trim().slice(0, 120)}`);
        });
    expect(seen.sort()).toEqual(REGEXPS.map(([f]) => f).sort());
    // materials.ts tagAttrs의 꼬리표 이름은 코드 글뿐
    expect([...materials.matchAll(/tagAttrs\([^,]+, '(\w+)'\)/g)].map((m) => m[1]).sort()).toEqual(['image', 'material', 'texture']);
    expect(materials.match(/tagAttrs\(/g)?.length, 'tagAttrs 부름(정의 하나 + 셋)').toBe(4);
    expect(bad, bad.join('\n')).toEqual([]);
  });
});

// ───────────────────────── (나) 해석기 ─────────────────────────

/** Object.prototype의 자기 열쇠(시험 앞뒤로 같아야) */
const protoKeys = (): string[] => Object.getOwnPropertyNames(Object.prototype).sort();
/** 자기 칸 값(물려받은 것은 undefined) */
const own = (o: unknown, k: string): unknown => (o && typeof o === 'object' ? Object.getOwnPropertyDescriptor(o, k)?.value : undefined);

/** 한 변 1인 정사각형 면 하나(2021 이후 꼴 — matattrs 꼴) */
function vffSquare(attrs: Parameters<typeof entities>[1]['attrs']): Uint8Array {
  const P: [number, number][] = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  const root = entities(0, {
    vertices: P.map(([x, y], i) => vertex(100 + i, x, y, 0)),
    edges: [0, 1, 2, 3].map((i) => edge(104 + i, 100 + i, 100 + ((i + 1) % 4))),
    faces: [face(108, [0, 0, 1, 0], [[0, 1, 2, 3].map((i) => [104 + i, false] as [number, boolean])], { material: 1 })],
    attrs,
  });
  return skpFile(modelDat({ materials: [[1, '색']], root }), { materials: [['색', materialXml('색', [10, 20, 30])]] });
}

/** 모형 속성 사전(화면용 — meta.attributes[meta.modelAttrs]) */
function modelDicts(scene: ReturnType<typeof skpToScene>): Record<string, unknown> {
  const m = scene.meta as Record<string, unknown>;
  expect(typeof m.modelAttrs, '모형 속성 차례').toBe('number');
  return (m.attributes as Record<string, unknown>[])[m.modelAttrs as number]!;
}

/** 프로토타입 이름 사전·열쇠: 제 칸으로 있고 값은 함수가 아니며 객체 원형은 그대로 */
function checkDicts(where: string, dicts: Record<string, unknown>, bad: string[]): void {
  if (Object.getPrototypeOf(dicts) !== Object.prototype) bad.push(`${where}: 사전 모음의 원형이 바뀜`);
  const names = Object.keys(dicts).sort();
  if (names.join('|') !== ['__proto__', 'd'].join('|')) bad.push(`${where}: 사전 이름 ${JSON.stringify(names)} — __proto__·d여야`);
  const p = own(dicts, '__proto__');
  if (!p || typeof p !== 'object') bad.push(`${where}: 사전 「__proto__」가 제 칸이 아님`);
  else {
    if (Object.keys(p).sort().join('|') !== '__proto__|constructor') bad.push(`${where}: 「__proto__」 사전 열쇠 ${JSON.stringify(Object.keys(p))}`);
    if (own(p, '__proto__') !== N || own(p, 'constructor') !== N) bad.push(`${where}: 「__proto__」 사전 값이 다름`);
  }
  const d = own(dicts, 'd');
  if (!d || typeof d !== 'object') bad.push(`${where}: 사전 「d」 없음`);
  else {
    if (Object.getPrototypeOf(d) !== Object.prototype) bad.push(`${where}: 사전 「d」의 원형이 바뀜`);
    const want = new Map<string, unknown>([
      ['__proto__', 1],
      ['toString', N],
      ['valueOf', 2],
      ['hasOwnProperty', N],
    ]);
    for (const [k, w] of want) {
      const v = own(d, k);
      if (typeof v === 'function') bad.push(`${where}: 「d」.${k}가 함수(물려받은 값)`);
      if (v !== w) bad.push(`${where}: 「d」.${k} = ${String(v).slice(0, 40)} — ${String(w)}이어야`);
    }
  }
}

/** 2021 이후 꼴 속성 사전 명세(사전 「__proto__」와 「d」) */
const VFF_ATTRS: Parameters<typeof entities>[1]['attrs'] = [
  [
    '__proto__',
    [
      ['__proto__', val.str(N)],
      ['constructor', val.str(N)],
    ],
  ],
  [
    'd',
    [
      ['__proto__', val.i32(1)],
      ['toString', val.str(N)],
      ['valueOf', val.i32(2)],
      ['hasOwnProperty', val.str(N)],
    ],
  ],
];

describe('350차 (나) 해석기 — 파일 글 열쇠·개체 참조·정규식·주소', () => {
  it('재질 XML: &constructor;·0x10FFFF 넘는 수 참조는 적힌 글 그대로(함수 글·던짐 0), 알려진 참조는 풀림 — 이름·속성 사전 이름·열쇠·값', () => {
    const bad: string[] = [];
    const before = protoKeys();
    const raw = `&amp; &#x263A; &#x110000; &#99999999999; &constructor; &tostring;`;
    const want = `& ${String.fromCodePoint(0x263a)} &#x110000; &#99999999999; &constructor; &tostring;`;
    const xml = materialXml('X', [1, 2, 3]).replace('name="X"', `name="${raw}"`);
    let info: ReturnType<typeof parseMaterialXml> = null;
    try {
      info = parseMaterialXml(xml);
    } catch (e) {
      bad.push(`재질 XML이 던짐: ${String(e)}`);
    }
    if (info?.name !== want) bad.push(`재질 이름 「${String(info?.name).slice(0, 60)}」 — 「${want}」이어야`);
    if (/function|native code/.test(String(info?.name))) bad.push('재질 이름이 물려받은 함수 글');
    const block =
      '<n0:AttributeDictionaries count="1">' +
      `<n0:AttributeDictionary name="&constructor;" count="2"><n0:Attribute key="&constructor;" type="10">${raw}</n0:Attribute>` +
      '<n0:Attribute key="__proto__" type="10">&constructor;</n0:Attribute></n0:AttributeDictionary></n0:AttributeDictionaries>';
    let dicts: ReturnType<typeof parseMaterialAttrs> = undefined;
    try {
      dicts = parseMaterialAttrs(block);
    } catch (e) {
      bad.push(`속성 사전 블록이 던짐: ${String(e)}`);
    }
    const d = own(dicts!, '&constructor;');
    if (!d) bad.push(`속성 사전 이름 「&constructor;」 없음: ${JSON.stringify(Object.keys(dicts ?? {}))}`);
    if (own(d, '&constructor;') !== want) bad.push(`속성 값 「${String(own(d, '&constructor;')).slice(0, 60)}」`);
    if (own(d, '__proto__') !== '&constructor;') bad.push(`__proto__ 열쇠 값 「${String(own(d, '__proto__')).slice(0, 60)}」`);
    expect(protoKeys()).toEqual(before);
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('2021 이후·2020 이하 파일: __proto__·constructor·toString·valueOf 사전·열쇠가 제 칸으로 화면용 정보와 선택 탭까지(원형·Object.prototype 그대로)', () => {
    const bad: string[] = [];
    const before = protoKeys();
    const vff = skpToScene(vffSquare(VFF_ATTRS), { name: 'vff.skp', outline: true });
    checkDicts('2021 이후 화면용', modelDicts(vff), bad);
    const mfc = skpToScene(
      mfcFile({
        schemas: 'v20',
        rootAttrs: [
          [
            '__proto__',
            [
              ['__proto__', mv.str(N)],
              ['constructor', mv.str(N)],
            ],
          ],
          [
            'd',
            [
              ['__proto__', mv.i32(1)],
              ['toString', mv.str(N)],
              ['valueOf', mv.i32(2)],
              ['hasOwnProperty', mv.str(N)],
            ],
          ],
        ],
        root: squareEntities(),
      }),
      { name: 'mfc.skp', outline: true },
    );
    checkDicts('2020 이하 화면용', modelDicts(mfc), bad);
    // 선택 탭(고른 것 없음 = 모형)의 속성 사전 목록
    for (const [where, scene] of [
      ['2021 이후', vff],
      ['2020 이하', mfc],
    ] as const) {
      const info = entityInfo(selectionEntity(createDoc(`${where}.skp`, 1, { scene, ms: 1 })), DEFAULT_UNITS, 1);
      const list = info.dicts.map((x) => `${x.name}:${x.entries.map(([k]) => k).join(',')}`).sort();
      if (list.join('|') !== ['__proto__:__proto__,constructor', 'd:__proto__,hasOwnProperty,toString,valueOf'].join('|')) bad.push(`${where} 선택 탭 사전 ${JSON.stringify(list)}`);
    }
    expect(({} as Record<string, unknown>).polluted, '오염 0').toBeUndefined();
    expect(protoKeys(), 'Object.prototype 새 열쇠 0').toEqual(before);
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('`(a+)+$` 꼴 이름·값도 해석 한도 안(파일 글로 만드는 정규식 0), ?open=javascript:·data:는 열지 않고 태그 꼴 이름은 이름 글로', () => {
    const evil = `(a+)+$${'a'.repeat(5_000)}!`;
    const xml = materialXml(evil, [1, 2, 3]).replace('</materialDocument>', `<n0:AttributeDictionaries count="1"><n0:AttributeDictionary name="${evil}" count="1"><n0:Attribute key="${evil}" type="10">${evil}</n0:Attribute></n0:AttributeDictionary></n0:AttributeDictionaries></materialDocument>`);
    const t0 = performance.now();
    for (let i = 0; i < 20; i++) parseMaterialXml(xml);
    skpToScene(vffSquare([[evil, [[evil, val.str(evil)]]]]), { name: `${evil}.skp`, outline: true });
    expect(performance.now() - t0, '재질 XML 스무 번·파일 하나 해석').toBeLessThan(2_000);
    expect(parseMaterialXml(xml)?.name).toBe(evil);
    const base = 'https://example.test/opencad-skp/';
    for (const q of ['?open=javascript:alert(1)', '?open=JavaScript:alert(1)', '?open=data:text/html,%3Cb%3Ex%3C/b%3E', '?open=vbscript:x']) expect(parseLaunch(q, base).kind, q).toBe('error');
    // 같은 출처 주소의 태그 꼴 파일 이름은 이름 글 그대로(빗금은 경로를 나누므로 닫는 꼬리표 없는 이름으로)
    const tagged = 'javascript:alert(1)<img src=x onerror=alert(1)>';
    const named = parseLaunch(`?open=${encodeURIComponent(`./${tagged}.skp`)}`, base);
    expect(named.kind === 'url' ? named.name : named.kind).toBe(`${tagged}.skp`);
  });
});

// ───────────────────────── (다) 실제 앱(bidi342 꼴) ─────────────────────────

/** matchMedia 흉내(넓은 화면 — change는 내지 않는다) */
class FakeMql {
  onchange = null;
  constructor(readonly media: string) {}
  get matches(): boolean {
    return false;
  }
  addEventListener(): void {}
  removeEventListener(): void {}
  addListener(): void {}
  removeListener(): void {}
  dispatchEvent(): boolean {
    return true;
  }
}
const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
/** 그림 틀(시각은 고정 값 — 진짜 시계를 앱에 넘기지 않는다) */
function frame(): void {
  const due = [...frames.values()];
  frames.clear();
  for (const cb of due) cb(0);
}
/** DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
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
      frame();
      quiet = changed ? 0 : quiet + 1;
    }
  } finally {
    watch.disconnect();
  }
}
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      frame();
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

interface Inner {
  doc: SkpDoc | null;
  viewer: { canvas: HTMLCanvasElement; dispose(): void } | null;
  measureTool: { dispose(): void } | null;
  recentCard: HTMLElement;
  recentList: HTMLElement;
  panel: { show(d: SkpDoc | null): void };
  recentRow(e: { id: string; name: string; size: number; time: number }, now: number): HTMLElement;
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setPanelOpen(on: boolean): void;
  setBusy(name: string | null, fraction?: number, stage?: string): void;
  select(sel: { kind: 'node'; index: number } | null): void;
  showNotice(kind: 'error', title: filetext.Mixed, text: string): boolean;
  stopSlideshow(): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
/** 고정 시각(최근 문서 줄 — 앱에 진짜 시계를 넘기지 않는다) */
const NOW = Date.UTC(2026, 11, 4, 12, 0, 0);

/** 예제 장면의 이름 칸(윗단계 그룹과 그 첫 자식·새 태그·첫 재질·첫 장면)·모형 속성 사전(이름·열쇠·값)을 위험 이름으로 — 파일 이름도(bidi342 docNamed 꼴) */
function docNamed(file: string): { d: SkpDoc; root: number } {
  const scene = skpToScene(SAMPLE, { name: file, outline: true });
  const m = scene.meta as unknown as Record<string, unknown>;
  const tree = m.tree as { names: string[]; parent: Int32Array };
  const root = [...tree.parent.keys()].find((i) => tree.parent[i] === -1 && tree.parent.includes(i))!;
  tree.names[root] = N;
  tree.names[tree.parent.indexOf(root)] = N;
  for (const o of (m.outline as Record<string, unknown>[] | undefined) ?? []) if (o.node === root) o.name = N;
  (m.tagStats as Record<string, unknown>[]).push({ name: N, faces: 1, edges: 1, visible: true, folder: -1 });
  (m.materialStats as Record<string, unknown>[])[0]!.name = N;
  (m.pages as Record<string, unknown>[])[0]!.name = N;
  const d = createDoc(file, SAMPLE.length, { scene, ms: 12 });
  d.attributes = [...d.attributes, { [N]: { [N]: N } }];
  d.modelAttrs = d.attributes.length - 1;
  return { d, root };
}

const brief = (el: Element): string => `${el.localName}${el.id ? `#${el.id}` : el.getAttribute('class') ? `.${el.getAttribute('class')!.trim().split(/\s+/)[0]}` : ''}`;
const URL_ATTRS = ['href', 'src', 'action', 'formaction', 'xlink:href', 'poster', 'data'];
const TEXT_ATTRS = ['title', 'aria-label', 'aria-description', 'alt', 'placeholder'];

/** 지금 문서 전체: 파일 글이 요소·사건 속성·주소로 해석된 흔적은 bad에, 글로 보인 자리 수를 돌려준다 */
function audit(state: string, bad: Set<string>): number {
  let seen = document.title.includes(MARK) ? 1 : 0;
  for (const el of document.querySelectorAll('*')) {
    for (const at of el.attributes) {
      if (/^on/i.test(at.name)) bad.add(`${state}: ${brief(el)}에 사건 속성 ${at.name}`);
      if (URL_ATTRS.includes(at.name) && /alert\(1\)|onerror|javascript:/i.test(at.value)) bad.add(`${state}: ${brief(el)}[${at.name}]에 파일 글 「${at.value.slice(0, 40)}」`);
      if (TEXT_ATTRS.includes(at.name) && at.value.includes(MARK)) seen++;
    }
    if (el.localName === 'img' && el.getAttribute('src') === 'x') bad.add(`${state}: 파일 글이 img 요소로 해석됨(${brief(el.parentElement ?? el)} 안)`);
    if (el.localName === 'b' && el.textContent === '굵게') bad.add(`${state}: 파일 글이 b 요소로 해석됨(${brief(el.parentElement ?? el)} 안)`);
  }
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) if ((n.nodeValue ?? '').includes(MARK)) seen++;
  return seen;
}

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;
let dispose: (() => void) | undefined;
let printImage: (b: Blob, title: string) => void;

describe('350차 (다) 실제 앱 — 위험 이름은 글로만 보인다', () => {
  beforeAll(async () => {
    // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다(인쇄 쪽 걷기 등 — 19번 공용 설정과 함께)
    for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
    // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — bidi342와 같은 모듈, 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/picklist'), import('../../src/app/scenecam')]) await m;
    printImage = (await import('../../src/app/exporter')).printImage;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    vi.stubGlobal('matchMedia', (q: string) => new FakeMql(q));
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      frames.set(++frameId, cb);
      return frameId;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => void frames.delete(id));
    const gls = new WeakMap<HTMLCanvasElement, unknown>();
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string) {
      if (type === 'webgl2') {
        if (!gls.has(this)) gls.set(this, new FakeGL(this));
        return gls.get(this);
      }
      return type === '2d' ? fake2d() : null;
    } as typeof getContext;
    undo.push(() => (HTMLCanvasElement.prototype.getContext = getContext));
    if (typeof Element.prototype.scrollIntoView !== 'function') {
      Element.prototype.scrollIntoView = () => {};
      undo.push(() => Reflect.deleteProperty(Element.prototype, 'scrollIntoView'));
    }
    // 인쇄 쪽(임시 주소·인쇄 창 — jsdom에 없음)
    const u = URL as unknown as Record<string, unknown>;
    const saved = [u.createObjectURL, u.revokeObjectURL];
    u.createObjectURL = (): string => 'blob:r350/1';
    u.revokeObjectURL = (): void => undefined;
    undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = saved));
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    undo.push(() => print.mockRestore());
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onError);
    undo.push(() => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onError);
    });
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    a = app as unknown as Inner;
    dispose = await installLocalization(root);
    expect(await a.ensureViewer()).toBe(true);
    await until(() => !!a.measureTool, '측정 도구를 만드는 중');
    await settle();
  });
  afterAll(() => {
    a?.stopSlideshow();
    a?.measureTool?.dispose();
    a?.viewer?.dispose();
    dispose?.();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.splice(0).reverse()) f();
    // 공용 규칙 19번: matchMedia·그림 틀·ResizeObserver 가짜를 되돌린다
    vi.unstubAllGlobals();
    frames.clear();
    for (const s of spies.splice(0)) {
      for (const r of s.mock.results)
        if (r.type === 'return') {
          clearTimeout(r.value as ReturnType<typeof setTimeout>);
          clearInterval(r.value as ReturnType<typeof setInterval>);
        }
      s.mockRestore();
    }
  });

  it('여는 중 덮개·문서 제목·장면 탭·태그·재질·구성(나무·찾기)·고른 뒤·모형 속성 사전·정보 탭·알림·최근 문서·인쇄 쪽 머리', async () => {
    const bad = new Set<string>();
    const errs = uncaught.length;
    const before = protoKeys();
    const file = `${N}.skp`;
    const seen: [string, number][] = [];
    const look = (state: string): void => void seen.push([state, audit(state, bad)]);
    a.setBusy(file, 0.25, '읽는 중');
    await settle();
    look('여는 중 덮개');
    a.setBusy(null);
    const { d, root } = docNamed(file);
    await a.setDoc(d);
    a.setPanelOpen(false);
    await settle();
    look('문서 연 뒤(제목·제목 막대·장면 탭)');
    a.setPanelOpen(true);
    d.expanded.add(root);
    for (const [tab, state] of [
      ['tags', '태그·재질 탭'],
      ['outline', '구성 탭(나무)'],
      ['entity', '선택 탭(고른 것 없음 — 모형 속성 사전)'],
    ] as const) {
      d.panelTab = tab;
      a.panel.show(d);
      await settle();
      look(state);
    }
    d.panelTab = 'outline';
    d.outlineQuery = '굵게';
    a.panel.show(d);
    await settle();
    look('구성 탭(찾기 경로)');
    d.outlineQuery = '';
    a.select({ kind: 'node', index: root });
    d.panelTab = 'entity';
    a.panel.show(d);
    await settle();
    look('고른 뒤(상태 막대·선택 탭)');
    a.setPanelOpen(false);
    await settle();
    look('고른 것 카드');
    a.setPanelOpen(true);
    a.select(null);
    d.panelTab = 'info';
    a.panel.show(d);
    await settle();
    look('정보 탭');
    a.showNotice('error', filetext.mix`"${filetext.fileText(file)}" 파일을 열지 못했습니다`, '');
    await settle();
    look('알림');
    a.recentCard.hidden = false;
    a.recentList.replaceChildren(a.recentRow({ id: `${file}:1`, name: file, size: 1, time: NOW - 60_000 }, NOW));
    await settle();
    look('최근 문서 줄');
    a.recentList.replaceChildren();
    a.recentCard.hidden = true;
    printImage(new Blob([new Uint8Array(4)], { type: 'image/png' }), file);
    look('인쇄 쪽 머리');
    window.dispatchEvent(new Event('afterprint'));
    await settle();
    for (const [state, n] of seen) if (!n) bad.add(`시험 틀: ${state} — 이름이 글로 보인 자리 0`);
    expect([...bad], `어긴 것 ${bad.size}\n${[...bad].join('\n')}`).toEqual([]);
    expect(protoKeys(), 'Object.prototype 새 열쇠 0').toEqual(before);
    expect(uncaught.slice(errs), '잡히지 않은 예외 없음').toEqual([]);
  });
});
