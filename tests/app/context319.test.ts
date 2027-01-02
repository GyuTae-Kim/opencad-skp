// @vitest-environment jsdom
/**
 * 319차: 맥락 바뀜 없이 감사(WCAG 3.2.1 초점·3.2.2 입력 — NC 305·STEP 316·DWG 427차와 같은 주제).
 * 키보드·화면 낭독기·스위치 사용자는 칸을 차례로 지나가며(Tab·화살표) 무엇이 있는지 본다 — 초점이 닿기만 해도·값을 하나 고르기만 해도
 * 문서·장면(카메라 날기)·패널 탭·메뉴·창이 바뀌거나 초점이 옮겨지면 길을 잃는다.
 * (가) 초점만으로 큰 일 0(초점 줄 강조·칸 글 고르기·Tab 차례 옮기기·떠난 메뉴 닫기는 지킴), (나) 값만으로(체크·범위 칸·찾기 칸) 그 칸이 맡은 표시 밖 바뀜 0,
 * (라) 탭·메뉴·나무에서 화살표는 초점만(APG 손으로 고르기 — 장면 탭이 화살표로 카메라를 날리지 않음), (마) 닫힌 select 0,
 * 그리고 누름(click·Enter)으로는 지금처럼 고른다(고치는 길이 누름 흐름을 바꾸지 않음 — 이번 차수는 어긴 것 0이라 고침 없음).
 * 표 전체는 .runtime/r319/progress.md. 실제 앱(가짜 WebGL2·넓은 마우스 화면 가짜 미디어 질의 — gestures318 꼴), 기다림은 조건과 마감 시간(공용 규칙 13번),
 * 파일 끝에 가짜·시계를 되돌린다(공용 규칙 18번).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { LAYOUT_KEY } from '../../src/app/layout';
import { SkpViewerApp } from '../../src/app/app';

const ROOT = resolve(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');

/** 어긴 것 목록(시험이 어긴 것 전체를 메시지로 낸다) */
function checker(): { see(what: string, ok: boolean): void; bad: string[] } {
  const bad: string[] = [];
  return { bad, see: (what, ok) => void (ok || bad.push(what)) };
}

// ───────────────────────── (ㄱ) 소스 글 ─────────────────────────

