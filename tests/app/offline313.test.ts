// @vitest-environment jsdom
/**
 * 313차: 오프라인·끊긴 네트워크 견딤 감사(NC 299차와 같은 주제) — 휴대폰 사용자는 한 번 연 앱(서비스 워커가 담음)을 현장·지하철·비행기에서 다시 열거나, 연 채 끊긴다.
 * (ㄱ) 소스 글(빌드 산출물 없이): 미리 담기 규칙(tools/site.mjs precache)이 앱이 받는 것 — 늦게 받는 조각(src의 import( 자리마다)·워커 스크립트·new URL 자산·CSS·
 *     public·index.html 상대 링크·앱 정보 아이콘 — 을 모두 담는지, 늦은 조각 자리 표(받지 못하면 무엇으로 알리는지)가 src와 같은지, 네트워크를 쓰는 곳이 ?open= 받기 하나인지.
 * (ㄴ) 실제 앱(jsdom — navigator.onLine 거짓·fetch 거절): 미리 담은 조각(이 환경에서는 늘 받힘)으로 로컬 파일 열기·여러 파일 놓기·측정 도구·단축키 창이 네트워크 없이 된다.
 * (ㄷ) 늦은 조각 받기 실패 흉내(vi.doMock — 228·229·232차 꼴, 끊긴 동안만 던짐)로: 알림·탭 몸통 글이 끊긴 까닭(「인터넷 연결이 끊겼습니다…」)을 알리고 영어 원문·빈 글이 없으며,
 *     끊긴 동안 다시 시도를 거듭 눌러도 새로 고침을 권하지 않고(서비스 워커가 맡지 않은 쪽을 새로 고치면 브라우저의 연결 없음 쪽이 되어 연 문서를 잃는다), 이어진 뒤 다시 시도가 다시 받으며,
 *     ?open=은 끊기면 끊김 글과 다시 시도, 온라인 실패(404 — 304차, 새 판 뒤 옛 캐시 — 229·303차의 다시 시도 → 새로 고침)는 그대로.
 * (B) 워크플로 소스 글: 시험 조각 하나가 끝난 main 배포의 실패를 경고한다(PR 검사를 실패로 만들지 않음) — 그 셸을 가짜 gh로 돌려 본다.
 * 어긴 것 목록 전체를 메시지로 낸다. 파일 끝에 navigator.onLine·fetch·Worker 등 전역 가짜와 가짜 모듈을 되돌린다(공용 18·19번 — 남은 시계는 setupFiles가 비운다).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { precache as rule } from '../../tools/site.mjs';
import { catalogs, languages } from '../../site/i18n.mjs';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { sampleSkpBytes } from '../../src/app/sample';
import { rowDoc } from './rowdoc';
import { decomment } from '../decomment';

/** 미리 담기 규칙(앱 뿌리 기준 경로 하나 — 늦은 조각 목록은 규칙이 보지 않는다) */
const precache = (f: string): boolean => rule(f, { lazy: new Set() });
const ROOT = resolve(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');
/** 끊긴 동안 받지 못한 까닭 글(313차 — panel.ts offlineText) */
const OFFLINE = '인터넷 연결이 끊겼습니다. 연결되면 다시 시도하세요.';
const RETRY = '다시 시도';
const RELOAD = '새로 고침';
/** 브라우저가 받지 못할 때 내는 영어 원문(Chrome·Firefox·Safari)과 vitest 흉내 글 */
const RAW = /Failed to fetch|NetworkError|Load failed|dynamically imported|Importing a module/;

// ───────────────────────── (ㄱ) 소스 글 ─────────────────────────

/** 빌드가 나눠 받는 조각에 붙이는 이름(앱 뿌리 기준 — 내용 해시 자리는 아무 글자) */
const builtName = (spec: string): string => {
  const base = spec.split('/').pop()!.replace(/\.(ts|json)$/, '');
  return `assets/${spec === 'opencad-viewer3d' ? 'index' : base}-H4sh_9x.js`;
};
/**
 * 늦게 받는 조각 자리(파일 + 받는 이름) → 받지 못하면 알리는 길. 새 import( 자리가 생기면 이 표에 더하고 그 길(끊긴 때 글·다시 시도)을 정한다.
 * 코어 입구 묶음은 한 약속(core.ts loadViewerCore)이라 하나라도 받지 못하면 3D 보기 실패 글
 */
const LATE: Record<string, string> = {
  'src/app/i18n.ts ../../site/locales/en.json': '언어 사전 — loadFailed',
  'src/app/i18n.ts ../../site/locales/ja.json': '언어 사전 — loadFailed',
  'src/app/i18n.ts ../../site/locales/zh-CN.json': '언어 사전 — loadFailed',
  'src/app/i18n.ts ../../site/locales/de.json': '언어 사전 — loadFailed',
  'src/app/panel.ts ./infotab': '탭 몸통 — loadFail',
  'src/app/infotab.ts ./attrview': '속성 사전 칸 — loadFail',
  'src/app/core.ts opencad-viewer3d': '3D 보기 — chunkFailText',
  'src/app/core.ts opencad-viewer3d/viewcube': '3D 보기 — chunkFailText',
  'src/app/core.ts ./sections': '3D 보기 — chunkFailText',
  'src/app/core.ts ./keypick': '3D 보기 — chunkFailText',
  'src/app/core.ts ./sun': '3D 보기 — chunkFailText',
  'src/app/core.ts ./picklist': '3D 보기 — chunkFailText',
  'src/app/core.ts ./annotations': '3D 보기 — chunkFailText',
  'src/app/core.ts ./scenecam': '3D 보기 — chunkFailText',
  'src/app/core.ts ./measure': '측정 도구 — chunkFailText',
  'src/app/core.ts ./release': '놓기·문맥 복구 — 안내 없이 놓지 않음(core.ts 머리 주석)',
  'src/app/app.ts ./sample': '예제 모형 — loadFailed',
  'src/app/app.ts ./dimmarks': '치수 끝 표시 — 꾸밈, 안내 없음',
  'src/app/app.ts ./exporter': '그림 저장 — loadFailed',
  'src/app/app.ts ./shortcuts': '키보드 바로 가기 — loadFailed',
  // 유입 ④-2: 공유용 HTML(요소 원문을 품음 — 누를 때 받음)
  'src/app/app.ts ./sharehtml': '공유용 HTML — loadFailed',
  // 558차: 컴포넌트 목록 CSV(구성 탭 「CSV 받기」 — 누를 때 받음)
  'src/app/app.ts ./partscsv': 'CSV — loadFailed',
  // 559차: 3D 파일 저장 창(정보 탭·보기 설정 메뉴에서 처음 열 때 받음)
  'src/app/app.ts ./exportmesh': '3D 파일 저장 — loadFailed',
  // 561차: 앞 판과 견주기(파일을 고른 뒤 받음 — 화면 조각과 해석 워커가 쓰는 셈)
  'src/app/app.ts ./compareview': '앞 판과 견주기 — loadFailed',
  // 563차: 판 부품 목록(정보 탭에서 누를 때 받음 — 화면 조각과 해석 워커가 쓰는 셈)
  'src/app/app.ts ./platesview': '판 부품 목록 — loadFailed',
  // 600차
  'src/app/app.ts ./sheetsview': '도면 한 벌 — loadFailed',
  // 589차: 조립 그림(판 부품 탭에서 누를 때 받음)
  'src/app/platesview.ts ./apartview': '조립 그림 — loadFailed(앱이 넘긴 failed)',
  // 590차: 치수 도면(〃)
  // 591차: 작업 묶음(〃)
  // 592차: 가구 나누기(〃)
  'src/app/platesview.ts ./furnview': '가구 나누기 — loadFailed(앱이 넘긴 failed)',
  // 596차: 철물 목록(〃)
  // 598차: 재료비 셈(〃)
  'src/app/platesview.ts ./costview': '재료비 셈 — loadFailed(앱이 넘긴 failed)',
  // 599차: 재단 의뢰표(〃)
  'src/app/platesview.ts ./orderview': '재단 의뢰표 — loadFailed(앱이 넘긴 failed)',
  // 603차: 조립 설명서(〃)
  // 604차: 만들기 전 점검(〃)
  'src/app/platesview.ts ./checkview': '만들기 전 점검 — loadFailed(앱이 넘긴 failed)',
  // 608차: 설치도(〃). 탭과 작업장 화면이 함께 쓴다
  'src/app/platesview.ts ./installview': '설치도 — loadFailed(앱이 넘긴 failed)',
  // 609차: 여러 현장 함께 재단(〃). 그 셈과 기억은 위의 조각들이 이미 받은 것이고, 앱의 해석 워커 손님도 첫 화면이 받은 것이다
  'src/app/platesview.ts ./poolview': '여러 현장 함께 재단 — loadFailed(앱이 넘긴 failed)',
  'src/app/platesview.ts ./pool': '여러 현장 함께 재단의 셈 — poolview의 catch(묶음의 까닭 줄)',
  'src/app/platesview.ts ./keep': '〃',
  'src/app/platesview.ts ./guidestore': '〃',
  'src/app/platesview.ts ./client': '〃',
  // 611차: 나란한 문짝의 무늬 잇기(〃)
  'src/app/platesview.ts ./matchview': '나란한 문짝의 무늬 잇기 — loadFailed(앱이 넘긴 failed)',
  // 610차: 가진 재료와 발주(〃). 모은 현장인지 보는 것과 모을 때 세는 가공은 이미 받은 조각들이다
  'src/app/platesview.ts ./stockview': '가진 재료와 발주 — loadFailed(앱이 넘긴 failed)',
  // 620차
  'src/app/platesview.ts ./leadview': '공정 시간과 납기 — loadFailed(앱이 넘긴 failed)',
  'src/app/platesview.ts ./leadneeds': '공정 시간과 납기에 넣을 부품 모으기 — loadFailed(〃)',
  // 622차
  'src/app/platesview.ts ./paintview': '칠하기 — loadFailed(앱이 넘긴 failed)',
  // 623차
  'src/app/platesview.ts ./hingeview': '문의 경첩과 쇼바 — loadFailed(〃)',
  // 624차
  'src/app/nestview.ts ./routeview': '라우터 프로그램 — 펼친 자리에 까닭과 「다시 시도」',
  // 625차
  'src/app/platesview.ts ./holeview': '콘센트와 전선 구멍 — loadFailed(〃)',
  'src/app/platesview.ts ./railview': '서랍과 레일 — loadFailed(〃)',
  // 626차
  'src/app/platesview.ts ./surveyview': '가구마다 확인 — loadFailed(〃)',
  // 631차
  'src/app/platesview.ts ./hangview': '벽에 다는 장의 고정 — loadFailed(〃)',
  // 632차
  'src/app/platesview.ts ./lightview': '가구 속의 조명 — loadFailed(〃)',
  // 633차
  'src/app/platesview.ts ./dropview': '위에서 놓는 인덕션과 개수대 — loadFailed(〃)',
  // 634차
  'src/app/platesview.ts ./rowview': '이어진 장의 폭 나누기 — loadFailed(〃)',
  'src/convert/platesjob.ts ./rowed': '줄의 폭을 나눈 가구의 셈(워커) — 그 묶음의 까닭 줄(platesview.ts makeSized의 catch)',
  // 635차
  'src/app/platesview.ts ./backview': 'SketchUp으로 되돌리기 — loadFailed(〃)',
  'src/convert/platesjob.ts ./backjob': 'SketchUp으로 되돌려 줄 파일 짓기(워커) — 그 묶음의 까닭 줄(platesview.ts makeAs의 catch)',
  // 636차
  'src/app/platesview.ts ./frontview': '앞판의 줄과 틈 맞추기 — loadFailed(〃)',
  // 638차
  'src/app/platesview.ts ./insideview': '장 안의 선반 · 서랍 · 칸막이 — loadFailed(〃)',
  'src/convert/platesjob.ts ./inside': '선반과 칸막이를 바꾼 가구의 셈(워커) — 그 묶음의 까닭 줄(platesview.ts makeAs의 catch)',
  'src/convert/backjob.ts ./glbjob': '되돌려 줄 파일에 담을 무늬 그림 뽑기(워커) — 〃',
  'src/convert/backjob.ts ./zip': '.dae와 그림을 압축 파일 하나로(워커) — 〃',
  // 637차
  'src/app/platesview.ts ./doorview': '짠 문의 홈과 장부 — loadFailed(〃)',
  'src/convert/platesjob.ts ./fronts': '앞판을 맞춘 가구의 셈(워커) — 그 묶음의 까닭 줄(platesview.ts makeAs의 catch)',
  // 630차
  'src/app/platesview.ts ./nicheview': '가전이 들어갈 자리 — loadFailed(〃)',
  // 627차
  'src/app/platesview.ts ./topview': '상판을 나누고 잇기 — loadFailed(〃)',
  'src/app/platesview.ts ./leadstore': '공정 시간과 납기에 적은 끼울 공정 — loadFailed(〃)',
  // 621차
  'src/app/platesview.ts ./remakeview': '다시 만들기 — loadFailed(앱이 넘긴 failed)',
  'src/app/platesview.ts ./stockstore': '다시 만들 때 읽을 장부 — loadFailed(〃)',
  'src/app/platesview.ts ./setsview': '철물 구멍의 틀 — loadFailed(앱이 넘긴 failed)',
  'src/app/platesview.ts ./resizeview': '크기를 바꾼 가구 — loadFailed(앱이 넘긴 failed)',
  'src/app/platesview.ts ./finishview': '마감 바꿔 보기 — loadFailed(앱이 넘긴 failed)',
  'src/app/platesview.ts ./finishjob': '안마다의 셈에 쓰는 것(마감 바꿔 보기의 조각이 함께 받는다) — finishview.ts run의 catch(묶음 안 알림)',
  'src/app/finishview.ts ./proposalview': '제안서 — loadFailed(탭이 넘긴 failed)',
  'src/convert/platesjob.ts ./finish': '마감을 바꾼 장면 짓기(해석 워커 안) — 워커의 실패를 finishview.ts가 묶음 안에 알림',
  'src/app/platesview.ts ./runview': '우리 장으로 벽 채우기 — loadFailed(앱이 넘긴 failed)',
  'src/worker/parse.worker.ts ../convert/cabs': '가구를 보관할 꼴로 옮기기와 보관한 장으로 짓기(해석 워커 안) — 워커의 실패를 runview.ts가 묶음 안에 알림',
  'src/app/platesview.ts ./fitview': '현장 벽에 맞추기 — loadFailed(앱이 넘긴 failed)',
  'src/convert/platesjob.ts ./fit': '필러를 더하고 구멍을 뚫은 장면 짓기(해석 워커 안) — 워커의 실패를 fitview.ts가 묶음 안에 알림',
  'src/app/platesview.ts ../sha256': '지은 가구의 지문 — 받지 못하면 기억하지 않음(keep.ts open의 catch)',
  'src/convert/platesjob.ts ./resize': '크기를 바꾼 가구의 셈(워커) — 그 묶음의 까닭 줄(makeSized의 catch)',
  'src/app/platesview.ts ./stockneeds': '〃',
  'src/app/platesview.ts ./stock': '〃',
  'src/app/platesview.ts ./poolstore': '〃',
  'src/app/platesview.ts ./worksum': '여러 현장 함께 재단의 셈 — poolview의 catch(묶음의 까닭 줄)',
  'src/app/platesview.ts ./costs': '〃',
  // 606차: 포장과 출고(〃). 탭과 작업장 화면이 함께 쓴다
  'src/app/platesview.ts ./loadview': '포장과 출고 — loadFailed(앱이 넘긴 failed)',
  // 605차: 견적서(〃). 장면의 그림을 고른 때 받는 둘은 받지 못하면 그 견적을 만들지 않고 「견적서를 만들지 못했습니다.」
  'src/app/platesview.ts ./quoteview': '견적서 — loadFailed(앱이 넘긴 failed)',
  'src/app/quoteview.ts ./sheetscene': '견적서의 장면 그림 — client의 catch(묶음 안 알림)',
  'src/app/quoteview.ts ./sheetlay': '견적서의 장면 그림 — client의 catch(묶음 안 알림)',
  'src/app/platesview.ts ./stepview': '조립 설명서 — loadFailed(앱이 넘긴 failed)',
  // 601차: 작업장 화면(〃)
  'src/app/platesview.ts ./shopview': '작업장 — loadFailed(앱이 넘긴 failed)',
  'src/app/platesview.ts ./goodsview': '철물 목록 — loadFailed(앱이 넘긴 failed)',
  'src/app/platesview.ts ./packview': '작업 묶음 — loadFailed(앱이 넘긴 failed)',
  'src/app/platesview.ts ./sizeview': '치수 도면 — loadFailed(앱이 넘긴 failed)',
  'src/worker/parse.worker.ts ../convert/platesjob': '판 부품 찾기의 셈 — 판 부품 탭의 상태 줄에 「변환 기능을 받지 못했습니다」(GLB 쓰기와 같은 길 — 다시 찾으면 다시 받음)',
  // 572차: 두 판의 부품 견주기(앞 판을 고른 때만 — 읽기 전에 받는다)
  'src/convert/platesjob.ts ./versus': '앞 판의 부품과 견주는 셈 — 「앞 판과 견준 부품」의 상태 줄에 「변환 기능을 받지 못했습니다」(platesjob과 같은 길 — 다시 고르면 다시 받음)',
  'src/worker/parse.worker.ts ../compare': '앞 판과 견주기의 셈 — 견주기 탭의 상태 줄에 chunkFailText(다시 견주면 다시 받음)',
  // 558차: GLB 쓰기(변환 쪽에서 GLB를 고른 때만 해석 워커가 받음)
  // 560차: 켜진 단면으로 자르기(자른 모양을 고른 때만 받음)
  'src/worker/parse.worker.ts ../convert/cut': '단면으로 자르기 — 3D 파일 저장 창의 알림에 「변환 기능을 받지 못했습니다」(GLB 쓰기와 같은 길 — 다시 저장하면 다시 받음)',
  // 562차: 2D 윤곽(DXF를 고른 때만 받음)
  'src/worker/parse.worker.ts ../convert/outlinejob': '2D 윤곽(DXF) — 3D 파일 저장 창의 알림에 「변환 기능을 받지 못했습니다」(GLB 쓰기와 같은 길 — 다시 저장하면 다시 받음)',
  'src/worker/parse.worker.ts ../convert/glbjob': 'GLB 쓰기 — 그 파일 줄에 「변환 기능을 받지 못했습니다」(rules.ts meshFailure isChunkLoadError — 다시 변환하면 다시 받음)',
  // 유입 ⑤: 위챗 안 브라우저 알림 띠(위챗일 때만 받음) — 받지 못하면 띠 없이(꾸밈 — 보기·열기는 그대로)
  'src/app/app.ts opencad-site-kit/wechat': '위챗 알림 띠 — 안내 없이 띠 없음',
  // 앱 안 도구 쪽(SKP STL 변환 — skp-stl-converter/): 첫 파일에서 받는 변환기, 누를 때 받는 ZIP 쓰기
  'src/convert/main.ts ./make': 'STL 변환기 — 그 파일 줄에 「변환 기능을 받지 못했습니다」(page.ts lazyWork MakerGone — 다음 파일에서 다시 받음)',
  'src/convert/tool.ts ./zip': 'ZIP 쓰기 — 오류 칸 「ZIP 파일을 만들지 못했습니다」(다시 누르면 다시 받음)',
};
/** 워커 스크립트 자리 → 받지 못하면 */
const WORKERS: Record<string, string> = {
  'src/app/client.ts ../worker/parse.worker.ts': '해석 — 3D 보기 실패 글(client.ts lost)',
  'src/app/client.ts ../worker/print.worker.ts': '지문 — 없이(파일별 안내 기억만 빠짐)',
  'src/app/release.ts ../worker/recolor.worker.ts': '무늬 손질 — 화면 스레드에서',
  'src/worker/parse.worker.ts ./inflate.worker.ts': '풀기 — 같은 스레드에서',
};

describe('313차 (ㄱ) 미리 담기 — 앱이 받는 것을 모두 담는다(소스 글)', () => {
  const files = (readdirSync(join(ROOT, 'src'), { recursive: true }) as string[]).map((f) => `src/${f.split(sep).join('/')}`);
  const ts = files.filter((f) => f.endsWith('.ts')).map((f) => [f, read(f)] as const);

  it('규칙 표·import( 자리·워커·new URL 자산·CSS·public·index.html·앱 정보 아이콘이 미리 담기에 들고, 네트워크를 쓰는 곳은 ?open= 받기 하나', () => {
    const bad: string[] = [];
    // 규칙 표: 담을 꼴과 뺄 꼴
    for (const f of ['index.html', 'en/index.html', 'assets/index-a.js', 'assets/index-a.css', 'assets/x-a.json', 'icon-192.png', 'favicon.svg', 'manifest.webmanifest', 'de/manifest.webmanifest'])
      if (!precache(f)) bad.push(`규칙: ${f}를 담지 않음`);
    for (const f of ['sw.js', 'assets/index-a.js.map', 'sitemap.xml', 'robots.txt', 'og-opencad.jpg']) if (precache(f)) bad.push(`규칙: ${f}를 담음(빼야)`);
    // 늦게 받는 조각(import( — 형 자리 typeof import( 는 뺀다)
    const late: string[] = [];
    for (const [f, s] of ts) for (const m of s.matchAll(/(?<!typeof\s)\bimport\(\s*'([^']+)'\s*\)/g)) late.push(`${f} ${m[1]}`);
    const lateNew = late.filter((k) => !(k in LATE));
    const lateGone = Object.keys(LATE).filter((k) => !late.includes(k));
    if (lateNew.length) bad.push(`표에 없는 import( 자리(받지 못하면 무엇으로 알리는지 정해 표에): ${lateNew.join(' · ')}`);
    if (lateGone.length) bad.push(`src에 없는 표 줄: ${lateGone.join(' · ')}`);
    for (const k of late) if (!precache(builtName(k.split(' ')[1]!))) bad.push(`늦은 조각 ${k} → ${builtName(k.split(' ')[1]!)}를 담지 않음`);
    // 워커 스크립트
    const workers: string[] = [];
    for (const [f, s] of ts) for (const m of s.matchAll(/new Worker\(new URL\('([^']+)', import\.meta\.url\)/g)) workers.push(`${f} ${m[1]}`);
    if (JSON.stringify([...workers].sort()) !== JSON.stringify(Object.keys(WORKERS).sort())) bad.push(`워커 자리 ${workers.join(' · ')} — 표 ${Object.keys(WORKERS).join(' · ')}`);
    for (const k of workers) if (!precache(builtName(k.split(' ')[1]!))) bad.push(`워커 ${k}를 담지 않음`);
    // 워커 밖 new URL('글', import.meta.url) 자산(글꼴·wasm·그림 등): 빌드가 assets/에 같은 확장자로 낸다(주석 글은 뺀다 — main.ts 주석이 이 꼴을 적어 둠)
    const code = decomment;
    for (const [f, s] of ts)
      for (const m of code(s).matchAll(/(?<!new Worker\()new URL\('([^']+)', import\.meta\.url\)/g)) {
        const ext = m[1]!.split('.').pop()!;
        const name = `assets/${m[1]!.split('/').pop()!.replace(/\.[^.]+$/, '')}-H4sh.${ext === 'ts' ? 'js' : ext}`;
        if (!precache(name)) bad.push(`${f}: new URL('${m[1]}') → ${name}를 담지 않음`);
      }
    // CSS: 글꼴·바깥 그림 없음(아이콘은 글 안 SVG)
    for (const f of files.filter((x) => x.endsWith('.css'))) {
      const s = read(f);
      if (/@font-face/.test(s)) bad.push(`${f}: @font-face(글꼴 파일 — 미리 담기 규칙 밖)`);
      for (const m of s.matchAll(/url\(\s*['"]?([^'")]+)/g)) if (!m[1]!.startsWith('data:')) bad.push(`${f}: url(${m[1]}) — 규칙에 드는지 확인`);
    }
    // public(빌드가 앱 뿌리에 그대로 복사): 공유 그림만 뺀다
    for (const f of readdirSync(join(ROOT, 'public'))) if (precache(f) !== (f !== 'og-opencad.jpg')) bad.push(`public/${f}: 담기 ${precache(f)}`);
    // index.html 상대 링크(첫 화면이 받음)·앱 정보 아이콘
    for (const m of read('index.html').matchAll(/(?:href|src)="\.\/([^"]+)"/g)) if (!precache(m[1]!)) bad.push(`index.html ./${m[1]}를 담지 않음`);
    for (const i of (JSON.parse(read('public/manifest.webmanifest')) as { icons: { src: string }[] }).icons) if (!precache(i.src)) bad.push(`앱 정보 아이콘 ${i.src}를 담지 않음`);
    // 네트워크를 쓰는 곳: src/app의 fetch( 는 ?open= 받기(openUrl) 하나, 그 밖 길(XHR·sendBeacon·EventSource·WebSocket)은 0
    const nets: string[] = [];
    for (const [f, s] of ts) {
      if (f.startsWith('src/app/')) for (const m of s.matchAll(/\bfetch\(/g)) nets.push(`${f}:${s.slice(0, m.index).split('\n').length}`);
      if (/XMLHttpRequest|sendBeacon|new EventSource|new WebSocket/.test(s)) bad.push(`${f}: fetch 밖 네트워크 길`);
    }
    const app = read('src/app/app.ts');
    const openUrlAt = app.slice(0, app.indexOf('  async openUrl(')).split('\n').length;
    const openUrlEnd = app.slice(0, app.indexOf('  async openSample(')).split('\n').length;
    if (nets.length !== 1 || !nets[0]!.startsWith('src/app/app.ts:') || !(Number(nets[0]!.split(':')[1]) > openUrlAt && Number(nets[0]!.split(':')[1]) < openUrlEnd))
      bad.push(`src/app 네트워크 받기 자리 ${nets.join(' · ')}(openUrl ${openUrlAt}~${openUrlEnd} 하나여야 — 로컬 파일 열기는 네트워크를 쓰지 않는다)`);
    // (마) 새 원문은 사전 넷에 — 한글이 남지 않는다
    for (const code of ['en', 'ja', 'zh-CN', 'de'] as const) {
      const v = (catalogs as Record<string, Record<string, string>>)[code]![OFFLINE];
      if (!v || /[가-힣]/.test(v)) bad.push(`${code} 사전: 「${OFFLINE}」 → ${v}`);
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });
});

// ───────────────────────── (B) 워크플로 ─────────────────────────

describe('313차 (B) main 배포 실패가 묻히지 않는다 — PR 시험 조각 하나가 끝난 main 배포를 보고 실패면 경고(소스 글·셸)', () => {
  const STEP = 'Note a failed main deploy';
  /** 작업 하나의 글(다음 작업 머리 앞까지 — liveregion291 꼴) */
  const job = (text: string, name: string): string => {
    const i = text.indexOf(`\n  ${name}:\n`);
    if (i < 0) return '';
    const rest = text.slice(i + 1);
    const j = rest.slice(1).search(/\n {2}[a-z][\w-]*:\n/);
    return j < 0 ? rest : rest.slice(0, j + 2);
  };
  const ci = read('.github/workflows/ci.yml');
  const test = job(ci, 'test');
  const steps = test.split(/\n(?= {6}- (?:name|uses|run):)/);
  const step = steps.find((s) => s.includes(`- name: ${STEP}\n`)) ?? '';
  /** run: | 몸통(10칸 들여 씀을 걷음) */
  const script = step
    .split('\n')
    .slice(step.split('\n').findIndex((l) => /^ {8}run: \|$/.test(l)) + 1)
    .filter((l) => /^ {10}/.test(l) || l === '')
    .map((l) => l.slice(10))
    .join('\n');

  it('조각 5 하나(벽시계 밖)·실패해도 PR 검사 통과·읽기 권한만, 끝난 main 배포 하나를 gh로 본다', () => {
    const bad: string[] = [];
    if (!step) bad.push(`ci.yml test 작업에 「${STEP}」 단계 없음`);
    const shards = /\n {8}shard: \[([\d, ]+)\]\n/.exec(test)?.[1]?.split(', ').map(Number) ?? [];
    if (!/\n {8}if: \$\{\{ matrix\.shard == 5 \}\}\n/.test(step) || !shards.includes(5)) bad.push(`조각 5 하나에서만이 아님(조각 ${shards.join(',')})`);
    if (!/\n {8}continue-on-error: true\n/.test(step)) bad.push('continue-on-error: true 없음(실패해도 PR 검사를 실패로 만들지 않아야)');
    if (!/\n {8}timeout-minutes: \d+\n/.test(step)) bad.push('단계 timeout-minutes 없음');
    if (!/\n {8}env:\n {10}GH_TOKEN: \$\{\{ github\.token \}\}\n/.test(step)) bad.push('GH_TOKEN 없음');
    if (!script.includes('gh run list --repo "$GITHUB_REPOSITORY" --workflow deploy.yml --branch main --status completed --limit 1') || !/\|\| true\)/.test(script)) bad.push(`끝난 main 배포 하나를 보는 줄·|| true 없음: ${script.split('\n')[0]}`);
    if (!script.includes('::warning title=Main deploy failed::') || !script.includes('>> "$GITHUB_STEP_SUMMARY"')) bad.push('경고 줄·작업 요약 줄 없음');
    // 차례: 러너 정보 뒤·npm ci 앞(저장소·빌드에 기대지 않는다 — 시험이 실패해도 돈다)
    const at = (k: string): number => steps.findIndex((s) => s.includes(k));
    if (!(at('- name: Runner info') < at(`- name: ${STEP}`) && at(`- name: ${STEP}`) < at('- run: npm ci'))) bad.push('단계 차례가 러너 정보 뒤·npm ci 앞이 아님');
    // 권한: 그 작업만 actions: read(읽기만) — 워크플로 위와 다른 워크플로는 그대로
    if (!/\n {4}permissions:\n {6}contents: read\n {6}actions: read\n/.test(test)) bad.push('test 작업 권한이 contents: read·actions: read가 아님');
    if (!/\npermissions:\n {2}contents: read\n/.test(ci)) bad.push('ci.yml 위 권한이 바뀜');
    for (const f of ['deploy.yml', 'mobile-validation.yml']) if (/actions: (read|write)/.test(read(`.github/workflows/${f}`))) bad.push(`${f}에 actions 권한(이 단계 밖)`);
    if ((ci + read('.github/workflows/deploy.yml') + read('.github/workflows/mobile-validation.yml')).split(`- name: ${STEP}`).length - 1 !== 1) bad.push('경고 단계가 하나가 아님');
    // 333차(NC 319차 꼴): 끝난 배포가 cancelled일 때만 그 실행의 작업 목록을 한 번 더(gh 부름 둘 — 목록·그 실행), 제한 값(분)은 deploy.yml 작업 제한과 같다
    const limits = Object.fromEntries([...step.matchAll(/\n {10}(BUILD|TEST|DEPLOY)_LIMIT_MIN: (\d+)/g)].map((m) => [m[1]!.toLowerCase(), Number(m[2])]));
    const deploy = read('.github/workflows/deploy.yml');
    for (const name of ['build', 'test', 'deploy']) {
      const want = Number(/^ {4}timeout-minutes: (\d+)\s*$/m.exec(job(deploy, name))?.[1] ?? NaN);
      if (limits[name] !== want) bad.push(`${name} 제한 ${limits[name]}분 ≠ deploy.yml ${want}분`);
    }
    if (script.split(/\bgh /).length - 1 !== 2) bad.push(`gh 부름 ${script.split(/\bgh /).length - 1}(목록 하나·취소일 때 그 실행 하나여야)`);
    const cancelled = script.slice(script.indexOf('cancelled*)'), script.indexOf('esac'));
    if (!cancelled.includes('gh run view "${last##*/}" --repo "$GITHUB_REPOSITORY" --json jobs') || !/\|\| true\)/.test(cancelled)) bad.push('취소 갈래에 그 실행 작업 목록 받기·|| true 없음');
    if (!cancelled.includes('::warning title=Main deploy timed out::') || !cancelled.includes('>> "$GITHUB_STEP_SUMMARY"')) bad.push('취소 갈래 경고 줄·작업 요약 줄 없음');
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('셸: 실패·시간 끊김이면 경고 한 줄과 요약 한 줄, 성공·취소·gh 실패면 경고 없이 0으로 끝난다(가짜 gh) — 333차: 취소가 작업 제한에 닿았으면 경고(그 실행 한 번 더)', () => {
    const bad: string[] = [];
    // 작업 요약은 이 시험이 만든 임시 폴더 안 파일로(끝에 지움). 313차 #359: 요약을 표준 출력 장치 파일로 주었더니 GitHub 러너에서 vitest가 띄운 자식 셸은
    // 그것을 열지 못해(「No such device or address」) 실패했다 — 로컬 터미널에서만 열린다. tests/ci-devstdout313.test.ts가 그 꼴(장치 파일 경로 글자)을 막는다
    const dir = mkdtempSync(join(tmpdir(), 'offline313-'));
    let n = 0;
    // 333차: 단계 env의 작업 제한(분)을 셸에 그대로(위 단언이 deploy.yml과 견줌)
    const limits = Object.fromEntries([...step.matchAll(/\n {10}((?:BUILD|TEST|DEPLOY)_LIMIT_MIN): (\d+)/g)].map((m) => [m[1]!, m[2]!]));
    /** 가짜 gh: run list는 거른 글(FAKE_GH) 그대로, run view는 FAKE_JOBS를 시스템 jq로 --jq 거르개에(a11yprefs315 꼴) — 비면 실패. 부른 기록은 CALLS 파일 */
    const gh = String.raw`
gh() {
  echo "$*" >> "$CALLS"
  if [ "$1 $2" = "run view" ]; then
    local filter=""
    while [ $# -gt 0 ]; do
      case "$1" in --jq) filter="$2"; shift ;; esac
      shift
    done
    if [ -z "$FAKE_JOBS" ]; then echo 'HTTP 502' >&2; return 1; fi
    printf '%s' "$FAKE_JOBS" | jq -r "$filter"
    return
  fi
  if [ -n "$FAKE_GH" ]; then printf '%s\n' "$FAKE_GH"; else echo 'HTTP 403: Resource not accessible by integration' >&2; return 1; fi
}
`;
    const run = (fake: string | null, jobs = ''): { out: string; summary: string; code: number | null; views: number } => {
      const summaryFile = join(dir, `summary-${++n}.md`);
      const callsFile = join(dir, `calls-${n}.txt`);
      const r = spawnSync('bash', ['-e', '-c', gh + script], {
        encoding: 'utf8',
        env: { PATH: process.env.PATH, GITHUB_REPOSITORY: 'owner/repo', GITHUB_STEP_SUMMARY: summaryFile, CALLS: callsFile, FAKE_JOBS: jobs, ...limits, ...(fake === null ? {} : { FAKE_GH: fake }) },
      });
      const calls = existsSync(callsFile) ? readFileSync(callsFile, 'utf8') : '';
      return { out: r.stdout + r.stderr, summary: existsSync(summaryFile) ? readFileSync(summaryFile, 'utf8') : '', code: r.status, views: calls.split('run view').length - 1 };
    };
    /** 가짜 작업 목록: [이름, 결론, 걸린 초] — 시작은 같은 때 */
    const jobsOf = (...list: [string, string, number][]): string =>
      JSON.stringify({ jobs: list.map(([name, conclusion, s]) => ({ name, conclusion, startedAt: '2026-12-03T10:00:00Z', completedAt: new Date(Date.parse('2026-12-03T10:00:00Z') + s * 1000).toISOString().replace('.000Z', 'Z') })) });
    try {
      if (!script) bad.push('셸 몸통 없음');
      else {
        const url = 'https://github.com/owner/repo/actions/runs/1';
        for (const c of ['failure', 'timed_out', 'startup_failure']) {
          const r = run(`${c} 9729f902 ${url}`);
          if (r.code !== 0 || r.out.split('::warning title=Main deploy failed::').length - 1 !== 1 || !r.out.includes(url)) bad.push(`${c}: 끝 ${r.code} · ${r.out.trim()}`);
          if (r.summary.split('Main deploy failed:').length - 1 !== 1 || !r.summary.includes(`${c} 9729f902 ${url}`)) bad.push(`${c}: 작업 요약 「${r.summary.trim()}」 — 실패 줄 하나여야`);
          if (r.views !== 0) bad.push(`${c}: 그 실행 작업 목록을 ${r.views}번 받음(취소일 때만)`);
        }
        for (const fake of ['success 7b5e3459 ' + url, 'cancelled 4c51bf53 ' + url, '', null]) {
          const r = run(fake);
          if (r.code !== 0 || r.out.includes('::warning') || r.summary !== '') bad.push(`${fake ?? 'gh 실패'}: 끝 ${r.code} · ${r.out.trim()} · 요약 「${r.summary.trim()}」`);
          if (r.views !== (fake?.startsWith('cancelled') ? 1 : 0)) bad.push(`${fake ?? 'gh 실패'}: 그 실행 작업 목록 받기 ${r.views}번`);
        }
        // 333차: 취소된 배포 — 사이트를 내는 작업이 제한(분 × 60)에 30초 안으로 닿았으면 경고·요약 한 줄, 뒤 병합에 밀린 짧은 취소·기준 보고서·성공 작업은 조용히
        const cancel = `cancelled 4c51bf53 ${url}`;
        const hits: [string, [string, string, number][], string | null][] = [
          ['시험 조각 15분', [['build', 'success', 20], ['test (3/5)', 'cancelled', 900], ['deploy', 'skipped', 0]], 'test (3/5) 900s'],
          ['빌드 9분 35초', [['build', 'cancelled', 575]], 'build 575s'],
          ['올리기 14분 50초', [['deploy', 'cancelled', 890]], 'deploy 890s'],
          ['뒤 병합에 밀림(58초)', [['build', 'cancelled', 58], ['test (1/5)', 'cancelled', 58]], null],
          ['빌드 9분 29초(30초 밖)', [['build', 'cancelled', 569]], null],
          ['기준 보고서 15분(사이트 밖)', [['baseline-reports', 'cancelled', 900]], null],
          ['성공한 긴 작업', [['test (2/5)', 'success', 900]], null],
        ];
        for (const [what, list, want] of hits) {
          const r = run(cancel, jobsOf(...list));
          const warned = r.out.split('::warning title=Main deploy timed out::').length - 1;
          if (r.code !== 0 || r.views !== 1) bad.push(`${what}: 끝 ${r.code} · 작업 목록 받기 ${r.views}번`);
          if (want === null) {
            if (warned || r.summary !== '') bad.push(`${what}: 경고가 나옴 — ${r.out.trim()} · 요약 「${r.summary.trim()}」`);
          } else if (warned !== 1 || !r.out.includes(want) || r.summary.split('Main deploy timed out:').length - 1 !== 1 || !r.summary.includes(`(${want})`)) {
            bad.push(`${what}: 경고·요약 한 줄(${want})이어야 — ${r.out.trim()} · 요약 「${r.summary.trim()}」`);
          }
        }
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('318차: 앱 번들 꾸러미 취약점 알림(NC 304차 꼴) — 조각 5 하나·실패해도 PR 검사 통과·잠금 파일만 읽어 npm ci 앞·개발 도구 셈 밖·판을 바꾸지 않음', () => {
    const bad: string[] = [];
    const AUDIT = 'Audit app bundle packages';
    const s = steps.find((x) => x.includes(`- name: ${AUDIT}\n`)) ?? '';
    if (!s) bad.push(`ci.yml test 작업에 「${AUDIT}」 단계 없음`);
    if (!/\n {8}if: \$\{\{ matrix\.shard == 5 \}\}\n/.test(s)) bad.push('조각 5 하나에서만이 아님(벽시계 밖 조각)');
    if (!/\n {8}continue-on-error: true\n/.test(s)) bad.push('continue-on-error: true 없음(실패해도 PR 검사를 실패로 만들지 않아야)');
    if (!/\n {8}timeout-minutes: 2\n/.test(s)) bad.push('단계 timeout-minutes 2 없음');
    if (!/\n {8}run: npm audit --omit=dev --audit-level=high$/.test(s.trimEnd())) bad.push(`명령 줄이 다름: ${s.trim().split('\n').at(-1)}`);
    const at = (k: string): number => steps.findIndex((x) => x.includes(k));
    if (!(at('uses: actions/setup-node@v5') < at(`- name: ${AUDIT}`) && at(`- name: ${AUDIT}`) < at('- run: npm ci'))) bad.push('단계 차례가 setup-node 뒤·npm ci 앞이 아님');
    if ((ci + read('.github/workflows/deploy.yml') + read('.github/workflows/mobile-validation.yml')).split('npm audit').length - 1 !== 1) bad.push('npm audit 단계가 하나가 아님');
    if (/npm audit fix|npm install |npm update/.test(ci)) bad.push('꾸러미 판을 바꾸는 명령이 있음');
    expect(bad, bad.join('\n')).toEqual([]);
  });
});

// ───────────────────────── 실제 앱 공용 틀 ─────────────────────────

type AppModule = typeof import('../../src/app/app');
type I18nModule = typeof import('../../src/app/i18n');
type CoreModule = typeof import('../../src/app/core');
type Doc = ReturnType<typeof rowDoc>;
/** 시험에서 보는 앱 안쪽 */
interface Inner {
  els: { notice: HTMLElement };
  doc: Doc | null;
  viewer: { dispose(): void } | null;
  measureTool: { dispose(): void } | null;
  panel: { el: HTMLElement; show(d: Doc): void; rerender(): void };
  shortcutsClose: (() => void) | null;
  mount(): void;
  refreshChrome(): void;
  openFile(f: File): Promise<boolean>;
  openFirst(f: Iterable<File>): Promise<boolean>;
  openUrl(url: string): Promise<void>;
  openShortcuts(): void;
  ensureViewer(again?: () => unknown): Promise<boolean>;
  toggleMeasure(on?: boolean): void;
}

/** 연결: 거짓이면 navigator.onLine 거짓·fetch 거절·흉내 조각 받기 실패 */
let online = true;
let fetches = 0;
/** 이어진 때 fetch 답(받기 실패 — 304차 길) */
const fakeFetch = async (): Promise<Response> => {
  fetches++;
  if (!online) throw new TypeError('Failed to fetch');
  return { ok: false, status: 404, blob: async () => new Blob([]) } as unknown as Response;
};

// 해석 워커를 같은 스레드에서(embed305·openlink304 꼴)
let current: FakeParseWorker | null = null;
const scope = {
  onmessage: null as ((ev: MessageEvent) => unknown) | null,
  postMessage(data: unknown): void {
    const w = current;
    if (w) setTimeout(() => w.deliver(data), 0);
  },
};
class FakeParseWorker {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: ErrorEvent) => void) | null = null;
  private dead = false;
  constructor(url: URL | string) {
    if (!String(url).includes('parse.worker')) throw new Error('이 시험은 해석 워커만 흉내 낸다');
    current = this;
  }
  postMessage(data: unknown): void {
    if (this.dead) return;
    setTimeout(() => void scope.onmessage?.({ data } as MessageEvent), 0);
  }
  deliver(data: unknown): void {
    if (!this.dead) this.onmessage?.({ data } as MessageEvent);
  }
  terminate(): void {
    this.dead = true;
    if (current === this) current = null;
  }
}

/** 다시 그리기·번역층을 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 13번) */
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
/** 조건이 설 때까지(마감 5초). 서지 않으면 false */
async function until(ok: () => boolean): Promise<boolean> {
  try {
    await vi.waitFor(
      () => {
        if (!ok()) throw new Error('아직');
      },
      { timeout: 5_000, interval: 5 },
    );
    return true;
  } catch {
    return false;
  }
}

const undo: (() => void)[] = [];
/** 전역 칸을 바꾸고 되돌림을 적는다(없던 칸은 지운다) */
function swap(target: object, key: string, desc: PropertyDescriptor): void {
  const before = Object.getOwnPropertyDescriptor(target, key);
  Object.defineProperty(target, key, { configurable: true, ...desc });
  undo.push(() => {
    if (before) Object.defineProperty(target, key, before);
    else Reflect.deleteProperty(target, key);
  });
}
const uncaught: string[] = [];
let mod: AppModule;
const apps: Inner[] = [];

function mount(m: AppModule): Inner {
  document.body.innerHTML = '';
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new m.SkpViewerApp(root) as unknown as Inner;
  app.mount();
  apps.push(app);
  return app;
}
const button = (root: Element, label: string): HTMLButtonElement | undefined => [...root.querySelectorAll('button')].find((b) => b.textContent === label);
const labels = (root: Element): string => [...root.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') ?? b.textContent ?? '').join('·');

beforeAll(async () => {
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(공용 5번 — 모두 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const p of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/shortcuts')]) await p;
  const selfDesc = Object.getOwnPropertyDescriptor(globalThis, 'self');
  Object.defineProperty(globalThis, 'self', { value: scope, configurable: true, writable: true });
  try {
    await import('../../src/worker/parse.worker');
  } finally {
    if (selfDesc) Object.defineProperty(globalThis, 'self', selfDesc);
    else Reflect.deleteProperty(globalThis, 'self');
  }
  mod = await import('../../src/app/app');
  vi.stubGlobal('Worker', FakeParseWorker);
  vi.stubGlobal('fetch', fakeFetch);
  vi.stubGlobal('ResizeObserver', class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  });
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
  swap(navigator, 'onLine', { get: () => online });
  if (typeof Blob.prototype.arrayBuffer !== 'function') {
    Blob.prototype.arrayBuffer = function (this: Blob): Promise<ArrayBuffer> {
      return new Promise((ok, fail) => {
        const fr = new FileReader();
        fr.onload = () => ok(fr.result as ArrayBuffer);
        fr.onerror = () => fail(fr.error);
        fr.readAsArrayBuffer(this);
      });
    };
    undo.push(() => Reflect.deleteProperty(Blob.prototype, 'arrayBuffer'));
  }
  const u = URL as unknown as Record<string, unknown>;
  const urls = [u.createObjectURL, u.revokeObjectURL];
  u.createObjectURL = () => 'blob:r313';
  u.revokeObjectURL = () => {};
  undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = urls));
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
  const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
  undo.push(() => spy.mockRestore());
  const onRejection = (r: unknown): void => void uncaught.push(`약속 거부: ${String(r)}`);
  const onException = (e: unknown): void => void uncaught.push(`예외: ${String(e)}`);
  const onWinError = (e: ErrorEvent): void => void uncaught.push(`창 오류: ${String(e.error ?? e.message)}`);
  const onWinRejection = (e: PromiseRejectionEvent): void => void uncaught.push(`창 약속 거부: ${String(e.reason)}`);
  process.on('unhandledRejection', onRejection);
  process.on('uncaughtException', onException);
  window.addEventListener('error', onWinError);
  window.addEventListener('unhandledrejection', onWinRejection);
  undo.push(() => {
    process.off('unhandledRejection', onRejection);
    process.off('uncaughtException', onException);
    window.removeEventListener('error', onWinError);
    window.removeEventListener('unhandledrejection', onWinRejection);
  });
});

/** 가짜 받기 실패를 건 모듈(ㄷ) — 끝에 푼다 */
const MOCKED = ['../../src/app/shortcuts', '../../src/app/exporter', '../../src/app/sample', '../../src/app/attrview', '../../src/app/infotab', '../../src/app/core', ...['en', 'ja', 'zh-CN', 'de'].map((c) => `../../site/locales/${c}.json`)];
let dispose: (() => void) | undefined;

afterAll(() => {
  dispose?.();
  for (const a of apps) {
    a.shortcutsClose?.();
    a.measureTool?.dispose();
    a.viewer?.dispose();
  }
  for (const p of MOCKED) vi.doUnmock(p);
  vi.resetModules();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  online = true;
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
});

// ───────────────────────── (ㄴ) 미리 담은 조각으로 — 네트워크 없이 ─────────────────────────

describe('313차 (ㄴ) 실제 앱 — 끊긴 채(미리 담은 조각): 로컬 파일 열기·여러 파일 놓기·측정 도구·단축키 창이 네트워크 없이 된다', () => {
  it('(라) navigator.onLine 거짓·fetch 거절에서 열기·놓기·측정·단축키 창 — 받기 0·오류 알림 0·잡히지 않은 오류 0', async () => {
    const bad: string[] = [];
    online = false;
    fetches = 0;
    const errs = uncaught.length;
    const a = mount(mod);
    const n = a.els.notice;
    const bytes = sampleSkpBytes();
    if (!(await a.openFile(new File([bytes as BlobPart], 'house.skp')))) bad.push(`(라) 로컬 파일을 열지 못함: ${n.textContent}`);
    if (!a.doc || !a.viewer) bad.push('(라) 문서·3D 보기 없음');
    if (!n.hidden && /error/.test(n.className)) bad.push(`(라) 열기 뒤 오류 알림: ${n.textContent}`);
    // 끌어 놓기·설치 앱 파일 열기(openFirst — 293·305·312차)
    if (!(await a.openFirst([new File([bytes as BlobPart], 'a.skp'), new File([bytes as BlobPart], 'b.skp')]))) bad.push('(라) 여러 파일 놓기: 첫 파일을 열지 못함');
    if (!/놓은 파일 2개 가운데 "a\.skp"만 열었습니다/.test(n.textContent ?? '')) bad.push(`(라) 여러 파일 놓기 안내: ${n.textContent}`);
    // 측정 도구(문서를 열 때 받기 시작 — 미리 담은 조각)
    if (!(await until(() => !!a.measureTool))) bad.push('(라) 측정 도구를 만들지 못함');
    a.toggleMeasure(true);
    await settle();
    if (!n.hidden && /error/.test(n.className)) bad.push(`(라) 측정 도구 켜기 뒤 오류 알림: ${n.textContent}`);
    a.toggleMeasure(false);
    // 단축키 창(누를 때 받는 조각)
    a.openShortcuts();
    if (!(await until(() => !!document.querySelector('.sc-box')))) bad.push('(라) 단축키 창이 열리지 않음');
    a.shortcutsClose?.();
    if (fetches) bad.push(`(라) 로컬 열기·도구가 네트워크 받기 ${fetches}번`);
    if (uncaught.length > errs) bad.push(...uncaught.slice(errs));
    a.measureTool?.dispose();
    a.viewer?.dispose();
    a.viewer = null;
    online = true;
    expect(bad, bad.join('\n')).toEqual([]);
  });
});

// ───────────────────────── (ㄷ) 늦은 조각 받기 실패 흉내 ─────────────────────────

/** 브라우저가 조각을 받지 못한 꼴의 오류(app.ts isChunkLoadError가 알아본다) */
const chunkError = (name: string): TypeError => new TypeError(`Failed to fetch dynamically imported module: http://x/assets/${name}-x.js`);
/** 끊긴 동안만 던지는 가짜 받기(공장이 던지면 vitest는 캐시하지 않아 다음 받기에서 다시 부른다 — 228차 꼴). 이어지면 원래 모듈 */
const gated =
  (name: string) =>
  async (importOriginal: () => Promise<unknown>): Promise<unknown> => {
    if (!online) throw chunkError(name);
    return importOriginal();
  };

describe('313차 (ㄷ) 실제 앱 — 늦은 조각을 받지 못함(서비스 워커가 맡지 않은 쪽): 끊긴 까닭·다시 시도, 끊긴 동안 새로 고침 권하지 않음, 이어지면 다시 받음', () => {
  it('(나)(다)(마) 알림 상자(키보드 바로 가기·언어 사전·3D 보기·측정 도구·?open=)·탭 몸통·속성 사전 칸', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    vi.resetModules();
    for (const p of MOCKED) vi.doUnmock(p);
    vi.doMock('../../src/app/shortcuts', gated('shortcuts'));
    vi.doMock('../../src/app/infotab', gated('infotab'));
    vi.doMock('../../src/app/attrview', gated('attrview'));
    vi.doMock('../../site/locales/de.json', gated('de'));
    // 코어 입구·측정 도구는 늘 받지 못함(조각 오류일 때만 다시 시도 — 229차 시험 꼴). 이 길의 온라인 새로 고침(바)도 함께 본다
    vi.doMock('../../src/app/core', async (importOriginal) => {
      const m = await importOriginal<CoreModule>();
      return { ...m, loadViewerCore: () => Promise.reject(chunkError('index')), loadMeasure: () => Promise.reject(chunkError('measure')) };
    });
    const m2 = (await import('../../src/app/app')) as AppModule;
    const i18n = (await import('../../src/app/i18n')) as I18nModule;
    const core = (await import('../../src/app/core')) as CoreModule;
    history.replaceState(null, '', '/opencad-skp/');
    online = false;
    const a = mount(m2);
    dispose = await i18n.installLocalization(document.getElementById('app')!, (...x) => (a as unknown as { loadFailed: (...y: unknown[]) => void }).loadFailed(...x));
    const n = a.els.notice;
    const title = (): string => n.querySelector('.notice-text b')?.textContent ?? '';
    const text = (): string => n.querySelector('.notice-text > span')?.textContent ?? '';
    /** 다시 시도를 누르고(✕처럼 닫힘) 다시 뜬 알림을 기다린다 */
    const press = async (): Promise<void> => {
      button(n, RETRY)?.click();
      await until(() => !n.hidden);
      await settle();
    };
    /** 끊긴 동안 알림 하나: 글·버튼을 보고, 다시 시도를 두 번 더 눌러도 새로 고침이 아닌지 본다(알림은 앞 걸음 끝에 ✕로 닫아 둠 — 뜨기만 기다린다) */
    const offlineNotice = async (what: string, show: () => unknown, head: string, body: string): Promise<void> => {
      void show();
      if (!(await until(() => !n.hidden))) {
        bad.push(`${what}: 알림이 뜨지 않음`);
        return;
      }
      await settle();
      for (let k = 1; k <= 3; k++) {
        const got = `${title()} | ${text()} | ${labels(n)}`;
        if (title() !== head || text() !== body || RAW.test(n.textContent ?? '')) bad.push(`${what} ${k}번째: ${got} — 「${head} | ${body}」여야`);
        if (labels(n) !== `${RETRY}·알림 닫기`) bad.push(`${what} ${k}번째: 버튼 ${labels(n)} — 끊긴 동안은 다시 시도여야(새로 고침이면 맡지 않은 쪽이 브라우저 연결 없음 쪽으로 바뀌어 연 문서를 잃음)`);
        if (n.getAttribute('role') !== 'alert') bad.push(`${what} ${k}번째: role ${n.getAttribute('role')}(alert여야 — 화면 읽기)`);
        if (k < 3 && button(n, RETRY)) await press();
      }
    };
    const loadFail = (name: string): string => `${name}을(를) 불러오지 못했습니다.`;

    // ① 키보드 바로 가기(누를 때 받는 조각 — loadFailed) → 이어지면 다시 시도가 다시 받아 창이 열린다
    await offlineNotice('키보드 바로 가기', () => a.openShortcuts(), loadFail('키보드 바로 가기'), OFFLINE);
    online = true;
    button(n, RETRY)?.click();
    if (!(await until(() => !!document.querySelector('.sc-box')))) bad.push('키보드 바로 가기: 이어진 뒤 다시 시도가 다시 받지 않음(창이 열리지 않음)');
    if (!n.hidden) bad.push(`키보드 바로 가기: 받은 뒤 실패 알림이 남음 ${n.textContent}`);
    a.shortcutsClose?.();
    online = false;

    // ② 언어 사전(독일어 — 번역층 onFail → loadFailed, 이름은 원어 이름)
    const de = languages.find((l) => l.code === 'de')!.label;
    await offlineNotice('언어 사전', () => document.querySelector<HTMLButtonElement>('[data-language="de"]')!.click(), loadFail(de), OFFLINE);
    if (document.documentElement.lang === 'de') bad.push('언어 사전: 받지 못했는데 언어가 바뀜');
    (n.lastElementChild as HTMLElement).click();

    // ③ 3D 보기(코어 입구 — 다시 열 길이 있는 열기) ④ 측정 도구: 글은 끊긴 때 꼴(229차 그대로), 버튼만 끊긴 동안 다시 시도
    const again = (): Promise<boolean> => a.ensureViewer(again);
    await offlineNotice('3D 보기', again, '3D 보기를 열 수 없습니다', core.chunkFailText('viewer', false));
    (n.lastElementChild as HTMLElement).click();
    // 측정은 문서가 있어야 켠다(setMeasureMode — 232차 시험 꼴: 뷰어 없이 문서만)
    a.doc = rowDoc();
    await offlineNotice('측정 도구', () => a.toggleMeasure(), '측정 도구를 열 수 없습니다', core.chunkFailText('measure', false));
    (n.lastElementChild as HTMLElement).click();

    // ⑤ ?open= 링크 받기: 끊겼으면 브라우저 영어 원문 대신 끊김 글과 다시 시도 → 이어지면 다시 받는다(404면 304차 글 그대로 — 다시 시도 없음)
    fetches = 0;
    await offlineNotice('?open= 받기', () => a.openUrl('/models/house.skp'), '"house.skp" 파일을 받지 못했습니다', OFFLINE);
    const offTries = fetches;
    online = true;
    if (button(n, RETRY)) {
      button(n, RETRY)!.click();
      await until(() => fetches > offTries && !n.hidden);
      await settle();
      if (title() !== '"house.skp" 파일을 받지 못했습니다' || text() !== 'HTTP 404' || labels(n) !== '알림 닫기') bad.push(`?open= 이어진 뒤 다시 받기(404): ${title()} | ${text()} | ${labels(n)} — 304차 글·다시 시도 없음이어야`);
    }
    if (fetches !== offTries + 1 || offTries !== 3) bad.push(`?open= 받기 수 끊김 ${offTries}(3 — 처음·다시 시도 둘)·이어진 뒤 ${fetches - offTries}(1)`);
    (n.lastElementChild as HTMLElement).click();

    // (바) 온라인 실패는 그대로: 다시 시도 → 또 받지 못하면 새로 고침(새 판 뒤 옛 캐시 — 229·303차), 글은 온라인 꼴
    void again();
    await until(() => !n.hidden && !!button(n, RETRY));
    if (text() !== core.chunkFailText('viewer', true)) bad.push(`(바) 온라인 3D 보기 글: ${text()}`);
    await press();
    if (labels(n) !== `${RELOAD}·알림 닫기`) bad.push(`(바) 온라인 다시 시도 뒤 또 받지 못함: ${labels(n)} — 새로 고침이어야(229차 그대로)`);
    (n.lastElementChild as HTMLElement).click();
    online = false;

    // ⑥ 패널 탭 몸통(정보 탭 — 탭 몸통 조각을 받지 못함): 몸통 글에 끊긴 까닭, 끊긴 동안 다시 시도를 눌러도 다시 시도(그때마다 화면 읽기가 읽음) → 이어지면 몸통을 그린다
    const d = rowDoc();
    a.doc = d;
    a.refreshChrome();
    a.panel.show(d);
    const body = (): HTMLElement => a.panel.el.querySelector<HTMLElement>('.pbody')!;
    /** 받기 실패 글(몸통의 다른 안내 글 p.hint — 「3D나 구성 목록에서…」 등 — 과 가른다) */
    const hint = (): HTMLElement | null => [...body().querySelectorAll<HTMLElement>('p.hint')].find((p) => p.textContent?.includes('불러오지 못했습니다')) ?? null;
    d.panelTab = 'info';
    a.panel.rerender();
    const bodyCase = async (what: string, name: string): Promise<void> => {
      for (let k = 1; k <= 3; k++) {
        if (!(await until(() => !!(button(body(), RETRY) || button(body(), RELOAD))))) {
          bad.push(`${what} ${k}번째: 알림 글이 없음`);
          return;
        }
        await settle();
        const want = `${loadFail(name)} ${OFFLINE}`;
        if (hint()?.textContent !== want) bad.push(`${what} ${k}번째: 「${hint()?.textContent}」 — 「${want}」여야`);
        if (hint()?.getAttribute('role') !== 'alert') bad.push(`${what} ${k}번째: role ${hint()?.getAttribute('role')}(alert여야 — 다시 시도를 누른 뒤에도 읽힘)`);
        if (!button(body(), RETRY) || button(body(), RELOAD)) bad.push(`${what} ${k}번째: 버튼 ${labels(body())} — 끊긴 동안은 다시 시도여야`);
        if (k < 3) button(body(), RETRY)?.click();
      }
    };
    await bodyCase('정보 탭 몸통', '정보');
    online = true;
    button(body(), RETRY)?.click();
    if (!(await until(() => !hint() && body().querySelectorAll('.prop-row').length > 0))) bad.push(`정보 탭 몸통: 이어진 뒤 다시 시도가 다시 받지 않음(${body().textContent?.slice(0, 80)})`);

    // ⑦ 선택 탭 속성 사전 칸(탭 몸통은 받음 — 칸 조각만 받지 못함)
    online = false;
    d.attributes = [{ Render: { mode: 'fast' } }] as unknown as Doc['attributes'];
    d.modelAttrs = 0;
    d.panelTab = 'entity';
    a.panel.rerender();
    await bodyCase('속성 사전 칸', '속성 사전');
    online = true;
    button(body(), RETRY)?.click();
    if (!(await until(() => !hint()))) bad.push(`속성 사전 칸: 이어진 뒤 다시 시도가 다시 받지 않음(${hint()?.textContent})`);

    if (uncaught.length > errs) bad.push(...uncaught.slice(errs));
    expect(bad, bad.join('\n')).toEqual([]);
  });
});
