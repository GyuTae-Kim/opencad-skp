// @vitest-environment jsdom
/**
 * 335차: (A) 시간 지나 잃는 자료 감사(WCAG 2.2.6 시간 초과 — AAA라 어김이 아닌 판단 거리, NC 321차와 같은 주제) + (B) CI 실패 진단 요약 감사.
 * (A) 인지 장애·기억 장애·느리게 일하는 사용자는 「며칠 뒤 다시 오면 최근 문서가 있겠지」라고 믿는다 — 브라우저 정책(비공개 창 닫음·Safari 7일·저장 공간 압박)과
 * 앱의 시간 제한(지운 뒤 되돌리기 10초)이 자료를 모르게 없애지 않는지.
 * (가) 자료 자리 표(IndexedDB 둘·localStorage 열여덟·서비스 워커 캐시 하나 — 열쇠 이름·한도)를 소스와 견주고(새 열쇠가 생기면 표를 고친다),
 * (나) persist()·persisted()를 저절로 부르지 않는지(소스 글 0 + 실제 앱에서 가짜 navigator.storage 부름 수 0 — Firefox는 권한 물음 창을 띄운다(2.2.4)),
 * 최근 문서가 브라우저 지움에 사라질 수 있음을 카드 안내(335차 새 문단 — 새 원문 1)가 알리는지, (다) 되돌리기 10초가 숨은 탭 동안 멈추는지(335차 — 맴돌기·초점은 317차),
 * (마) 새 원문이 사전 넷에 있고 영어로 바꾸면 카드 글이 옮겨지는지 실제 앱(가짜 WebGL2·matchMedia — location334 꼴)에서 단언한다.
 * 판단 거리(고치지 않음)는 JUDGE 표 — 지금 꼴과 같은지 견준다(바뀌면 표를 고친다).
 * (B) ci.yml 시험 조각 맨 끝 「Note a cancelled test shard」(NC 321차 꼴 — 끊긴 실행에서만, 작업 목록 한 번, 작업 요약 한 줄)가 있고 조건·권한·제한 값이 맞는지,
 * 그 셸이 가짜 gh로 시간 제한·그룹 취소·gh 실패·작업 없음에서 요약 한 줄을 남기고 0으로 끝나는지(요약은 이 시험이 만든 임시 폴더 안 파일 — 공용 26번).
 * 어긴 것 목록 전체를 메시지로. 파일 끝에 이 파일이 바꾼 전역·가짜를 되돌린다(공용 규칙 18·19번). 기다림은 조건과 마감 시간(13번).
 */
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { SAME_KEY } from '../../src/app/poolstore';
import { STOCK_KEY } from '../../src/app/stockstore';
import { RECENT_DATA_STORE, RECENT_DB, RECENT_MAX, RECENT_MAX_BYTES, RECENT_STORE, RecentStore, SHARED_MAX_AGE_MS, recentId, type RecentBackend, type RecentData, type RecentEntry } from '../../src/app/recent';
import { THEME_KEY } from '../../src/app/theme';
import { LAYOUT_KEY, readLayout } from '../../src/app/layout';
import { FILE_BACKGROUND_KEY } from '../../src/app/backdrop';
import { CHAR_KEYS_KEY } from '../../src/app/keys';
import { GUIDE_FILES_MAX, GUIDE_STORE_KEY, GUIDE_STORE_MAX_CHARS } from '../../src/app/guidestore';
import { GUIDES_SHOWN_KEY } from '../../src/app/measure';
import { EDGE_KEY } from '../../src/app/edgestore';
import { LABEL_KEY } from '../../src/app/labelstore';
import { NEST_KEY } from '../../src/app/neststore';
import { BAR_KEY } from '../../src/app/barstore';
import { COST_KEY } from '../../src/app/coststore';
import { ORDER_KEY } from '../../src/app/orderstore';
import { CHECK_KEY } from '../../src/app/checkview';
import { LOAD_KEY } from '../../src/app/loadstore';
import { LEAD_KEY } from '../../src/app/leadstore';
import { HINGE_KEY } from '../../src/app/hingestore';
import { ROUTE_KEY } from '../../src/app/routestore';
import { RAIL_KEY } from '../../src/app/railstore';
import { TOP_KEY } from '../../src/app/topstore';
import { HANG_KEY } from '../../src/app/hangstore';
import { DROP_KEY } from '../../src/app/dropstore';
import { LIGHT_KEY } from '../../src/app/lightstore';
import { NICHE_KEY } from '../../src/app/nichestore';
import { PAINT_KEY } from '../../src/app/paintstore';
import { QUOTE_KEY } from '../../src/app/quotestore';
import { SHEETS_KEY } from '../../src/app/sheetstore';
import { KEEP_KEY } from '../../src/app/keepkey';
import { FINISH_KEY } from '../../src/app/finishstore';
import { SITES_KEY } from '../../src/app/fitstore';
import { SAW_KEY } from '../../src/app/sawstore';
import { SETS_KEY } from '../../src/app/setkey';
import { PAPER_KEY } from '../../src/app/paperstore';
import { SkpViewerApp } from '../../src/app/app';
import { installLocalization } from '../../src/app/i18n';
import { decomment } from '../decomment';