/** src/app 아래 .ts 파일(src/app 기준 경로) */
const APP_FILES = (readdirSync(join(ROOT, 'src/app'), { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => f.split(sep).join('/'));
/** 초점 사건을 듣는 줄(addEventListener 글·[대상, 사건] 짝) */
const FOCUS_LISTEN = /(?:add|remove)EventListener\((['"`])(?:focus|focusin|focusout)\1|,\s*(['"`])(?:focus|focusin|focusout)\2\]/;
/**
 * 판정한 초점 듣기(progress.md 표 F1~F6): 파일과 줄 꼴 — 새 초점 듣기가 생기면 3.2.1 판정(초점만으로 큰 일이 없는지)을 표에 더한 뒤 여기에 더한다
 */
const FOCUS_JUDGED: [string, string, RegExp][] = [
  ['F1 겹친 것 목록 줄 초점 = 미리 강조만(고르기·카메라 그대로)', 'picklist.ts', /^\s*b\.addEventListener\('focus', \(\) => this\.previewItem\(it\)\);$/],
  ['F2 측정값 칸 초점 = 칸 글 고르기', 'vcb.ts', /^\s*this\.input\.addEventListener\('focus', \(\) => \{$/],
  ['F3 나무 focusin = Tab 차례(rove)만', 'infotab.ts', /^\s*box\.addEventListener\('focusin', \(e\) => \{$/],
  ['F4 측정 띠 칸 focusin = 화면 자판 위로 올림', 'measure.ts', /^\s*const ons: \[EventTarget, string\]\[\] = \[\[vv, 'resize'\], \[vv, 'scroll'\], \[host, 'focusin'\]\];$/],
  ['F5 띄운 메뉴 바깥 focusin = 그 메뉴 닫기(초점 그대로)', 'kbd.ts', /^\s*window\.addEventListener\('focusin', away, true\);$/],
  ['F5 뗌', 'kbd.ts', /^\s*window\.removeEventListener\('focusin', away, true\);$/],
  ['F6 알림 띄운 단추 focusout = 알림 시간 다시 재기', 'flash.ts', /^\s*el\.ownerDocument\.addEventListener\('focusout', \(e\) => \{$/],
];

describe('319차 (ㄱ) 소스 글 — 초점 듣기 표·닫힌 select 0·화살표는 초점만', () => {
  it('(가) src/app의 초점 듣기는 판정한 일곱 줄뿐이다(초점만으로 큰 일 — 메뉴 열기·장면·탭·카메라·창 — 이 새로 생기면 3.2.1 판정 뒤 표에)', () => {
    const c = checker();
    const seen = new Set<string>();
    for (const f of APP_FILES)
      read(`src/app/${f}`)
        .split('\n')
        .forEach((line, i) => {
          if (!FOCUS_LISTEN.test(line) || /^\s*(\/\/|\*)/.test(line)) return;
          const hit = FOCUS_JUDGED.find(([, file, re]) => file === f && re.test(line));
          if (hit) seen.add(hit[0]);
          else c.see(`src/app/${f}:${i + 1} 판정하지 않은 초점 듣기: ${line.trim()}`, false);
        });
    for (const [what] of FOCUS_JUDGED) c.see(`표의 「${what}」 줄이 없음(옮겼으면 표를 맞춘다)`, seen.has(what));
    // F1의 미리 강조는 앱 강조·코어 덧그림만(고르기·카메라·패널을 바꾸지 않는다)
    const pick = read('src/app/picklist.ts');
    const preview = pick.slice(pick.indexOf('  private previewItem('), pick.indexOf('  private onDown('));
    c.see('F1 previewItem 몸이 고르기(choose)·카메라·패널을 부름', preview.length > 0 && !/\.choose\(|setCamera|applyPage|panelTab|\.focus\(/.test(preview));
    const app = read('src/app/app.ts');
    c.see('F1 앱 미리 강조는 paintSelection(문서의 고른 것·패널·상태 줄 그대로)', app.includes('preview: (sel) => this.paintSelection(sel),'));
    expect(c.bad, c.bad.join('\n')).toEqual([]);
  });

  /**
   * 561차: 그림 저장 창의 「축척」·「종이」(printscale.ts) — change는 그 창의 칸과 알림 글만 다시 셈하고 초점·카메라·문서를 바꾸지 않는다
   * (거듭 와도 마지막 것만 남음, 인쇄는 단추로). 아래가 듣는 몸이 그것뿐인지 본다
   * 566차: 재단 배치 묶음의 「90° 돌리기」(nestview.ts) — change는 고른 값을 적고 접는 머리의 고친 수만 다시 적는다(배치는 단추로). 568차: 부품마다의 「90° 돌리기」도 같다
   * 571차: 이름표 인쇄의 「종이」(labelview.ts) — change는 고른 값을 적고 까닭 글을 거두고 장수와 첫 이름표의 본만 다시 그린다(인쇄는 단추로)
   * 588차: 가공 도면의 「종이」와 「재는 기준」(drawview.ts) — change는 고른 값을 적기만 한다(인쇄는 단추로)
   * 589차: 조립 그림의 「종이」(apartview.ts)도 같다
   * 590차: 치수 도면의 「종이」와 「앞으로 볼 쪽」(sizeview.ts) — change는 고른 값을 적고 그 칸 아래의 그림과 크기의 글만 다시 그린다(초점과 다른 칸은 그대로, 인쇄와 저장은 단추로)
   * 592차: 치수 도면의 「그릴 가구」와 조립 그림의 「볼 가구」(고를 것을 채우는 데는 furnview.ts unitOptions — 듣기는 없다) — change는 그 칸 아래의 그림이나 3D 보기에 보일 가구만 바꾼다(초점과 다른 칸은 그대로). 앞으로 볼 쪽은 고른 가구의 것을 적는다
   * 599차: 재단 의뢰표의 서식 · 칸마다의 넣을 것 · 줄과 시트와 적는 법 · 볼 시트(orderview.ts) — change는 고른 값을 적고 표의 앞줄을 다시 쓴다. 칸을 더하거나 없애는 것은 다시 그리고 그 칸에 초점을 되돌린다
   * 600차: 업체 견본의 시트 · 머리 줄 · 칸마다의 넣을 것(ordersample.ts)과 도면 한 벌의 종이 · 놓을 수 · 그림 · 축척 · 방향(sheetsview.ts) — change는 고른 값을 적고 그 묶음을 다시 쓴 뒤 그 칸에 초점을 되돌린다. 서식을 만드는 것과 인쇄는 단추로
   * 601차: 작업장의 「3D에서 숨길 단계」(shopview.ts) — change는 고른 단계를 적고, 숨기는 중이면 3D의 보이기만 다시 맞춘다
   * 608차: 설치도의 「무엇으로 볼지」와 「종이」(installview.ts) — 고르면 벽과 놓을 것을 다시 재어 그림과 차례를 바꾸고, 초점은 그 칸에 그대로다. 종이는 고른 값을 적기만 한다(인쇄는 단추로)
   * 627차: 상판을 나누고 잇기의 결의 쪽 · 귀를 맞대는 법 · 이음의 자리(topview.ts) — 고르면 그 값을 적고 그 아래의 답만 다시 그리며 초점은 그 칸에 그대로다. 「그래도 나눌 판」은 고른 판의 칸을 아래에 더하고 그 첫 단추로 간다(고르기 전까지는 빈 값이라 화살표로 지나가지 않게 한 번에 하나만 더한다)
   * 606차: 포장과 출고의 싸는 법(loadview.ts) — 고르면 묶음을 다시 나눠 그 아래의 목록만 바뀌고, 초점은 그 칸에 그대로다. 607차: 손으로 옮긴 부품이 있으면 제자리로 돌리고 그렇다고 말한다. 옮길 묶음 · 부품 · 개수 · 놓을 묶음은 고른 것을 적고 나머지 칸의 고를 것만 바꾼다(옮기는 것은 단추로)
   * 605차: 견적서의 고르는 칸들(quoteview.ts) — 고른 값을 적고 금액을 다시 쓴다. 「하나의 값」과 「부가세」는 그 칸에 딸린 값의 칸이 생기거나 없어져 다시 그리지만 초점은 그 칸에 그대로다
   * 604차: 만들기 전 점검의 문마다의 「경첩 쪽」과 「종이」(checkview.ts) — change는 고른 쪽으로 다시 점검해 그 아래의 줄만 바꾸고(칸은 그대로다), 종이는 고른 값을 적기만 한다
   * 603차: 조립 설명서의 「설명할 가구」와 「종이」(stepview.ts) — change는 보일 가구를 바꿔 그 칸 아래의 단계만 다시 그리고, 종이는 고른 값을 적기만 한다(인쇄는 단추로)
   * 598차: 재료비 셈의 「통화」(costview.ts) — change는 고른 기호를 적고 금액의 글을 다시 쓴다(값과 초점은 그대로)
   * 591차: 작업 묶음의 「종이」와 「가공 도면을 재는 기준」(packview.ts) — change는 고른 값을 적고 그 아래의 상태 글만 다시 쓴다(인쇄는 단추로)
   */
  /** 593차: 위의 종이들과 돌리기, 재는 기준은 고른 값을 이 브라우저에도 적는다(paperstore.ts · keep.ts). 이름표의 「찍는 차례」 — change는 고른 값을 적고 장수와 첫 이름표의 본만 다시 그린다 */
  const SELECTS = ['printscale.ts', 'nestview.ts', 'labelview.ts', 'drawview.ts', 'apartview.ts', 'sizeview.ts', 'packview.ts', 'furnview.ts', 'costview.ts', 'orderview.ts', 'ordersample.ts', 'sheetsview.ts', 'shopview.ts', 'stepview.ts', 'checkview.ts', 'quoteview.ts', 'loadview.ts', 'installview.ts', 'poolview.ts', 'stockview.ts', 'matchview.ts', 'setsview.ts', 'resizeview.ts', 'finishview.ts', 'runview.ts', 'proposalview.ts', 'fitview.ts', 'leadview.ts', 'paintview.ts', 'hingeview.ts', 'routeview.ts', 'holeview.ts', 'railview.ts', 'topview.ts', 'nicheview.ts', 'hangview.ts', 'lightview.ts', 'dropview.ts', 'rowview.ts', 'frontview.ts', 'doorview.ts', 'insideview.ts'];
  it('(마)·(라) 닫힌 select 0(3.2.2로 판정한 둘 밖), 목록 이동(listKeys)은 초점만 옮기고 누르지 않는다, 장면 탭·패널 탭은 손으로 고르기(APG)', () => {
    const c = checker();
    for (const f of APP_FILES) {
      const s = read(`src/app/${f}`);
      c.see(`src/app/${f}: select 칸(닫힌 select ↑↓가 change를 거듭 낼 수 있음 — 3.2.2 판정 뒤 표에)`, SELECTS.includes(f) || !/h\((['"`])select\1|HTMLSelectElement|createElement\((['"`])select\2/.test(s));
    }
    const paper = read('src/app/printscale.ts');
    for (const k of ['scale', 'paper']) c.see(`printscale.ts: ${k}의 change가 고른 값 적기·refresh 밖의 일을 함`, new RegExp(`\\b${k}\\.addEventListener\\('change', \\(\\) => \\{\\n\\s*choice\\.${k} = ${k}\\.value;\\n\\s*this\\.refresh\\(\\);\\n\\s*\\}\\);`).test(paper));
    c.see('nestview.ts: turn의 change가 고른 값 적기·고친 수 밖의 일을 함', /turn\.addEventListener\('change', \(\) => \{\n\s*o\.turn = turn\.value as OwnBoard\['turn'\];\n\s*count\(\);\n\s*\}\);/.test(read('src/app/nestview.ts')));
    c.see('nestview.ts: 부품마다의 pick의 change가 고른 값 적기·고친 수 밖의 일을 함', /pick\.addEventListener\('change', \(\) => \{\n\s*if \(pick\.value\) turns\.set\(keys\[k\]!, pick\.value as TurnPick\);\n\s*else turns\.delete\(keys\[k\]!\);\n\s*this\.host\.turned\?\.\(\);\n\s*count\(\);\n\s*\}\);/.test(read('src/app/nestview.ts')));
    c.see('labelview.ts: by의 change가 고른 값 적기·장수와 본 밖의 일을 함', /by\.addEventListener\('change', \(\) => \{\n\s*pick\.by = by\.value === 'unit';\n\s*update\(\);\n\s*\}\);/.test(read('src/app/labelview.ts')));
    c.see('labelview.ts: paper의 change가 고른 값 적기·까닭 거두기·장수와 본 밖의 일을 함', /paper\.addEventListener\('change', \(\) => \{\n\s*v\.paper = paper\.value;\n\s*calm\(\);\n\s*update\(\);\n\s*\}\);/.test(read('src/app/labelview.ts')));
    c.see('drawview.ts: pick의 change가 고른 값 적기 밖의 일을 함', /pick\.addEventListener\('change', \(\) => set\(pick\.value\)\);/.test(read('src/app/drawview.ts')) && ['savePaper(this.d.units, (v.paper = s))', "(v.sawn = s === 'cut')"].every((x) => read('src/app/drawview.ts').includes(`(s) => ${x}`)));
    c.see('apartview.ts: paper의 change가 고른 값 적기 밖의 일을 함', /paper\.addEventListener\('change', \(\) => savePaper\(this\.d\.units, \(this\.paper = paper\.value\)\)\);/.test(read('src/app/apartview.ts')));
    c.see('sizeview.ts: paper·front의 change가 고른 값 적기·그림 다시 그리기 밖의 일을 함', /paper\.addEventListener\('change', \(\) => \{\n\s*savePaper\(this\.d\.units, \(this\.paper = paper\.value\)\);\n\s*this\.tell\(\);\n\s*\}\);/.test(read('src/app/sizeview.ts')) && /front\.addEventListener\('change', \(\) => \{\n\s*const side = Number\(front\.value\) as Side;\n\s*\/\/[^\n]*\n\s*void this\.furn\.ready\(\)\.then\(\(\) => \{\n\s*const of = this\.of\(this\.unit_\);\n\s*if \(of\) this\.furn\.face\(of, side\);\n\s*else this\.side = side;\n\s*this\.start\(\);\n\s*\}\);\n\s*\}\);/.test(read('src/app/sizeview.ts')));
    c.see('sizeview.ts·apartview.ts: 가구를 고르는 칸의 change가 보일 가구 바꾸기 밖의 일을 함', /which\.addEventListener\('change', \(\) => \{\n\s*this\.unit_ = [^\n]*;\n\s*this\.start\(\);\n\s*\}\);/.test(read('src/app/sizeview.ts')) && /which\.addEventListener\('change', \(\) => this\.see\([^\n]*\)\);/.test(read('src/app/apartview.ts')));
    c.see('checkview.ts: 경첩 쪽·종이의 change가 다시 점검하기·고른 값 적기 밖의 일을 함', /el\.addEventListener\('change', \(\) => \{\n\s*const ways = \(this\.ways \?\?= new Map\(\)\);\n\s*const way = [^\n]*;\n\s*if \(way\) ways\.set\(x\.key, way\);\n\s*else ways\.delete\(x\.key\);\n\s*void this\.furn\.remember\([^\n]*\);\n\s*void this\.run\(\);\n\s*\}\);/.test(read('src/app/checkview.ts')) && /paper\.addEventListener\('change', \(\) => savePaper\(this\.d\.units, \(this\.paper = paper\.value\)\)\);/.test(read('src/app/checkview.ts')));
    c.see('installview.ts: 무엇으로 볼지의 change가 고른 값 적기·다시 재기 밖의 일을 함', /el\.addEventListener\('change', \(\) => void this\.save\(\(x\) => \{ x\.as = [^\n]*\}, true\)\.then\(\(\) => \{ this\.regroup\(\); \}\)\);/.test(read('src/app/installview.ts')) && /paper\.addEventListener\('change', \(\) => savePaper\(/.test(read('src/app/installview.ts')));
    // 611차: 무늬를 이을 묶음의 결 · 잇는 법 · 늘어놓는 법은 고른 것을 적고 그 칸으로 초점을 돌려준다(앉히는 것은 단추로)
    c.see('matchview.ts: 묶음의 칸의 change가 고른 값 적기·다시 그리고 초점 돌려주기 밖의 일을 함', /s\.addEventListener\('change', \(\) => set\(s\.value\)\);/.test(read('src/app/matchview.ts')) && (read('src/app/matchview.ts').match(/m\.(?:grain|join|line), \(v\) => set\(`(?:grain|join|line)-\$\{k\}`, /g) ?? []).length === 3);
    // 613차: 본보기의 부품은 권할 묶음만 바꾸고(3D의 강조가 따라간다), 기준 변 · 짝 · 철물은 틀에 적고 다시 견준다. 셋 다 같은 칸으로 되돌릴 수 있고 초점이 남는다
    c.see('setsview.ts: 고르는 칸의 change가 고른 값 적기·다시 견주기 밖의 일을 함', /x\.addEventListener\('change', \(\) => set\(x\.value\)\);/.test(read('src/app/setsview.ts')) && (read('src/app/setsview.ts').match(/this\.select\(/g) ?? []).length === 5);
    // 614차: 고를 가구는 그 가구의 지금 크기를 다시 재고(3D의 강조가 따라간다), 나누는 법 · 늘릴 부품 · 구멍이 지킬 자리는 고른 값을 적고 다시 짓는다. 앞의 짓기는 차례가 지나 버리고, 같은 칸으로 되돌릴 수 있고 초점이 남는다
    // 619차 +1: 두께를 바꿀 때 그대로 둘 면(고른 값 적기만)
    c.see('resizeview.ts: 고르는 칸의 change가 고른 값 적기·다시 재기·다시 짓기 밖의 일을 함', /x\.addEventListener\('change', \(\) => set\(x\.value\)\);/.test(read('src/app/resizeview.ts')) && (read('src/app/resizeview.ts').match(/this\.select\(/g) ?? []).length === 4);
    // 616차: 맞출 벽 · 기억한 벽 · 놓는 자리 · 필러의 판 · 무엇 · 어느 벽은 고른 값을 적고 다시 셈한다. 짓는 것은 「이 벽에 맞춘 가구로 보기」를 눌러야 하고, 같은 칸으로 되돌릴 수 있고 초점이 남는다. 기억한 벽을 고르면 그 벽의 값으로 바뀐다(처음 줄은 「고르세요」)
    // 618차 +2: 옆 벽이 있는 쪽과 귀까지 가는 벽(고른 값 적기와 다시 나누기). 만들기 전 점검의 「붙인 끝을 보는 법」은 값의 칸과 같은 도우미로 다시 점검하기만 한다
    // 617차: 가구를 고르는 칸은 그 가구의 크기를 다시 재기만, 도우미의 칸은 고른 값 적기와 다시 나누기만 한다(짓기 · 보관은 단추)
    c.see('runview.ts: 고르는 칸의 change가 고른 값 적기·다시 셈하기 밖의 일을 함', /x\.addEventListener\('change', \(\) => set\(x\.value\)\);/.test(read('src/app/runview.ts')) && /pick\.addEventListener\('change', \(\) => \{ \[this\.no, this\.form\] = \[Number\(pick\.value\), null\]; this\.turn\+\+; void this\.measure\(\); \}\);/.test(read('src/app/runview.ts')) && (read('src/app/runview.ts').match(/this\.select\(/g) ?? []).length === 9);
    // 629차 +2: 나란히 놓을 벽과 귀의 장의 벽 — 고른 값을 적고 답만 다시 셈하고, 초점은 그 칸에 돌려준다
    c.see('fitview.ts: 고르는 칸의 change가 고른 값 적기·다시 셈하기 밖의 일을 함', /x\.addEventListener\('change', \(\) => set\(x\.value\)\);/.test(read('src/app/fitview.ts')) && (read('src/app/fitview.ts').match(/this\.select\(/g) ?? []).length === 8);
    // 616차 +1: 넣은 그림의 결이 가는 쪽
    // 615차: 볼 안 · 무엇으로 바꿀지 · 부품의 갈래 · 3D 보기 · 통화 · 원판의 돌리기는 고른 값을 적고 묶음과 3D 보기만 다시 그린다. 셈은 「셈하기」를 눌러야 하고, 같은 칸으로 되돌릴 수 있고 초점이 남는다
    c.see('finishview.ts·proposalview.ts: 고르는 칸의 change가 고른 값 적기·다시 그리기 밖의 일을 함', /x\.addEventListener\('change', \(\) => set\(x\.value\)\);/.test(read('src/app/finishview.ts')) && (read('src/app/finishview.ts').match(/this\.select\(/g) ?? []).length === 7 && /paper\.addEventListener\('change', \(\) => savePaper\(finish\.d\.units, paper\.value\)\);/.test(read('src/app/proposalview.ts')));
    // 610차: 발주 목록의 칸은 고른 것을 적고 그 칸으로 초점을 돌려준다(사는 것과 장부의 줄은 단추로). 갈래를 바꾸면 넣을 칸이 바뀐다
    c.see('stockview.ts: 장부의 재료·종이·들고난 까닭·갈래의 change가 고른 값 적기·다시 그리고 초점 돌려주기 밖의 일을 함', /this\.done\(\[\], `link-\$\{id\}`\);/.test(read('src/app/stockview.ts')) && /paper\.addEventListener\('change', \(\) => savePaper\(/.test(read('src/app/stockview.ts')) && /how\.addEventListener\('change', \(\) => \{ const why = [^}]*if \(why\) \[this\.hand\] = why; \}\);/.test(read('src/app/stockview.ts')) && /Object\.assign\(adding, \{ kind: k, off: false \}\); this\.done\(\[\], 'add-kind'\); \}\);/.test(read('src/app/stockview.ts')));
    // 609차: 앉히는 법과 같은 판인지는 고른 것을 적고 앞의 배치를 거둔 뒤 그 칸으로 초점을 돌려준다(배치는 단추로)
    c.see('poolview.ts: 앉히는 법·종이·같은 판인지의 change가 고른 값 적기·다시 그리고 초점 돌려주기 밖의 일을 함', /way\.addEventListener\('change', \(\) => \{ if \(way\.value\) pool\.each = true; else delete pool\.each; this\.done\(\[[^\]]*\], 'mode'\); \}\);/.test(read('src/app/poolview.ts')) && /paper\.addEventListener\('change', \(\) => savePaper\(/.test(read('src/app/poolview.ts')) && /pool\.same\.set\(lot\.id, next\?\.id \?\? ''\);[\s\S]*?this\.done\(\[next \? [^\]]*\], `same-\$\{lot\.id\}`\);/.test(read('src/app/poolview.ts')));
    c.see('loadview.ts: 싸는 법의 change가 고른 값 적기·묶음 다시 그리기 밖의 일을 함', /how\.addEventListener\('change', \(\) => \{\n[^\n]*\n\s*const moved = this\.movedKeys\(\);\n\s*if \(moved\.length\) this\.shift\(moved, -1\);\n\s*this\.save\(\(r\) => \{ r\.how = how\.value as How; r\.other = \[\]; \}\);\n\s*if \(moved\.length\) this\.moved\([^\n]*\);\n\s*else this\.draw\(\);\n\s*\}\);/.test(read('src/app/loadview.ts')));
    c.see('loadview.ts: 부품을 옮길 칸들의 change가 고른 값 적기·다시 그리기 밖의 일을 함', /el\.addEventListener\('change', \(\) => \{ set\(Number\(el\.value\)\); this\.draw\(\); \}\);/.test(read('src/app/loadview.ts')) && (read('src/app/loadview.ts').match(/\(v\) => \{ this\.hand = \{ \.\.\.this\.hand, [^\n}]*\}; \}\)/g) ?? []).length === 4);
    // 620차: 할 일을 볼 날은 그 아래의 목록만 바꾸고(초점은 그 칸에), 현장의 차례는 고른 값을 적고 답만 다시 셈한다. 같은 칸으로 되돌릴 수 있다
    c.see('leadview.ts: 볼 날·현장의 차례의 change가 고른 값 적기·답 다시 그리기 밖의 일을 함', /const go = \(day: number\): void => \{ this\.day = day; this\.draw\(\); \};\n\s*pick\.addEventListener\('change', \(\) => go\(Number\(pick\.value\)\)\);/.test(read('src/app/leadview.ts')) && /x\.addEventListener\('change', \(\) => \{ this\.host\.setPlan\(\{ \.\.\.this\.host\.plan\(\), queue: x\.value === 'queue' \}\); this\.touched\(\); \}\);/.test(read('src/app/leadview.ts')) && (read('src/app/leadview.ts').match(/h\('select'/g) ?? []).length === 3);
    // 622차: 끼울 공정의 자리와 칠할 가구, 부품마다 고치기는 고른 값을 적고 답만 다시 셈한다. 그 묶음을 다시 그리면 초점을 그 칸에 돌려준다. 같은 칸으로 되돌릴 수 있다
    c.see('leadview.ts: 끼울 데의 change가 고른 값 적기·그 칸으로 초점 돌려주기 밖의 일을 함', /after\.addEventListener\('change', \(\) => \{ put\(r\.id, \(x\) => \(\{ \.\.\.x, after: AFTER\.find\(\(s\) => s === after\.value\)! \}\)\); draw\(`\$\{r\.id\}-after`\); \}\);/.test(read('src/app/leadview.ts')));
    c.see('paintview.ts: 가구와 부품마다 고치기의 change가 고른 값 적기·그 칸으로 초점 돌려주기 밖의 일을 함', /unit\.addEventListener\('change', \(\) => this\.edit\(\(k\) => \{ k\.unit = [^}]*\}\)\);/.test(read('src/app/paintview.ts')) && /x\.addEventListener\('change', \(\) => \{ set\([^\n]*\); this\.again\('fixes', `fix-\$\{row\}`\); \}\);/.test(read('src/app/paintview.ts')) && (read('src/app/paintview.ts').match(/h\('select'/g) ?? []).length === 2);
    // 623차: 쇼바의 값에 쓰는 높이와 이 문의 쇼바는 고른 값을 적고 답만 다시 셈한다. 답을 다시 그리면 초점을 같은 칸에 돌려준다. 같은 칸으로 되돌릴 수 있다
    c.see('hingeview.ts: 높이와 쇼바의 change가 고른 값 적기·답 다시 셈하기 밖의 일을 함', /high\.addEventListener\('change', \(\) => this\.editBook\(\(b\) => \{ b\.tall = [^}]*\}\)\);/.test(read('src/app/hingeview.ts')) && /pick\.addEventListener\('change', \(\) => this\.editDoor\(all, \(q\) => \{ q\[2\] = pick\.value; [^}]*\}\)\);/.test(read('src/app/hingeview.ts')));
    // 624차: 라우터의 공구와 원점, 남길 것은 고른 값을 적고 답만 다시 짓는다. 칸을 다시 그리면 초점을 같은 칸에 돌려준다
    c.see('routeview.ts: 고르는 칸의 change가 고른 값 적기 밖의 일을 함', /x\.addEventListener\('change', \(\) => set\(x\.value\)\);/.test(read('src/app/routeview.ts')) && !/this\.select\([^\n]*(?:open\(|print\(|save)/.test(read('src/app/routeview.ts')));
    // 625차: 구멍의 판과 모양, 재는 끝은 고른 값을 적고 그 칸으로 초점을 돌려준다(가구를 짓는 것은 단추만). 레일을 재는 데와 고른 레일은 적고 답만 다시 셈한다
    c.see('topview.ts: 고르는 칸의 change가 고른 값 적기 밖의 일을 함', /x\.addEventListener\('change', \(\) => set\(x\.value\)\);/.test(read('src/app/topview.ts')) && !/this\.select\([^\n]*(?:open\(|make\(|build\()/.test(read('src/app/topview.ts')));
    c.see('holeview.ts: 고르는 칸의 change가 고른 값 적기 밖의 일을 함', /x\.addEventListener\('change', \(\) => set\(x\.value\)\);/.test(read('src/app/holeview.ts')) && !/this\.select\([^\n]*(?:open\(|make\(|build\()/.test(read('src/app/holeview.ts')));
    c.see('railview.ts: 고르는 칸의 change가 고른 값 적기 밖의 일을 함', /x\.addEventListener\('change', \(\) => set\(x\.value\)\);/.test(read('src/app/railview.ts')) && !/this\.select\([^\n]*(?:open\(|print\(|save|this\.buy\()/.test(read('src/app/railview.ts')));
    // 630차: 가전과 칸, 문을 여는 쪽은 고른 값을 적고 답만 다시 셈한다(가구는 그대로)
    c.see('nicheview.ts: 고르는 칸의 change가 고른 값 적기 밖의 일을 함', /x\.addEventListener\('change', \(\) => set\(x\.value\)\);/.test(read('src/app/nicheview.ts')) && !/this\.select\([^\n]*(?:open\(|print\(|saveTable\()/.test(read('src/app/nicheview.ts')));
    // 631차: 고정하는 법과 각재, 무게를 넣는 법은 고른 값을 적고 답만 다시 셈한다(가구는 그대로)
    c.see('hangview.ts: 고르는 칸의 change가 고른 값 적기 밖의 일을 함', /x\.addEventListener\('change', \(\) => set\(x\.value\)\);/.test(read('src/app/hangview.ts')) && !/this\.select\([^\n]*(?:open\(|print\(|dxf\()/.test(read('src/app/hangview.ts')));
    // 632차: 판과 면, 재는 끝, 쓰는 물건은 고른 값을 적고 답만 다시 셈한다(가구는 그대로)
    // 634차: 어느 줄, 그대로 둘 끝, 나누는 법은 고른 값을 적고 줄의 폭만 다시 셈한다(가구는 그대로)
    c.see('rowview.ts: 고르는 칸의 change가 고른 값 적기 밖의 일을 함', /x\.addEventListener\('change', \(\) => set\(x\.value\)\);/.test(read('src/app/rowview.ts')) && !/this\.select\([^\n]*(?:open\(|print\(|this\.build\()/.test(read('src/app/rowview.ts')));
    // 636차: 어느 벽, 맞출 장은 고른 값을 적고 줄과 틈만 다시 셈한다(가구는 그대로)
    c.see('frontview.ts: 고르는 칸의 change가 고른 값 적기 밖의 일을 함', /x\.addEventListener\('change', \(\) => set\(x\.value\)\);/.test(read('src/app/frontview.ts')) && !/this\.select\([^\n]*(?:open\(|print\(|this\.build\()/.test(read('src/app/frontview.ts')));
    // 638차: 본보기로 쓸 선반은 「선반 더하기」를 누를 때 읽고, 어느 가구는 그 묶음에 든 장만 바꿔 읽는다(가구는 그대로, 초점은 그 칸에)
    c.see('insideview.ts: 고르는 칸의 change가 고른 값 적기 밖의 일을 함', /x\.addEventListener\('change', \(\) => set\(x\.value\)\);/.test(read('src/app/insideview.ts')) && !/this\.select\([^\n]*(?:open\(|print\(|this\.build\()/.test(read('src/app/insideview.ts')));
    // 637차: 어느 벽, 칸에 든 것은 고른 값을 적고 잘못과 자를 크기만 다시 셈한다(가구는 그대로)
    c.see('doorview.ts: 고르는 칸의 change가 고른 값 적기 밖의 일을 함', /x\.addEventListener\('change', \(\) => set\(x\.value\)\);/.test(read('src/app/doorview.ts')) && !/this\.select\([^\n]*(?:open\(|print\(|this\.build\()/.test(read('src/app/doorview.ts')));
    // 633차: 기구와 밑의 장, 자리를 정하는 법은 고른 값을 적고 답만 다시 셈한다(가구는 그대로)
    c.see('dropview.ts: 고르는 칸의 change가 고른 값 적기 밖의 일을 함', /x\.addEventListener\('change', \(\) => set\(x\.value\)\);/.test(read('src/app/dropview.ts')) && !/this\.select\([^\n]*(?:open\(|print\(|this\.build\()/.test(read('src/app/dropview.ts')));
    c.see('lightview.ts: 고르는 칸의 change가 고른 값 적기 밖의 일을 함', /x\.addEventListener\('change', \(\) => set\(x\.value\)\);/.test(read('src/app/lightview.ts')) && !/this\.select\([^\n]*(?:open\(|print\(|this\.build\()/.test(read('src/app/lightview.ts')));
    c.see('quoteview.ts: select의 change가 고른 값 적기·그 아래의 금액 다시 쓰기 밖의 일을 함', /x\.addEventListener\('change', \(\) => \{ set\(x\.value as T\); this\.said = \[\]; this\.tell\(\); \}\);/.test(read('src/app/quoteview.ts')) && /size\.addEventListener\('change', \(\) => savePaper\(this\.d\.units, size\.value\)\);/.test(read('src/app/quoteview.ts')));
    c.see('stepview.ts: which·paper의 change가 보일 가구 바꾸기·고른 값 적기 밖의 일을 함', /which\.addEventListener\('change', \(\) => \{\n\s*this\.at = Number\(which\.value\);\n\s*this\.said = \[\];\n\s*this\.show\(\);\n\s*\}\);/.test(read('src/app/stepview.ts')) && /paper\.addEventListener\('change', \(\) => savePaper\(this\.d\.units, \(this\.paper = paper\.value\)\)\);/.test(read('src/app/stepview.ts')));
    c.see('packview.ts: paper·size의 change가 고른 값 적기·상태 글 밖의 일을 함', ['paper.addEventListener(\'change\', set(() => savePaper(this.d.units, (this.paper = paper.value))));', 'size.addEventListener(\'change\', set(() => (this.sawn = size.value === \'cut\'), true));'].every((x) => read('src/app/packview.ts').includes(x)) && /const set = \(f: \(\) => void, kept = false\) => \(\): void => \{\n\s*f\(\);\n\s*if \(kept\) this\.keep\(\);\n\s*this\.said = \[\];\n\s*this\.failed = '';\n\s*this\.tell\(\);\n\s*\};/.test(read('src/app/packview.ts')));
    c.see('index.html: select 칸', !/<select[\s>]/i.test(read('index.html')));
    const kbd = read('src/app/kbd.ts');
    const list = kbd.slice(kbd.indexOf('export function listKeys('), kbd.indexOf('export function toolbarKeys('));
    c.see('listKeys가 초점만 옮김(items[j]!.focus())', list.includes('items[j]!.focus();'));
    c.see('listKeys가 누르거나 사건을 냄(화살표 = 고름 + 엶이 됨)', !/\.click\(|dispatchEvent\(/.test(list));
    const app = read('src/app/app.ts');
    // 540차: 초점을 옮긴 뒤 재생만 멈춘다(장면은 그대로 — 고르기는 아래 click)
    c.see('장면 탭 목록 키 = listKeys ←→ 하나(옮겼으면 재생 멈춤)', /list\.addEventListener\('keydown', \(e\) => \{\s*(?:\/\/.*\s*)?if \(listKeys\(e, \[\.\.\.list\.children\] as HTMLElement\[\], 'ArrowLeft', 'ArrowRight'\)\) this\.stopSlideshow\(\);\s*\}\);/.test(app));
    c.see('장면 탭 고르기 = click(Enter·Space는 브라우저가 단추 click으로)', app.includes("b.addEventListener('click', () => this.applyPage(i));"));
    const panel = read('src/app/panel.ts');
    c.see('패널 탭 목록 키 = listKeys ←→ 하나', panel.includes("this.tabsEl.addEventListener('keydown', (e) => listKeys(e, [...this.tabsEl.querySelectorAll<HTMLElement>('[role=tab]')], 'ArrowLeft', 'ArrowRight'));"));
    expect(c.bad, c.bad.join('\n')).toEqual([]);
  });
});

// ───────────────────────── 넓은 마우스 화면 흉내(gestures318 꼴) ─────────────────────────

const scr = { w: 1280, h: 800, coarse: false };
function feature(f: string): boolean {
  const w = /^\(max-width:\s*([\d.]+)px\)$/.exec(f);
  if (w) return scr.w <= Number(w[1]);
  const h = /^\(max-height:\s*([\d.]+)px\)$/.exec(f);
  if (h) return scr.h <= Number(h[1]);
  if (f === '(pointer: coarse)') return scr.coarse;
  return f === '(prefers-reduced-motion: reduce)';
}
const evalQuery = (q: string): boolean => q.split(',').some((alt) => alt.trim().split(/\s+and\s+/).every((f) => feature(f.trim())));
const fakeMql = (media: string): MediaQueryList =>
  ({
    media,
    get matches() {
      return evalQuery(media);
    },
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => true,
  }) as unknown as MediaQueryList;

const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
/** 다시 그리기를 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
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
      quiet = changed ? 0 : quiet + 1;
    }
  } finally {
    watch.disconnect();
  }
}
/** 조건이 설 때까지(마감 5초) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}
/**
 * 350차(공용 규칙 13번 — 고정 200 ms 대신): 찾기 칸 input 뒤 미룬 다시 그리기(infotab.ts searchBox 120 ms)가 돌 때까지(마감 3초 — keyrepeat294와 같은 꼴).
 * 다시 그리기는 늘 찾은 수 칸(.search-note)의 aria-live를 다시 쓰고 칸 글이 있으면 보이므로 숨김이 지금 칸 글과 맞는 바뀜을 본다. input을 보낸 바로 뒤에 부른다
 */
function refilled(box: HTMLInputElement): Promise<void> {
  const note = box.closest('.search-box')?.parentElement?.querySelector<HTMLElement>('.search-note');
  expect(note, '찾은 수 칸').toBeTruthy();
  return new Promise((done, fail) => {
    const watch = new MutationObserver(() => {
      if (note!.hidden !== !box.value) return;
      clearTimeout(end);
      watch.disconnect();
      done();
    });
    const end = setTimeout(() => {
      watch.disconnect();
      fail(new Error('찾기 칸 미룬 다시 그리기가 3초 안에 돌지 않음'));
    }, 3_000);
    watch.observe(note!, { attributes: true, attributeFilter: ['aria-live'] });
  });
}

// ───────────────────────── 실제 앱 ─────────────────────────

type Tab = 'tags' | 'outline' | 'entity' | 'info';
interface Inner {
  doc: SkpDoc | null;
  viewer: ({ canvas: HTMLCanvasElement; section: { axis?: string; t: number; flip: boolean } | null; getCamera(): object; dispose(): void } & Record<string, unknown>) | null;
  measureTool: { dispose(): void } | null;
  menu: HTMLElement | null;
  panelOpen: boolean;
  sliding: boolean;
  walking: boolean;
  themeStored: string | null;
  panel: { el: HTMLElement; show(d: SkpDoc | null): void };
  els: { sceneTabs: HTMLElement; themeBtn: HTMLButtonElement; secMenuBtn: HTMLButtonElement; secRange: HTMLInputElement; fovRange: HTMLInputElement; camBar: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setPanelOpen(on: boolean): void;
  setSectionAxis(axis: 'x' | 'y' | 'z' | null): void;
  setProjection(p: 'perspective' | 'orthographic'): void;
  setThemeChoice(choice: string): void;
  toggleThemeMenu(): void;
  toggleSectionMenu(): void;
  openCamBar(): void;
  closeCamBar(): void;
  closeMenu(): void;
  select(sel: null): void;
  applyPage(i: number, fromSlideshow?: boolean): number;
}
const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true, extras: true }), ms: 12 });

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;
let opened: { mock: { calls: unknown[] } };
let paged: { mock: { calls: unknown[][] } };

/** 큰 맥락: 문서·장면·패널 탭·패널 열림·카메라·단면·고른 것·메뉴·재생·걷기·테마·주소·새 창·장면 고르기 부름 */
function context(): Record<string, string> {
  const d = a.doc;
  const v = a.viewer;
  const s = v?.section;
  return {
    문서: d ? d.name : '없음',
    장면: String(d?.page ?? null),
    '패널 탭': String(d?.panelTab ?? null),
    '패널 열림': String(a.panelOpen),
    카메라: v ? JSON.stringify(v.getCamera()) : '없음',
    단면: s?.axis ? `${s.axis} ${s.t} ${s.flip}` : '끔',
    '고른 것': JSON.stringify(d?.selection ?? null),
    메뉴: a.menu ? (a.menu.getAttribute('aria-label') ?? '메뉴') : '없음',
    '장면 재생': String(a.sliding),
    걷기: String(a.walking),
    테마: String(a.themeStored),
    주소: location.href,
    '새 창': String(opened.mock.calls.length),
    '장면 고르기': String(paged.mock.calls.length),
  };
}
let docRef: SkpDoc | null = null;
/** 앞뒤 맥락이 다른 칸들(except 칸은 그 칸이 맡은 표시라 뺀다) */
function changed(before: Record<string, string>, after: Record<string, string>, except: string[] = []): string[] {
  const out = Object.keys(before)
    .filter((k) => !except.includes(k) && before[k] !== after[k])
    .map((k) => `${k} ${before[k]!.slice(0, 60)} → ${after[k]!.slice(0, 60)}`);
  if (a.doc !== docRef) out.push('문서가 바뀜');
  return out;
}
const shown = (el: Element): boolean => !el.closest('[hidden], [inert], [aria-hidden="true"]') && !(el as HTMLButtonElement).disabled;
const label = (el: Element): string =>
  `${el.localName}${el.getAttribute('role') ? `[${el.getAttribute('role')}]` : ''} 「${(el.getAttribute('aria-label') ?? el.getAttribute('title') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)}」`;
/** 화면에 보이는 초점 받는 칸(3D 캔버스는 코어 몫이라 뺀다) */
const focusables = (): HTMLElement[] =>
  [...document.querySelectorAll<HTMLElement>('button, input, a[href], [tabindex]')].filter((el) => shown(el) && el.localName !== 'canvas' && !(el instanceof HTMLInputElement && el.type === 'file'));
const key = (el: Element, k: string): void => void el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, composed: true }));

async function showTab(tab: Tab): Promise<void> {
  const d = a.doc!;
  d.panelTab = tab;
  a.panel.show(d);
  await settle();
}

/** (가) 지금 화면의 초점 받는 칸마다 초점만 주고 큰 맥락이 그대로인지 */
async function focusSweep(state: string, c: ReturnType<typeof checker>): Promise<number> {
  let n = 0;
  for (const el of focusables()) {
    if (!el.isConnected || !shown(el)) continue;
    const before = context();
    el.focus();
    if (document.activeElement !== el) continue;
    n++;
    const diff = changed(before, context());
    c.see(`${state} ${label(el)} 초점만으로: ${diff.join(' · ')}`, diff.length === 0);
    c.see(`${state} ${label(el)} 초점이 다른 곳으로 옮겨짐(${document.activeElement ? label(document.activeElement) : '없음'})`, document.activeElement === el);
  }
  (document.activeElement as HTMLElement | null)?.blur?.();
  await settle();
  return n;
}

/** (라) 목록 칸에서 화살표·Home·End: 초점은 옮겨 가고 큰 맥락은 그대로 */
function arrowSweep(state: string, items: () => HTMLElement[], keys: string[], c: ReturnType<typeof checker>): number {
  const first = items().find(shown);
  c.see(`${state}: 지나갈 칸이 없음`, !!first);
  if (!first) return 0;
  first.focus();
  let moved = 0;
  for (const k of keys) {
    const at = document.activeElement as HTMLElement;
    const before = context();
    key(at, k);
    const now = document.activeElement as HTMLElement;
    if (now !== at) moved++;
    const diff = changed(before, context());
    c.see(`${state} ${k}(${label(at)} → ${label(now)}): ${diff.join(' · ')}`, diff.length === 0);
    c.see(`${state} ${k}: 초점이 목록 밖으로(${label(now)})`, items().includes(now));
  }
  c.see(`${state}: 화살표로 초점이 한 번도 옮겨 가지 않음`, moved > 0);
  return moved;
}

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — gestures318이 미리 받는 것과 같은 모듈, 모두 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/picklist')]) await m;
  for (const k of ['innerWidth', 'innerHeight'] as const) {
    const own = Object.getOwnPropertyDescriptor(window, k);
    Object.defineProperty(window, k, { configurable: true, get: () => (k === 'innerWidth' ? scr.w : scr.h) });
    undo.push(() => (own ? Object.defineProperty(window, k, own) : Reflect.deleteProperty(window, k)));
  }
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  vi.stubGlobal('matchMedia', fakeMql);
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
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onError);
  undo.push(() => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onError);
  });
  // 새 창: 열리면 셈만(초점·값만으로 창이 열리면 어김)
  opened = vi.spyOn(window, 'open').mockImplementation(() => null);
  localStorage.removeItem(LAYOUT_KEY);
  history.replaceState(null, '', '/opencad-skp/');
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  paged = vi.spyOn(a, 'applyPage');
  expect(await a.ensureViewer()).toBe(true);
  await until(() => !!a.measureTool, '측정 도구를 만드는 중');
  await settle();
});
afterAll(() => {
  a?.closeMenu();
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  localStorage.removeItem(LAYOUT_KEY);
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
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

describe('319차 실제 앱(넓은 마우스 화면) — 초점·화살표·값만으로 맥락이 바뀌지 않고, 누름으로는 지금처럼', () => {
  it('(가) 초점만: 처음 화면·모형 열림(태그·구성·정보 탭)·장면 탭·카메라 띠의 초점 받는 칸마다 문서·장면·탭·카메라·메뉴·창·초점이 그대로', async () => {
    const c = checker();
    docRef = null;
    const start = await focusSweep('처음 화면', c);
    c.see(`처음 화면: 초점 받은 칸이 너무 적음(${start})`, start >= 3);
    await a.setDoc(sampleDoc());
    await settle();
    docRef = a.doc;
    const d = a.doc!;
    expect(d.pages.length, '예제 장면 수').toBeGreaterThanOrEqual(2);
    a.setPanelOpen(true);
    let n = 0;
    for (const tab of ['tags', 'outline', 'info'] as const) {
      await showTab(tab);
      n += await focusSweep(`모형 열림·${tab} 탭`, c);
    }
    a.openCamBar();
    await settle();
    n += await focusSweep('카메라 띠', c);
    a.closeCamBar();
    await showTab('tags');
    c.see(`모형 열림: 초점 받은 칸이 너무 적음(${n})`, n >= 40);
    expect(c.bad, c.bad.join('\n')).toEqual([]);
    expect(uncaught, '잡히지 않은 오류').toEqual([]);
  });

  it('(라) 화살표·Home·End: 장면 탭·패널 탭·테마 메뉴·단면 메뉴·구성 나무에서 초점만 옮기고(장면 탭이 카메라를 날리지 않음), 누름·Enter로는 지금처럼 고른다', async () => {
    const c = checker();
    const d = a.doc!;
    docRef = d;
    // 장면 탭(APG 손으로 고르기)
    const tabs = (): HTMLElement[] => [...a.els.sceneTabs.querySelectorAll<HTMLElement>('[role=tab]')];
    arrowSweep('장면 탭', tabs, ['ArrowRight', 'ArrowRight', 'ArrowLeft', 'End', 'Home'], c);
    const target = tabs()[1]!;
    target.focus();
    const calls = paged.mock.calls.length;
    target.click();
    c.see(`장면 탭 누름이 장면을 고르지 않음(장면 ${d.page})`, paged.mock.calls.length === calls + 1 && paged.mock.calls.at(-1)?.[0] === 1 && d.page === 1);
    await settle();
    // 패널 탭
    const ptabs = (): HTMLElement[] => [...a.panel.el.querySelectorAll<HTMLElement>('[role=tablist] [role=tab]')];
    (ptabs().find((t) => t.getAttribute('aria-selected') === 'true') ?? ptabs()[0])?.focus();
    arrowSweep('패널 탭', ptabs, ['ArrowRight', 'ArrowRight', 'ArrowLeft', 'End', 'Home'], c);
    const other = ptabs().find((t) => t.getAttribute('aria-selected') !== 'true');
    const was = d.panelTab;
    other?.click();
    await settle();
    c.see(`패널 탭 누름이 탭을 바꾸지 않음(${was} → ${d.panelTab})`, !!other && d.panelTab !== was && other.id === `ptab-${d.panelTab}`);
    await showTab('tags');
    // 테마 메뉴(menuitemradio — 화살표는 초점만)
    const theme = a.themeStored;
    a.toggleThemeMenu();
    const themeItems = (): HTMLElement[] => [...(a.menu?.querySelectorAll<HTMLElement>('.menu-item') ?? [])];
    c.see('테마 메뉴가 열리지 않음', a.menu?.getAttribute('aria-label') === '앱 설정');
    arrowSweep('테마 메뉴', themeItems, ['ArrowDown', 'ArrowDown', 'ArrowUp', 'End', 'Home'], c);
    const dark = themeItems().find((b) => b.getAttribute('role') === 'menuitemradio' && b.getAttribute('aria-checked') !== 'true');
    dark?.click();
    c.see(`테마 메뉴 누름이 테마를 고르지 않음(${theme} → ${a.themeStored})`, !!dark && a.themeStored !== theme && !a.menu);
    a.setThemeChoice(theme ?? 'system');
    // 단면 메뉴(좁은 화면 메뉴 — 같은 openMenu 꼴)
    a.toggleSectionMenu();
    const secItems = (): HTMLElement[] => [...(a.menu?.querySelectorAll<HTMLElement>('.menu-item') ?? [])];
    c.see('단면 메뉴가 열리지 않음', a.menu?.getAttribute('aria-label') === '단면 보기');
    arrowSweep('단면 메뉴', secItems, ['ArrowDown', 'ArrowDown', 'ArrowUp', 'End', 'Home'], c);
    const x = secItems().find((b) => b.getAttribute('role') === 'menuitemradio' && /^X/.test(b.textContent ?? ''));
    x?.click();
    c.see(`단면 메뉴 누름이 단면을 켜지 않음(${a.viewer?.section?.axis})`, !!x && a.viewer?.section?.axis === 'x' && !a.menu);
    a.setSectionAxis(null);
    await settle();
    // 구성 나무(↑↓·Home·End는 초점만, Enter가 고름)
    await showTab('outline');
    const rows = (): HTMLElement[] => [...a.panel.el.querySelectorAll<HTMLElement>('[role=tree] [role=treeitem]')];
    arrowSweep('구성 나무', rows, ['ArrowDown', 'ArrowDown', 'ArrowUp', 'End', 'Home'], c);
    const row = document.activeElement as HTMLElement;
    const sel0 = JSON.stringify(d.selection);
    key(row, 'Enter');
    c.see(`나무 줄 Enter가 고르지 않음(${sel0} → ${JSON.stringify(d.selection)})`, rows().includes(row) && JSON.stringify(d.selection) !== sel0 && row.getAttribute('aria-selected') === 'true');
    a.select(null);
    await showTab('tags');
    expect(c.bad, c.bad.join('\n')).toEqual([]);
    expect(uncaught, '잡히지 않은 오류').toEqual([]);
  });

  it('(나) 값만: 보이기 체크·단면 위치·시야각·구성 찾기 칸은 그 칸이 맡은 표시만 바꾸고 문서·장면·탭·카메라·초점은 그대로', async () => {
    const c = checker();
    const d = a.doc!;
    docRef = d;
    a.setPanelOpen(true);
    // 보이기 체크(태그·보기 절·나무 줄): 초점을 준 채 눌러 바꾸고(change) 다시 눌러 되돌린다
    let boxes = 0;
    for (const tab of ['tags', 'outline'] as const) {
      await showTab(tab);
      const list = [...a.panel.el.querySelectorAll<HTMLInputElement>('input[type=checkbox]')].filter(shown).slice(0, 12);
      for (const [i] of list.entries()) {
        const cb = [...a.panel.el.querySelectorAll<HTMLInputElement>('input[type=checkbox]')].filter(shown)[i]!;
        const name = cb.getAttribute('aria-label') ?? '';
        cb.focus();
        const before = context();
        cb.click();
        await settle();
        const diff = changed(before, context());
        const now = document.activeElement as HTMLElement | null;
        c.see(`${tab} 탭 체크 「${name}」 값만으로: ${diff.join(' · ')}`, diff.length === 0);
        c.see(`${tab} 탭 체크 「${name}」 뒤 초점이 옮겨짐(${now ? label(now) : '없음'})`, now?.localName === 'input' && now.getAttribute('aria-label') === name);
        (now as HTMLInputElement | null)?.click();
        await settle();
        boxes++;
      }
    }
    c.see(`보이기 체크를 너무 적게 봄(${boxes})`, boxes >= 4);
    // 단면 위치(범위 칸 input): 단면 위치만
    await showTab('tags');
    a.setSectionAxis('x');
    const sec = a.els.secRange;
    sec.focus();
    const s0 = context();
    sec.value = '300';
    sec.dispatchEvent(new Event('input', { bubbles: true }));
    const s1 = context();
    c.see(`단면 위치 칸 값만으로: ${changed(s0, s1, ['단면']).join(' · ')}`, changed(s0, s1, ['단면']).length === 0);
    c.see(`단면 위치 칸이 단면 위치를 바꾸지 않음(${s0['단면']} → ${s1['단면']})`, s0['단면'] !== s1['단면'] && s1['단면']!.startsWith('x '));
    c.see(`단면 위치 칸 뒤 초점이 옮겨짐`, document.activeElement === sec);
    a.setSectionAxis(null);
    // 시야각(범위 칸 input): 시야만(대상점·방향·거리 그대로). 앞 시험이 고른 장면이 평행 투영이면 시야각 칸이 꺼지므로 원근으로
    a.setProjection('perspective');
    a.openCamBar();
    await settle();
    const fov = a.els.fovRange;
    const cam = (): Record<string, unknown> => a.viewer!.getCamera() as Record<string, unknown>;
    const c0 = cam();
    fov.focus();
    const f0 = context();
    fov.value = String(Math.round(((c0.fovY as number) * 180) / Math.PI) + 10);
    fov.dispatchEvent(new Event('input', { bubbles: true }));
    const f1 = context();
    const c1 = cam();
    c.see(`시야각 칸 값만으로: ${changed(f0, f1, ['카메라']).join(' · ')}`, changed(f0, f1, ['카메라']).length === 0);
    c.see(`시야각 칸이 시야를 바꾸지 않음(${c0.fovY} → ${c1.fovY})`, c0.fovY !== c1.fovY);
    for (const k of ['target', 'distance', 'yaw', 'pitch', 'projection'])
      c.see(`시야각 칸이 카메라 ${k}를 바꿈(${JSON.stringify(c0[k])} → ${JSON.stringify(c1[k])})`, JSON.stringify(c0[k]) === JSON.stringify(c1[k]));
    c.see(`시야각 칸 뒤 초점이 옮겨짐`, document.activeElement === fov);
    a.closeCamBar();
    // 구성 찾기 칸(input): 찾은 줄 목록만 다시 그림
    await showTab('outline');
    const search = a.panel.el.querySelector<HTMLInputElement>('#outline-search');
    c.see('구성 찾기 칸이 없음', !!search);
    if (search) {
      search.focus();
      const q0 = context();
      search.value = 'a';
      search.dispatchEvent(new Event('input', { bubbles: true }));
      // 찾기는 120 ms 뒤 목록을 다시 그린다(infotab.ts searchBox) — 그 다시 그리기가 돈 뒤 조용해질 때까지(350차: 고정 200 ms 대신 조건)
      await refilled(search);
      await settle();
      const q1 = context();
      c.see(`구성 찾기 칸 값만으로: ${changed(q0, q1).join(' · ')}`, changed(q0, q1).length === 0);
      c.see(`구성 찾기 칸 뒤 초점이 옮겨짐(${document.activeElement ? label(document.activeElement) : '없음'})`, document.activeElement?.id === 'outline-search');
      key(document.activeElement ?? search, 'Escape');
      await settle();
      c.see(`구성 찾기 Esc가 칸을 비우지 않음(${d.outlineQuery})`, d.outlineQuery === '');
    }
    await showTab('tags');
    expect(c.bad, c.bad.join('\n')).toEqual([]);
    expect(uncaught, '잡히지 않은 오류').toEqual([]);
  });
});