const ROOT = resolve(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');
const MB = 1024 * 1024;

/** 어긴 것 목록(시험이 어긴 것 전체를 메시지로 낸다) */
function checker(): { see(what: string, ok: boolean): void; bad: string[] } {
  const bad: string[] = [];
  return { bad, see: (what, ok) => void (ok || bad.push(what)) };
}

/** 335차 새 원문(최근 문서 카드 안내 아래 문단) */
const WIPE_NOTE = '브라우저가 사이트 자료를 지우면 사라집니다(비공개 창을 닫을 때, Safari에서 7일 동안 이 사이트를 열지 않을 때).';
const OLD_NOTE = '파일은 이 기기의 이 브라우저에만 저장되고, 서버로 보내지 않습니다.';

// ───────────────────────── (A) (가) 자료 자리 표 ─────────────────────────

/** 앱이 두는 자료 자리: [저장소, 이름, 한도, 지우는 조건, 사용자가 아는 길] — 셈 밖: site-kit(방문 통계 동의 열쇠 둘)·코어 */
const STORES: [where: string, name: string, limit: string, wipe: string, know: string][] = [
  ['IndexedDB', `${RECENT_DB}/${RECENT_STORE}`, `${RECENT_MAX}개`, '넘친 오래된 것·✕·모두 지우기·바이트 없는 줄·브라우저 지움', '카드 안내(335차 새 문단)'],
  ['IndexedDB', `${RECENT_DB}/${RECENT_DATA_STORE}`, `파일 ${RECENT_MAX_BYTES / MB} MB·공유 한 번 쓸 자리 ${SHARED_MAX_AGE_MS / 60_000}분`, '줄과 함께·10분 넘은 공유 사본·브라우저 지움', '카드 안내(335차 새 문단)'],
  // 609차
  ['IndexedDB', 'opencad-skp-pool/pool', '모음 하나(현장마다의 부품 목록과 윤곽, 자른 표시)', '「모두 비우기」·브라우저 지움', '「여러 현장 함께 재단」 안내(이 브라우저 밖으로 나가지 않음)와 모아 둔 현장들, 두지 못했으면 그렇다고'],
  ['localStorage', SAME_KEY, '같은 판으로 고른 짝 500개(두께·재질 이름은 지문만)', '오래전에 고른 짝부터·따로 앉히기로 고침·브라우저 지움', '「같은 판인지 고르기」 안내(다음에도 씁니다)와 고른 칸'],
  // 610차
  ['localStorage', STOCK_KEY, '장부 하나(재료와 사는 곳의 이름, 들어오고 나간 줄, 현장의 이름) — 자르지 않는다', '「장부에서 지우기」·저장한 장부로 바꿈·브라우저 지움', '「가진 재료와 발주」 안내(이 브라우저에만 적어 둠)와 보이는 줄들, 두지 못했으면 그렇다고'],
  ['localStorage', THEME_KEY, '값 하나', '「시스템」 고름·브라우저 지움', '테마 메뉴(기본값으로 보임)'],
  ['localStorage', LAYOUT_KEY, '패널 폭·시트 높이', '브라우저 지움', '보이는 크기(기본값)'],
  ['localStorage', GUIDES_SHOWN_KEY, '0/1', '브라우저 지움', '안내 보이기 칸(기본값)'],
  ['localStorage', GUIDE_STORE_KEY, `파일 ${GUIDE_FILES_MAX}개·${GUIDE_STORE_MAX_CHARS} 글자`, '오래 쓰지 않은 파일부터·안내 모두 지우기·브라우저 지움', '저장 실패 알림만(판단 거리)'],
  ['localStorage', FILE_BACKGROUND_KEY, '0/1', '브라우저 지움', '파일 배경 칸(기본값)'],
  ['localStorage', CHAR_KEYS_KEY, '0/1', '브라우저 지움', '문자 키 칸(기본값)'],
  // 566차
  ['localStorage', NEST_KEY, '단위마다 칸 넷과 돌리기·묶음 100개(두께·재질 이름은 지문만)', '오래전에 쓴 묶음부터·브라우저 지움', '「원판에 앉히기」 안내(이 브라우저에 기억)와 칸에 보이는 값'],
  // 612차
  ['localStorage', SAW_KEY, '값마다 40자, 겹칠 수는 20까지(미터와 인치 한 벌씩)', '브라우저 지움', '칸(원판을 켜는 차례 — 조기대의 가장 먼 자리 · 가장 긴 켜기 · 먼저 켤 쪽 · 겹쳐 켤 장수). 여기서 고른 것은 이 브라우저에 기억한다고 칸 아래에 적음'],
  ['localStorage', FINISH_KEY, '200개, 이름은 80자까지', '브라우저 지움', '칸(마감 바꿔 보기의 파일에 없는 재질 — 이름과 색, 615차). 이 브라우저에 기억한다고 칸 위에 적음'],
  // 616차
  ['IndexedDB', 'opencad-skp-cabs/cabs', '보관한 장마다 하나(가구의 모양과 이름, 재질의 이름과 색)와 채우던 벽 하나', '「빼기」·브라우저 지움', '「우리 장으로 벽 채우기」의 보관함 안내(이 브라우저에만 있고 파일로 옮긴다고 적음)'],
  ['IndexedDB', 'opencad-skp-finishes/pics', '재질마다 그림 하나(긴 쪽 1,024화소까지 줄인 것)', '「그림 빼기」·재질을 지움·브라우저 지움', '「마감 바꿔 보기」의 재질 칸 위 안내(이 기기 밖으로 나가지 않는다고 적음)'],
  ['localStorage', SITES_KEY, '이름 붙인 벽마다 잰 값(이름 60자). 수의 한도는 없음', '「기억에서 지우기」·브라우저 지움', '칸(현장 벽에 맞추기 — 기억한 벽 쓰기)'],
  // 613차
  ['localStorage', SETS_KEY, '사람이 더한 틀만(이름 60자, 구멍마다 네 수). 수의 한도는 없음', '「이 틀 지우기」 · 브라우저 지움', '칸(철물 구멍의 틀 — 이름과 구멍의 지름 · 깊이 · 자리, 짝, 철물의 종류의 지문). 기억하지 못하면 그렇다고 적고, 파일로 저장해 옮긴다'],
  // 574차
  ['localStorage', EDGE_KEY, '재질 100개(이름은 지문만)', '오래전에 고른 재질부터·고르기 끔·브라우저 지움', '「옆면 재질과 엣지」 안내(이 브라우저에 기억)와 체크'],
  ['localStorage', LABEL_KEY, '단위마다 종이와 칸 여섯', '브라우저 지움', '「이름표 인쇄」 안내(이 브라우저에 기억)와 칸에 보이는 값'],
  // 593차
  ['localStorage', KEEP_KEY, '모두 1,000,000 글자(이름은 지문만)', '오래 쓰지 않은 파일부터·「지우고 처음대로」·브라우저 지움', '판 부품 탭의 「이 파일에서 고친 것」(무엇을 기억했는지, 이 브라우저에만 있다는 것, 못 했으면 그렇다고)'],
  ['localStorage', BAR_KEY, '단위마다 칸 둘·묶음 100개(단면·재질 이름은 지문만)', '오래전에 쓴 묶음부터·브라우저 지움', '「각재 자르기」 안내(이 브라우저에 기억)와 칸에 보이는 값'],
  // 599차
  ['localStorage', ORDER_KEY, '서식마다 칸과 적는 법, 업체가 부르는 재질의 이름(모형의 재질 이름은 지문만)', '「서식 지우기」·브라우저 지움', '「재단 의뢰표」 안내(이 브라우저에 기억)와 고르는 서식의 목록'],
  // 606차
  ['localStorage', LOAD_KEY, '재질의 밀도 500개까지(이름 없이 지문만)', '브라우저 지움', '「포장과 출고」의 밀도 칸에 보이는 값'],
  // 620차
  ['localStorage', LEAD_KEY, '공정마다의 시간과 자리, 일하는 시간, 날짜마다의 시간 100줄, 실제로 걸린 시간 공정마다 10번(파일과 고객의 이름은 두지 않는다)', '브라우저 지움', '「공정 시간과 납기」의 칸에 보이는 값'],
  // 622차
  ['localStorage', PAINT_KEY, '도료의 이름(사람이 적은 것)과 횟수 · 칠하는 넓이 · 버리는 몫 · 통의 크기, 말릴 자리(재질과 부품의 이름은 두지 않는다)', '브라우저 지움', '「칠하기」의 칸에 보이는 값'],
  // 623차
  ['localStorage', HINGE_KEY, '경첩의 표와 쇼바의 표(사람이 적은 이름과 값), 자리의 한계(재질과 부품의 이름은 두지 않는다)', '브라우저 지움', '「문의 경첩과 쇼바」의 칸에 보이는 값'],
  // 624차
  ['localStorage', ROUTE_KEY, '라우터의 공구와 이송, 구멍마다 고른 공구, 원점과 안전 높이, 프로그램의 꼴(잰 두께와 부품 · 파일의 이름은 두지 않는다)', '브라우저 지움', '「라우터 프로그램」의 칸에 보이는 값'],
  // 625차
  ['localStorage', RAIL_KEY, '레일의 표(사람이 적은 이름과 값), 봐주는 폭과 처짐(재질과 부품의 이름은 두지 않는다)', '브라우저 지움', '「서랍과 레일」의 칸에 보이는 값'],
  ['localStorage', HANG_KEY, '사람이 넣은 고정하는 법의 표 하나(631차)', '브라우저 지움', '「판 부품」 탭의 벽에 다는 장의 고정(사람이 적은 고정의 이름, 견디는 값과 간격, 여유의 배수. 파일 이름은 넣지 않는다)'],
  ['localStorage', LIGHT_KEY, '사람이 넣은 프로파일 · 띠 · 안정기의 표와 여유 하나(632차)', '브라우저 지움', '「판 부품」 탭의 가구 속의 조명(사람이 적은 물건의 이름, 크기와 용량, 전압, 남길 살과 구멍의 지름. 파일 이름은 넣지 않는다)'],
  ['localStorage', DROP_KEY, '사람이 넣은 인덕션과 개수대의 표와 띄울 거리 하나(633차)', '브라우저 지움', '「판 부품」 탭의 위에서 놓는 인덕션과 개수대(사람이 적은 기구의 이름과 크기, 상판 끝까지 · 밑에 비울 거리, 배수구의 자리. 파일 이름은 넣지 않는다)'],
  ['localStorage', NICHE_KEY, '사람이 넣은 가전의 표 하나(630차)', '브라우저 지움', '「판 부품」 탭의 가전이 들어갈 자리(사람이 적은 가전의 이름, 크기와 띄울 거리. 파일 이름은 넣지 않는다)'],
  ['localStorage', TOP_KEY, '원판의 크기와 이음의 한도 하나(627차)', '브라우저 지움', '「판 부품」 탭의 상판을 나누고 잇기(상판과 이음의 자리, 파일 이름은 넣지 않는다)'],
  // 605차
  ['localStorage', QUOTE_KEY, '업체 하나(이름 · 연락처 · 조건 글 저마다 4,000자까지, 줄인 로고 하나)와 값을 정하는 법(파일의 것은 두지 않는다)', '브라우저 지움', '「견적서」의 칸에 보이는 업체의 것과 값'],
  // 604차
  ['localStorage', CHECK_KEY, '단위마다 값 다섯(한계 · 문을 여는 각 · 쓰는 두께)과 끈 것(파일의 것은 두지 않는다)', '브라우저 지움', '「만들기 전 점검」의 칸에 보이는 값과 꺼진 체크'],
  // 600차
  ['localStorage', SHEETS_KEY, '종이 · 한 장에 놓을 수 · 작성자, 파일마다 건명과 장면마다 고른 것(파일과 장면의 이름은 지문만, 60개 파일까지)', '오래 쓰지 않은 파일부터·브라우저 지움', '「도면」 탭의 칸(고친 것이 그대로 남아 있음)과 저장하지 못했을 때의 상태 줄'],
  // 598차
  ['localStorage', COST_KEY, '통화 하나와 값 2,000개(재질과 철물의 이름은 지문만)', '오래전에 넣은 값부터·칸을 비움·브라우저 지움', '「재료비 셈」의 「값 옮기기」 안내(이 브라우저에 기억)와 칸에 보이는 값'],
  ['localStorage', PAPER_KEY, '단위마다 종이 하나', '브라우저 지움', '종이 칸에 보이는 값과 「이 파일에서 고친 것」의 안내'],
  ['Cache Storage', 'opencad-skp-<판>', '미리 담을 목록', '새 판이 맡을 때 옛 판 캐시', '앱 파일(사용자 자료 아님)'],
];

/** src 아래 .ts 글 [상대 경로, 글] */
function srcFiles(): [string, string][] {
  const dir = join(ROOT, 'src');
  return (readdirSync(dir, { recursive: true }) as string[])
    .filter((f) => f.endsWith('.ts'))
    .map((f) => f.split(sep).join('/'))
    .map((f) => [`src/${f}`, read(`src/${f}`)]);
}

describe('335차 (A) (가)·(나) 자료 자리 표 — 열쇠·한도가 소스와 같고, persist()를 저절로 부르지 않는다', () => {
  it('IndexedDB 다섯·localStorage 서른둘·캐시 하나 — 소스의 열쇠 글자·한도·서비스 워커 같은 이름, persist·persisted 0', () => {
    const c = checker();
    c.see(`시험 틀: 자리 ${STORES.length}(마흔)`, STORES.length === 40);
    // 열쇠·한도(바뀌면 표와 카드 안내를 함께 본다)
    c.see(`최근 문서 DB ${RECENT_DB}/${RECENT_STORE}·${RECENT_DATA_STORE}`, RECENT_DB === 'opencad-skp' && RECENT_STORE === 'recent' && RECENT_DATA_STORE === 'recent-data');
    c.see(`최근 문서 한도 ${RECENT_MAX}개·${RECENT_MAX_BYTES} B·공유 자리 ${SHARED_MAX_AGE_MS} ms`, RECENT_MAX === 8 && RECENT_MAX_BYTES === 60 * MB && SHARED_MAX_AGE_MS === 600_000);
    c.see(`파일별 안내 한도 ${GUIDE_FILES_MAX}개·${GUIDE_STORE_MAX_CHARS}글자`, GUIDE_FILES_MAX === 40 && GUIDE_STORE_MAX_CHARS === 400_000);
    // localStorage 열쇠: src의 'opencad-skp.…' 글자 모두 = 표의 스물둘(새 열쇠가 생기면 표를 고친다)
    const files = srcFiles();
    const literal = new Set<string>();
    for (const [, t] of files) for (const m of t.matchAll(/'(opencad-skp\.[\w-]+)'/g)) literal.add(m[1]!);
    const table = STORES.filter((s) => s[0] === 'localStorage').map((s) => s[1]);
    c.see(`localStorage 열쇠 — src ${[...literal].sort().join(' ')} · 표 ${[...table].sort().join(' ')}`, JSON.stringify([...literal].sort()) === JSON.stringify([...table].sort()));
    // IndexedDB를 여는 곳은 recent.ts와 poolstore.ts(609차 — 다른 DB), finishpics.ts(616차 — 다른 DB), cabstore.ts(617차 — 다른 DB)와 서비스 워커(공유 받기 — recent.ts와 같은 DB 이름·한도)
    const idb = files.filter(([, t]) => /\bindexedDB\b/.test(decomment(t))).map(([f]) => f);
    c.see(`IndexedDB를 쓰는 src ${idb.join(' ')}(cabstore.ts·finishpics.ts·poolstore.ts·recent.ts)`, JSON.stringify([...idb].sort()) === JSON.stringify(['src/app/cabstore.ts', 'src/app/finishpics.ts', 'src/app/poolstore.ts', 'src/app/recent.ts']));
    c.see('장의 보관함의 DB 이름이 표와 같지 않음', read('src/app/cabstore.ts').includes("['opencad-skp-cabs', 'cabs']"));
    c.see('재질 그림의 DB 이름이 표와 같지 않음', read('src/app/finishpics.ts').includes("['opencad-skp-finishes', 'pics']"));
    c.see('모음의 DB 이름이 표와 같지 않음', read('src/app/poolstore.ts').includes("['opencad-skp-pool', 'pool', 'now']"));
    const sw = read('tools/sw-template.js');
    for (const line of ["const DB = 'opencad-skp';", "const STORE = 'recent';", "const DATA = 'recent-data';", 'const RECENT_MAX = 8;', 'const RECENT_MAX_BYTES = 60 * 1024 * 1024;', "const PREFIX = 'opencad-skp-';"])
      c.see(`서비스 워커 「${line}」 없음(앱과 같은 이름·한도여야)`, sw.includes(line));
    c.see('서비스 워커가 지우는 캐시는 이 앱 머리의 옛 판만', sw.includes('if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);') && sw.split('caches.delete(').length === 2);
    // (나) persist()·persisted()를 부르는 글 0(src·서비스 워커·첫 화면 HTML) — 저절로 부르면 Firefox가 권한 물음 창을 띄운다
    const persistHits = [...files, ['tools/sw-template.js', sw] as [string, string], ['index.html', read('index.html')] as [string, string]].filter(([, t]) => /storage\s*\.\s*persist(ed)?\s*\(|\bpersisted\s*\(/.test(t)).map(([f]) => f);
    c.see(`persist()·persisted() 부르는 곳 ${persistHits.join(' ')}`, persistHits.length === 0);
    expect(c.bad, `어긴 것 ${c.bad.length}\n${c.bad.join('\n')}`).toEqual([]);
  });
});

// ───────────────────────── (A) 실제 앱 틀(location334 꼴, 3D 보기 없이 처음 화면) ─────────────────────────

/** 메모리 바탕(IndexedDB 대신 — undo317 꼴) */
class MemBackend implements RecentBackend {
  rows = new Map<string, RecentEntry>();
  bytes = new Map<string, RecentData>();
  async entries(): Promise<RecentEntry[]> {
    return [...this.rows.values()].map((e) => ({ ...e }));
  }
  async put(entry: RecentEntry, data: RecentData): Promise<void> {
    this.rows.set(entry.id, { ...entry });
    this.bytes.set(entry.id, data);
  }
  async touch(entry: RecentEntry): Promise<void> {
    this.rows.set(entry.id, { ...entry });
  }
  async data(id: string): Promise<Blob | null> {
    const v = this.bytes.get(id);
    return v instanceof Blob ? v : v ? new Blob([v]) : null;
  }
  async dataKeys(): Promise<string[]> {
    return [...this.bytes.keys()];
  }
  async remove(ids: readonly string[]): Promise<void> {
    for (const id of ids) {
      this.rows.delete(id);
      this.bytes.delete(id);
    }
  }
  async clear(): Promise<void> {
    this.rows.clear();
    this.bytes.clear();
  }
}

type MqlListener = (e: { matches: boolean; media: string }) => void;
/** matchMedia 흉내(넓은 마우스 화면 — 맞는 질의 없음) */
class FakeMql {
  onchange: MqlListener | null = null;
  readonly matches = false;
  constructor(readonly media: string) {}
  addEventListener(): void {}
  removeEventListener(): void {}
  addListener(): void {}
  removeListener(): void {}
  dispatchEvent(): boolean {
    return true;
  }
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

/** 1초 셈(setTimeout 1000 ms)을 모아 시험이 울린다 — 그 밖 시계는 그대로(undo317 꼴) */
const ticks: (() => void)[] = [];
function holdTicks(): () => void {
  const real = globalThis.setTimeout;
  const spy = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: unknown, ms?: number, ...rest: unknown[]) =>
    ms === 1000 && typeof fn === 'function' ? (ticks.push(fn as () => void), 0) : (real as (...x: unknown[]) => unknown)(fn, ms, ...rest)) as unknown as typeof setTimeout);
  return () => {
    spy.mockRestore();
    ticks.length = 0;
  };
}
/** 모은 셈을 k번까지 울린다(울린 수) */
function tick(k: number): number {
  let i = 0;
  for (; i < k; i++) {
    const f = ticks.shift();
    if (!f) break;
    f();
  }
  return i;
}

/** 탭 숨김 흉내(document.hidden·visibilityState — 파일 끝에 되돌린다) */
function setHidden(on: boolean): void {
  if (on) {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
  } else {
    Reflect.deleteProperty(document, 'hidden');
    Reflect.deleteProperty(document, 'visibilityState');
  }
}

interface Inner {
  recent: RecentStore;
  recentCard: HTMLElement;
  els: { start: HTMLElement; notice: HTMLElement };
  refreshRecent(): Promise<void>;
  keepRecent(file: File, name: string): Promise<void>;
  closeNotice(): void;
}

let a: Inner;
let dispose: (() => void) | undefined;
const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
/** 가짜 navigator.storage 부름 수 */
const storageCalls = { persist: 0, persisted: 0, estimate: 0 };

beforeAll(async () => {
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — location334와 같은 모듈, 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/picklist'), import('../../src/app/scenecam'), import('../../src/app/shortcuts')]) await m;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  vi.stubGlobal('matchMedia', (q: string) => new FakeMql(q));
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
  // jsdom Blob에는 arrayBuffer가 없을 수 있다(되돌릴 바이트 읽기 — FileReader로, undo317 꼴)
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
  // (나) 가짜 저장소 관리자: 앱이 부르면 센다(지속 저장 권한 물음 — 저절로 부르지 않아야)
  Object.defineProperty(navigator, 'storage', {
    configurable: true,
    value: {
      persist: async () => (storageCalls.persist++, true),
      persisted: async () => (storageCalls.persisted++, false),
      estimate: async () => (storageCalls.estimate++, { usage: 0, quota: 1e9 }),
    },
  });
  undo.push(() => Reflect.deleteProperty(navigator, 'storage'));
  undo.push(() => setHidden(false));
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
  await settle();
});
afterAll(() => {
  dispose?.();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  // 공용 규칙 19번: matchMedia·ResizeObserver 가짜와 셈 가로채기를 되돌린다(남은 시계는 setupFiles가 비운다)
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const text = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const rows = (): string[] => [...document.querySelectorAll('.recent-list .recent-name')].map((x) => x.textContent ?? '');
const notes = (): string[] => [...a.recentCard.querySelectorAll('.recent-note')].map(text);
const undoBtn = (): HTMLButtonElement | undefined => [...a.els.notice.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === '되돌리기');

/** 새 메모리 바탕에 이름·나이(ms 전)·크기로 넣고 앱이 그것을 쓰게 한다 */
async function fresh(list: [name: string, ago: number, size: number][]): Promise<MemBackend> {
  const m = new MemBackend();
  const now = Date.now();
  for (const [name, ago, size] of list) await m.put({ id: recentId(name, size), name, size, time: now - ago }, new Blob([new Uint8Array(size).fill(size % 251)]));
  a.recent = new RecentStore(m);
  a.closeNotice();
  await a.refreshRecent();
  await settle();
  return m;
}

/** 판단 거리(고치지 않음): [자리, 지금 꼴, 까닭] — 아래 실제 앱·소스 값과 같은지 견준다 */
const JUDGE: [place: string, now: boolean, why: string][] = [
  // 497차 풀림(WCAG 2.2.6 Understanding 「Timeouts should be displayed to the user once at the beginning … and not at each step」): 매초 바꾸지 않고(그대로) 몇 초인지는
  // 지운 알림에 한 번 — 「10초 안에 되돌릴 수 있습니다.」(새 원문 — pan497). 지금 꼴 false → true
  // 499차(리드 결정 12-11 — WCAG 2.2.1 20 Hour Exception, STEP 503 꼴): 되돌리기를 24시간 남겨 20시간 넘음 — 2.2.6도 알릴 시간 제한이 아니라 시간 글을 뺌. 지금 꼴 true → false
  ['되돌리기 알림 — 남은 시간 글', false, '499차: 되돌리기 24시간(20시간 넘음 — 2.2.1·2.2.6 모두 알릴 시간 제한 아님) — 지운 알림 글은 지운 파일 이름만, 매초 바꿔 말하지 않음(그대로)'],
  // 497차 풀림 — 같음(같은 Understanding 2.2.6 「keep the user data for at least 20 hours」·「only applies to timeouts that are within the content provider's knowledge or control」):
  // 안내 기억은 시간으로 지우지 않고(40개 넘침은 개수) 브라우저 지움은 앱 밖이라 알릴 시간 제한이 아님 — 지금 꼴 그대로
  ['파일별 안내 기억 — 브라우저 지움·40개 넘침을 알리는 글', false, '저장 실패 알림만 있음 — 시간으로 지우지 않아 2.2.6 알릴 시간 제한이 아님(497차 풀림 — 같음), 브라우저 지움은 앱이 알 수 없음'],
  ['기억한 설정이 지워지면 기본값 — 칸에 보임', true, '테마·패널 크기·안내 보이기·파일 배경·문자 키는 지워지면 기본값으로 돌아가 그 칸·화면에 보인다'],
];

describe('335차 (A) 실제 앱 — 최근 문서가 브라우저 지움에 사라질 수 있음을 카드가 알리고, persist()를 저절로 부르지 않으며, 되돌리기는 숨은 탭 동안 멈춘다', () => {
  it('(나)·(라) 최근 문서 카드: 안내 아래 새 문단(비공개 창·Safari 7일), 비면 숨음(그대로) — 문서를 저장해도 persist·persisted·estimate 0', async () => {
    const c = checker();
    const errs = uncaught.length;
    await fresh([
      ['r1.skp', 0, 11],
      ['r2.skp', 60_000, 12],
    ]);
    c.see(`시험 틀: 줄 ${rows().join(',')}`, rows().join() === 'r1.skp,r2.skp' && !a.recentCard.hidden);
    const n = notes();
    c.see(`(나) 카드 안내 ${JSON.stringify(n)} — 옛 안내 뒤 새 문단 「${WIPE_NOTE}」`, JSON.stringify(n) === JSON.stringify([OLD_NOTE, WIPE_NOTE]));
    const last = a.recentCard.lastElementChild;
    c.see(`(나) 새 문단이 카드 맨 끝(목록·옛 안내 뒤) — ${last?.className} ${text(last)}`, text(last) === WIPE_NOTE && last?.localName === 'p');
    // 저장(고른 파일 열기 길의 keepRecent) — 지속 저장 권한을 묻지 않는다
    await a.keepRecent(new File([new Uint8Array(5).fill(3)], 'k.skp'), 'k.skp');
    await settle();
    c.see(`시험 틀: 저장한 줄 ${rows().join(',')}`, rows()[0] === 'k.skp');
    c.see(`(나) navigator.storage 부름 persist ${storageCalls.persist}·persisted ${storageCalls.persisted}·estimate ${storageCalls.estimate}(0이어야)`, storageCalls.persist + storageCalls.persisted + storageCalls.estimate === 0);
    // 비면 카드는 숨는다(지금 꼴 그대로 — 새 칸을 만들지 않음)
    await fresh([]);
    c.see(`(라) 빈 목록이면 카드 숨음 ${a.recentCard.hidden}`, a.recentCard.hidden === true);
    expect(c.bad, `어긴 것 ${c.bad.length}\n${c.bad.join('\n')}`).toEqual([]);
    expect(uncaught.slice(errs), '잡히지 않은 예외 없음').toEqual([]);
  });

  // 499차(WCAG 2.2.1 20 Hour Exception — STEP 503 꼴, undoday499): 숨은 탭 멈춤(335차)·1초 셈은 24시간 한 번 시계로 바뀜 — 기대를 새 동작(숨었다 보여도 단추 그대로·1초 셈 0)으로
  it('(다) 되돌리기 24시간(499차): 숨은 탭 동안·보인 뒤 모두 1초 셈 없이 단추 그대로 — 남은 시간 글은 판단 거리 표', async () => {
    const c = checker();
    const errs = uncaught.length;
    const back = holdTicks();
    try {
      const m = await fresh([
        ['r1.skp', 0, 11],
        ['r2.skp', 60_000, 12],
      ]);
      document.querySelectorAll<HTMLButtonElement>('.recent-list .recent-del')[0]?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
      c.see('시험 틀: ✕가 줄을 지움', await until(() => rows().length === 1));
      await settle();
      const u = undoBtn();
      c.see('시험 틀: 되돌리기 단추', !!u);
      if (u) {
        tick(3);
        setHidden(true);
        tick(30);
        c.see('(다) 숨은 탭 동안 되돌리기가 떨어짐(24시간 전 — 돌아온 사용자가 모르게 되돌릴 기회가 사라짐)', u.isConnected);
        setHidden(false);
        tick(30);
        c.see('(다) 보인 뒤 되돌리기가 떨어짐(24시간 전)', u.isConnected);
        c.see(`(다) 1초 셈 ${ticks.length}(499차부터 0 — 24시간 한 번 시계)`, ticks.length === 0);
      }
      c.see(`(다) 시간이 지난 뒤 줄 ${rows().join(',')}·저장 ${[...m.rows.keys()].join(',')} — 지운 것은 지금처럼 사라짐`, rows().join() === 'r2.skp' && !m.rows.has(recentId('r1.skp', 11)));
      // 판단 거리 표 = 지금 꼴
      const en = JSON.parse(read('site/locales/en.json')) as Record<string, string>;
      const now: Record<string, boolean> = {
        [JUDGE[0]![0]]: /\d\s*초/.test(text(a.els.notice)),
        [JUDGE[1]![0]]: Object.keys(en).some((k) => /안내(점|선)/.test(k) && /사이트 자료|7일/.test(k)),
        [JUDGE[2]![0]]: JSON.stringify(readLayout({ getItem: () => null, setItem: () => {} })) === '{}',
      };
      for (const [place, want, why] of JUDGE) c.see(`판단 거리 표 「${place}」 지금 ${now[place]} — 표 ${want}(${why}) — 바뀌었으면 표를 고친다`, now[place] === want && why.length > 0);
    } finally {
      back();
      setHidden(false);
    }
    expect(c.bad, `어긴 것 ${c.bad.length}\n${c.bad.join('\n')}`).toEqual([]);
    expect(uncaught.slice(errs), '잡히지 않은 예외 없음').toEqual([]);
  });

  it('(마) 새 원문이 사전 넷에 있고(한글 없음·ja·zh 전각 괄호·Safari·7), 영어로 바꾸면 카드 새 문단이 옮겨진다', async () => {
    const c = checker();
    const errs = uncaught.length;
    const dicts = Object.fromEntries(['en', 'ja', 'zh-CN', 'de'].map((l) => [l, JSON.parse(read(`site/locales/${l}.json`)) as Record<string, string>]));
    for (const [lang, d] of Object.entries(dicts)) {
      const v = d[WIPE_NOTE];
      c.see(`(마) ${lang} 사전 「${WIPE_NOTE}」 → ${JSON.stringify(v)}`, typeof v === 'string' && !/[가-힣]/.test(v) && v.includes('Safari') && /7/.test(v));
      if (typeof v === 'string' && (lang === 'ja' || lang === 'zh-CN')) c.see(`(마) ${lang} 풀이 괄호는 전각 — ${v}`, v.includes('（') && v.includes('）') && !/[()]/.test(v));
    }
    await fresh([['r1.skp', 0, 11]]);
    (document.querySelector('.language-list [data-language="en"]') as HTMLButtonElement | null)?.click();
    c.see('시험 틀: 영어로 바뀜', await until(() => document.documentElement.lang === 'en'));
    await settle();
    const n = notes();
    c.see(`(마) 영어 카드 안내 ${JSON.stringify(n)}`, n.length === 2 && n[1] === dicts.en![WIPE_NOTE] && !n.some((x) => /[가-힣]/.test(x)));
    expect(c.bad, `어긴 것 ${c.bad.length}\n${c.bad.join('\n')}`).toEqual([]);
    expect(uncaught.slice(errs), '잡히지 않은 예외 없음').toEqual([]);
  });
});

// ───────────────────────── (B) 시험 조각이 끊기면 작업 요약 한 줄 ─────────────────────────

describe('335차 (B) 끊긴 시험 조각 — 걸린 초·제한·끊긴 단계를 작업 요약 한 줄(NC 321차 꼴, 끊긴 실행에서만)', () => {
  const STEP = 'Note a cancelled test shard';
  /** 작업 하나의 글(다음 작업 머리 앞까지 — offline313 꼴) */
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
  const envOf = (k: string): string | null => new RegExp(`\\n {10}${k}: ([^\\n]+)\\n`).exec(step)?.[1]?.trim() ?? null;

  it('ci.yml 시험 조각 맨 끝·if cancelled()·continue-on-error·작업 제한·조각 이름을 되풀이, gh api 한 번·|| true·작업 요약 한 줄 — 권한·다른 단계 그대로', () => {
    const c = checker();
    c.see(`ci.yml test 작업에 「${STEP}」 단계 없음`, !!step);
    c.see('맨 끝 단계가 아님(앞 단계가 끊긴 뒤 돈다)', steps.at(-1) === step);
    c.see('조건이 if: ${{ cancelled() }}가 아님(성공·실패 실행은 건너뜀 — 0초·0줄)', /\n {8}if: \$\{\{ cancelled\(\) \}\}\n/.test(step));
    c.see('continue-on-error: true 없음(결론을 바꾸지 않음)', /\n {8}continue-on-error: true\n/.test(step));
    c.see('GH_TOKEN 없음', /\n {10}GH_TOKEN: \$\{\{ github\.token \}\}\n/.test(step));
    // 제한 값(분)은 그 작업 timeout-minutes를 되풀이(YAML 열쇠 꼴로만 고른다 — NC 321차: 요약 글 안 낱말이 걸림)
    const jobLimit = /^ {4}timeout-minutes: (\d+)\s*$/m.exec(test)?.[1];
    c.see(`LIMIT_MIN ${envOf('LIMIT_MIN')} ≠ 작업 제한 ${jobLimit}`, !!jobLimit && envOf('LIMIT_MIN') === jobLimit);
    const name = /\n {4}name: ([^\n]+)\n/.exec(test)?.[1]?.trim();
    c.see(`SHARD ${envOf('SHARD')} ≠ 작업 이름 ${name}`, !!name && envOf('SHARD') === name);
    c.see('단계 제한(YAML 열쇠)을 두지 않음 — 표(structure320) 밖', !/^ {8}timeout-minutes:/m.test(step));
    c.see(`gh 부름 ${script.split(/\bgh /).length - 1}(이 실행 작업 목록 한 번)`, script.split(/\bgh /).length - 1 === 1);
    c.see('이 실행·이 시도의 작업 목록 받기·|| true 없음', script.includes('gh api "repos/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID/attempts/$GITHUB_RUN_ATTEMPT/jobs?per_page=100"') && /\|\| true\)/.test(script));
    c.see('작업 요약 한 줄(tee -a) 없음', script.split('| tee -a "$GITHUB_STEP_SUMMARY"').length - 1 === 1 && script.split('GITHUB_STEP_SUMMARY').length - 1 === 1);
    // (ㄹ) 실패를 감추지 않음: 권한은 읽기만 그대로, continue-on-error는 알림 단계 셋뿐, 시험 단계에 조건·재시도 없음
    c.see('test 작업 권한이 contents: read·actions: read가 아님', /\n {4}permissions:\n {6}contents: read\n {6}actions: read\n/.test(test));
    c.see('ci.yml 위 권한이 바뀜', /\npermissions:\n {2}contents: read\n/.test(ci));
    // 340차: 넷 — 시험 작업의 알림 단계 셋(main 배포·꾸러미·끊긴 조각)과 조각 가르기(triage — 실패한 조각을 가르기만, 늘 성공)
    c.see(`ci.yml continue-on-error ${ci.match(/^ {8}continue-on-error: true$/gm)?.length ?? 0}(알림 단계 넷 — main 배포·꾸러미·끊긴 조각·조각 가르기)`, (ci.match(/^ {8}continue-on-error: true$/gm)?.length ?? 0) === 4);
    const vitest = steps.find((s) => s.includes('- run: npx vitest run --shard=')) ?? '';
    c.see('시험 단계에 조건·continue-on-error가 붙음', !!vitest && !/\n {8}(if|continue-on-error):/.test(vitest));
    // 340차: 조각 가르기(triage)의 RETRY_PAUSE는 늦게 찬 작업 목록을 다시 읽는 쉼(시험을 다시 돌리지 않음 — tests/triage340) — 그 작업 밖에서 셈
    c.see('재시도 꼴(retry)이 생김', !/retry/i.test(ci.replace(job(ci, 'triage'), '')));
    const all = ['ci.yml', 'deploy.yml', 'mobile-validation.yml'].map((f) => read(`.github/workflows/${f}`)).join('\n');
    c.see('끊긴 조각 단계가 하나가 아님', all.split(`- name: ${STEP}`).length - 1 === 1);
    expect(c.bad, `어긴 것 ${c.bad.length}\n${c.bad.join('\n')}`).toEqual([]);
  });

  it('셸(가짜 gh): 제한에 닿은 끊김·그룹 취소·gh 실패·작업 없음마다 요약 한 줄, 0으로 끝난다', () => {
    const c = checker();
    // 작업 요약은 이 시험이 만든 임시 폴더 안 파일로(끝에 지움 — 공용 26번)
    const dir = mkdtempSync(join(tmpdir(), 'expiry335-'));
    let n = 0;
    /** 가짜 gh: api의 --jq 거르개를 FAKE_JOBS에 시스템 jq로(offline313 꼴) — 비면 실패. 부른 기록은 CALLS 파일 */
    const gh = String.raw`
gh() {
  echo "$*" >> "$CALLS"
  local filter=""
  while [ $# -gt 0 ]; do
    case "$1" in --jq) filter="$2"; shift ;; esac
    shift
  done
  if [ -z "$FAKE_JOBS" ]; then echo 'HTTP 502' >&2; return 1; fi
  printf '%s' "$FAKE_JOBS" | jq -r "$filter"
}
`;
    const shard = envOf('SHARD')?.replace('${{ matrix.shard }}', '3') ?? '';
    const run = (jobs: string): { summary: string; code: number | null; calls: string } => {
      const summaryFile = join(dir, `summary-${++n}.md`);
      const callsFile = join(dir, `calls-${n}.txt`);
      const r = spawnSync('bash', ['-e', '-o', 'pipefail', '-c', gh + script], {
        encoding: 'utf8',
        env: { PATH: process.env.PATH, GITHUB_REPOSITORY: 'owner/repo', GITHUB_RUN_ID: '42', GITHUB_RUN_ATTEMPT: '2', GITHUB_STEP_SUMMARY: summaryFile, CALLS: callsFile, FAKE_JOBS: jobs, SHARD: shard, LIMIT_MIN: envOf('LIMIT_MIN') ?? '' },
      });
      return { summary: existsSync(summaryFile) ? readFileSync(summaryFile, 'utf8') : '', code: r.status, calls: existsSync(callsFile) ? readFileSync(callsFile, 'utf8') : '' };
    };
    /** 가짜 작업 목록: 이 조각이 s초 전에 시작, 단계 [이름, 상태, 결론] */
    const jobsOf = (name: string, s: number, list: [string, string, string | null][]): string =>
      JSON.stringify({
        jobs: [
          { name: 'test (1/5)', started_at: '2026-12-04T00:00:00Z', steps: [] },
          { name, started_at: new Date(Date.now() - s * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z'), steps: list.map(([nm, status, conclusion]) => ({ name: nm, status, conclusion })) },
        ],
      });
    try {
      c.see(`시험 틀: 셸 몸통·조각 이름 ${shard}`, !!script && shard === 'test (3/5)');
      const limit = Number(envOf('LIMIT_MIN')) * 60;
      const cases: [what: string, jobs: string, want: RegExp][] = [
        [
          '제한에 닿음(시험 단계가 끊김)',
          jobsOf(shard, limit - 5, [
            ['Run npm ci', 'completed', 'success'],
            ['Run npx vitest run --shard=3/5', 'completed', 'cancelled'],
            [STEP, 'in_progress', null],
          ]),
          /^test \(3\/5\) was cancelled after \d+s \(job limit 10 min\) in step "Run npx vitest run --shard=3\/5" - it reached the job time limit\.$/,
        ],
        [
          '그룹 취소(앞 단계가 아직 도는 중으로 보임)',
          jobsOf(shard, 40, [
            ['Run npm ci', 'in_progress', null],
            [STEP, 'in_progress', null],
          ]),
          /^test \(3\/5\) was cancelled after \d+s \(job limit 10 min\) in step "Run npm ci" - it stopped before the limit: a newer commit cancelled this group, or someone cancelled the run\.$/,
        ],
        ['gh 실패', '', /^test \(3\/5\) was cancelled \(the job list could not be read\)\.$/],
        ['이 조각이 목록에 없음', jobsOf('test (9/9)', 30, []), /^test \(3\/5\) was cancelled \(the job list could not be read\)\.$/],
      ];
      for (const [what, jobs, want] of cases) {
        const r = run(jobs);
        const lines = r.summary.split('\n').filter(Boolean);
        c.see(`${what}: 끝 ${r.code}(0이어야)`, r.code === 0);
        c.see(`${what}: 요약 ${JSON.stringify(r.summary)} — 한 줄 ${want}`, lines.length === 1 && want.test(lines[0]!));
        c.see(`${what}: gh 부름 ${JSON.stringify(r.calls)}`, r.calls.split('\n').filter(Boolean).length === 1 && r.calls.startsWith('api repos/owner/repo/actions/runs/42/attempts/2/jobs?per_page=100 --jq '));
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    expect(c.bad, `어긴 것 ${c.bad.length}\n${c.bad.join('\n')}`).toEqual([]);
  });
});
