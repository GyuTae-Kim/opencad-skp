// @vitest-environment jsdom
/**
 * 358차 (A) 시간 재기 감사(NC 344·STEP 355·DWG 466차와 같은 주제 — 걸린 시간·남은 시간·제한·간격은 단조 시계, 날짜·시각을 보이거나 저장하는 자리는 벽시계).
 * 셈(.runtime/r358/clock-table.md): 시계를 읽는 줄 26 — src 24(벽 7·단조 13·대체 꼴 4: 단조가 없을 때만 벽) + 서비스 워커 틀 2(벽).
 * ① 차이·제한·간격을 벽시계로 재는 자리 0 ② 벽시계 아홉은 모두 시각 보이기·저장(최근 문서·공유 사본 나이 — 서비스 워커와 견줌·안내 기억 나이·인쇄 날짜·기본 그림자 해)
 * ③ 두 시계를 섞어 빼는 자리 0 ④ 대체 꼴은 한 줄 한 꼴(두 끝이 같은 함수), 만료(공유 사본 10분)는 벽시계 — 사파리 잠자기 동안 멈추는 단조 시계로 재는 남은 시간·만료 0
 * ⑤ 가짜 시계 시험에서 한쪽 시계만 가짜인 자리는 그 길이 읽는 시계를 가짜로 둔다(표 — 거짓 통과 0).
 * 고친 것 0 — 266차 timejump266이 짧은 간격 판정·최근 문서·안내 기억·장면 재생·읽은 시간을 이미 실제 앱에서 고정. 이 시험은 (1) 소스 글 표(새 자리는 판정과 함께 표에)
 * (2) 실제 함수 — 벽시계만 1시간 앞뒤로 뛰게 하고(vi.setSystemTime — 단조 시계는 그대로) 음수·끝나지 않는 기다림·곧바로 끝남·이상한 글이 없는지.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { PROGRESS_GAP_MS, progressFor } from '../../src/worker/progress';
import { RecentStore, recentId, recentTimeText, type RecentBackend, type RecentData, type RecentEntry } from '../../src/app/recent';
import { defaultShadowTime } from '../../src/app/sun';

const ROOT = resolve(__dirname, '../..');
const SELF = 'tests/app/clock358.test.ts';
const HOUR = 3_600_000;
const COMMENT = /^\s*(?:\/\/|\*|\/\*)/;
const WALL = /\bDate\.now\(\)|\bnew Date\(\)/;
const MONO = /\bperformance\.now\(\)/;
/** 대체 꼴: 단조 시계가 없는 곳에서만 벽시계(한 줄 한 꼴 — 두 끝을 같은 식·함수로 읽는다) */
const FALLBACK = /typeof performance !== 'undefined' \? performance\.now\(\) : Date\.now\(\)/;

type Clock = 'wall' | 'mono' | 'fallback';
interface Site {
  file: string;
  /** 그 줄에만 든 조각 */
  has: string;
  clock: Clock;
  /** 무엇을 재는지와 판정(① 차이·제한 — 단조 / ② 보이기·저장 — 벽) */
  why: string;
}

/** 시계를 읽는 자리 표(358차) — 줄 번호 대신 그 줄의 조각으로 */
const SITES: Site[] = [
  { file: 'src/app/app.ts', has: 'lockPressedAt = ', clock: 'mono', why: '① 방향 잠금 단추 손가락 누름 시각(뒤따르는 click 1초 거르기)' },
  { file: 'src/app/app.ts', has: 'now() - lockPressedAt', clock: 'mono', why: '① 방향 잠금 click 거르기 1초' },
  { file: 'src/app/app.ts', has: 'const now = ', clock: 'wall', why: '② 최근 문서 목록 그리기의 지금(방금·n분 전·날짜 — 저장 시각이 벽시계)' },
  { file: 'src/app/app.ts', has: 'this.tickRecent(Date.now())', clock: 'wall', why: '② 최근 문서 줄 시각 글을 바뀌는 때에 고쳐 쓸 때의 지금(382차 — 저장 시각이 벽시계)' },
  { file: 'src/app/app.ts', has: 'const t = ', clock: 'mono', why: '① 가운데 단추 두 번 누름 420 ms' },
  { file: 'src/app/app.ts', has: 'this.lastUp = {', clock: 'mono', why: '① 3D 누른 자리의 시각' },
  { file: 'src/app/app.ts', has: 'this.lastUp.t', clock: 'mono', why: '① 누른 자리 1초 안(안내 고르기)' },
  { file: 'src/app/app.ts', has: 'this.history.observe(', clock: 'mono', why: '① 보기 기록 — 카메라가 바뀐 때' },
  { file: 'src/app/app.ts', has: 'this.history.settle(', clock: 'mono', why: '① 보기 기록 가라앉기(HISTORY_SETTLE_MS)' },
  { file: 'src/app/app.ts', has: 'this.history.back(', clock: 'mono', why: '① 이전 보기 — 가라앉지 않은 칸 판정' },
  { file: 'src/app/app.ts', has: 'this.history.amend(', clock: 'mono', why: '① 시트 높이에 맞춘 카메라로 지금 칸 고치기 — 가라앉지 않은 칸은 먼저 적음(555차)' },
  { file: 'src/app/exporter.ts', has: 'print-cap', clock: 'wall', why: '② 인쇄 머리 날짜 보이기' },
  { file: 'src/app/printscale.ts', has: 'const date = ', clock: 'wall', why: '② 축척이 있는 인쇄의 아래 띠 날짜 보이기(561차)' },
  { file: 'src/app/versusview.ts', has: 'toLocaleDateString(', clock: 'wall', why: '② 앞 판과 견준 부품을 인쇄한 날짜 보이기(572차)' },
  { file: 'src/app/costview.ts', has: 'toLocaleDateString(', clock: 'wall', why: '② 재료비를 인쇄한 날짜 보이기(598차)' },
  { file: 'src/app/orderstore.ts', has: 'let n = Date.now();', clock: 'wall', why: '② 재단 의뢰표의 서식마다의 이름표(599차 — 시각으로 읽지 않는다. 다른 창에서 지운 서식의 것과 겹치지 않으면 된다)' },
  { file: 'src/app/setstore.ts', has: 'let n = Date.now();', clock: 'wall', why: '② 철물 구멍의 틀마다의 이름표(613차 — 시각으로 읽지 않는다. 가져온 틀의 것과 겹치지 않으면 된다)' },
  { file: 'src/app/barview.ts', has: 'toLocaleDateString(', clock: 'wall', why: '② 각재 자르기를 인쇄한 날짜 보이기(581차)' },
  { file: 'src/app/drawview.ts', has: 'const date = ', clock: 'wall', why: '② 가공 도면을 인쇄한 날짜 보이기(588차)' },
  { file: 'src/app/apartview.ts', has: 'const date = ', clock: 'wall', why: '② 조립 그림을 인쇄한 날짜 보이기(589차)' },
  // 590차: 치수 도면도 함께 써 apartmesh.ts로 옮김
  { file: 'src/app/apartmesh.ts', has: 'let end = performance.now() + SLICE', clock: 'mono', why: '① 떨어뜨리는 셈 · 사본 만들기 · 가린 것 보기 · 치수 도면을 나눠 도는 한 몫 10 ms의 끝(589차)' },
  { file: 'src/app/apartmesh.ts', has: 'if (performance.now() < end)', clock: 'mono', why: '① 그 한 몫이 끝났는지(589차)' },
  { file: 'src/app/sizeview.ts', has: 'const date = ', clock: 'wall', why: '② 치수 도면을 인쇄한 날짜 보이기(590차)' },
  // 605차 견적서: 낸 견적을 적은 때(앞 견적을 고르는 칸에 보임), 적은 날짜나 오늘, 속셈을 인쇄한 날짜
  { file: 'src/app/quoteview.ts', has: 'now = Date.now()): Promise<Sent>', clock: 'wall', why: '② 낸 견적의 때를 적고 보이기(605차)' },
  { file: 'src/app/proposalview.ts', has: 'const day = quote?.date', clock: 'wall', why: '② 제안서에 적은 날짜 보이기(615차 — 견적서에 적은 날짜, 없으면 오늘)' },
  { file: 'src/app/fitview.ts', has: "h('p', { class: 'draw-doc' }, ...mixNodes([F(this.d.name)])", clock: 'wall', why: '② 잰 벽의 설치도와 재는 종이에 적는 인쇄한 날(616차)' },
  { file: 'src/app/quoteview.ts', has: 'const day = kept.date', clock: 'wall', why: '② 견적서에 적은 날짜 보이기(605차)' },
  { file: 'src/app/quoteview.ts', has: 'title: joinMixed([[F(this.d.name)]', clock: 'wall', why: '② 속셈을 인쇄한 날짜 보이기(605차)' },
  { file: 'src/app/installview.ts', has: 'const date = ', clock: 'wall', why: '② 설치도를 인쇄한 날짜 보이기(608차)' },
  { file: 'src/app/stockview.ts', has: 'const today = ', clock: 'wall', why: '② 장부의 줄에 적는 날(610차)' },
  { file: 'src/app/stockview.ts', has: "says('날짜', new Date()", clock: 'wall', why: '② 발주서를 인쇄한 날짜 보이기(610차)' },
  { file: 'src/app/poolview.ts', has: 'const date = ', clock: 'wall', why: '② 여러 현장의 배치도와 부품표를 인쇄한 날짜 보이기(609차)' },
  { file: 'src/app/checkview.ts', has: 'const date = ', clock: 'wall', why: '② 만들기 전 점검을 인쇄한 날짜 보이기(604차)' },
  { file: 'src/app/pool.ts', has: 'const when = stamped(', clock: 'wall', why: '② 모음에서 그 파일로 옮긴 표시를 누른 때 적기(초 — 다른 기기의 표시와 합칠 때 늦게 누른 쪽을 가린다, 619차)' },
  { file: 'src/app/shopview.ts', has: 'const when = stamped(', clock: 'wall', why: '② 작업장의 표시를 누른 때 적기(〃)' },
  { file: 'src/app/remakeview.ts', has: 'const today = (): string => { const d = new Date();', clock: 'wall', why: '② 다시 만든 날의 처음 값(621차 — 고칠 수 있다)' },
  { file: 'src/app/paintpaper.ts', has: 'toLocaleDateString(', clock: 'wall', why: '② 칠할 부품의 표를 인쇄한 날짜 보이기(622차)' },
  { file: 'src/app/hingepaper.ts', has: 'toLocaleDateString(', clock: 'wall', why: '② 문의 경첩과 쇼바를 인쇄한 날짜 보이기(623차)' },
  { file: 'src/app/routepaper.ts', has: 'toLocaleDateString(', clock: 'wall', why: '② 라우터의 세팅 종이를 인쇄한 날짜 보이기(624차)' },
  { file: 'src/app/railpaper.ts', has: 'toLocaleDateString(', clock: 'wall', why: '② 서랍과 레일을 인쇄한 날짜 보이기(625차)' },
  { file: 'src/app/hangpaper.ts', has: 'toLocaleDateString(', clock: 'wall', why: '② 벽마다의 그림과 고정의 자리를 인쇄한 날짜 보이기(631차)' },
  { file: 'src/app/lightpaper.ts', has: 'toLocaleDateString(', clock: 'wall', why: '② 조명의 표와 판마다의 그림을 인쇄한 날짜 보이기(632차)' },
  { file: 'src/app/droppaper.ts', has: 'toLocaleDateString(', clock: 'wall', why: '② 상판에 놓을 기구의 자리를 인쇄한 날짜 보이기(633차)' },
  { file: 'src/app/rowpaper.ts', has: 'toLocaleDateString(', clock: 'wall', why: '② 줄의 폭을 나눈 것을 인쇄한 날짜 보이기(634차)' },
  { file: 'src/app/backview.ts', has: 'new Date().toISOString().slice(0, 19)', clock: 'wall', why: '② SketchUp으로 되돌려 줄 파일에 만든 때 적기(635차 — COLLADA의 created · modified)' },
  { file: 'src/app/backview.ts', has: 'toLocaleDateString(', clock: 'wall', why: '② 달라진 것을 적은 글의 날짜 보이기(635차)' },
  { file: 'src/app/nichepaper.ts', has: 'toLocaleDateString(', clock: 'wall', why: '② 가전마다의 그림과 값을 인쇄한 날짜 보이기(630차)' },
  { file: 'src/app/surveypaper.ts', has: 'toLocaleDateString(', clock: 'wall', why: '② 가구마다 확인한 표를 인쇄한 날짜 보이기(626차)' },
  { file: 'src/app/toppaper.ts', has: 'toLocaleDateString(', clock: 'wall', why: '② 나눈 상판을 인쇄한 날짜 보이기(627차)' },
  { file: 'src/app/shopview.ts', has: '...settledRedo(done, meta, Math.floor(Date.now() / 1000))', clock: 'wall', why: '② 다시 만든 기록을 뺀 때 적기(622차 — 두 기기의 기록을 합칠 때 뺀 것이 되살아나지 않게 늦은 쪽을 가린다)' },
  { file: 'src/app/remakeview.ts', has: 'const t = Math.floor(Date.now() / 1000);', clock: 'wall', why: '② 다시 만들기를 누른 때 적기(621차 — 두 기기의 표시를 합칠 때 앞의 판에 한 표시를 가린다)' },
  { file: 'src/app/shoplist.ts', has: 'toLocaleDateString(', clock: 'wall', why: '② 작업장에 남은 것을 인쇄한 날짜 보이기(619차)' },
  { file: 'src/app/leadlist.ts', has: 'toLocaleDateString(', clock: 'wall', why: '② 공정 시간과 납기를 인쇄한 날짜 보이기(620차)' },
  { file: 'src/app/leadview.ts', has: 'const t = new Date();', clock: 'wall', why: '② 오늘이 며칠이고 지금 몇 시인가(620차 — 시작하는 날을 비우면 오늘 남은 시간부터. 날은 이 기기의 시간대로 읽어 번호로만 셈한다)' },
  { file: 'src/app/stepview.ts', has: 'const date = ', clock: 'wall', why: '② 조립 설명서를 인쇄한 날짜 보이기(603차)' },
  { file: 'src/app/keep.ts', has: 'now = Date.now()', clock: 'wall', why: '② 파일마다 고친 것을 적은 때 저장(593차 — 다시 연 날의 날짜로 보이고, 자리가 모자라면 오래된 파일부터 버린다)' },
  { file: 'src/app/sheetlay.ts', has: 'const today = ', clock: 'wall', why: '② 도면 한 벌을 인쇄한 날짜 보이기 — 표제란과 도면 목록(600차)' },
  { file: 'src/app/sheetstore.ts', has: 'now = Date.now()', clock: 'wall', why: '② 도면 한 벌에서 고른 것을 마지막으로 쓴 때(600차 — 오래 쓰지 않은 파일부터 버린다)' },
  { file: 'src/app/packview.ts', has: 'const date = ', clock: 'wall', why: '② 작업 묶음을 인쇄한 날짜 보이기(591차)' },
  { file: 'src/app/apartmesh.ts', has: '    end = performance.now() + SLICE', clock: 'mono', why: '① 다음 몫의 끝(589차)' },
  { file: 'src/app/furnview.ts', has: 'const end = performance.now() + SLICE', clock: 'mono', why: '① 새로 자를 것을 견주는 첫 몫 10 ms의 끝(596차)' },
  { file: 'src/app/furnview.ts', has: 'while (whole || performance.now() < end)', clock: 'mono', why: '① 견주는 첫 몫이 끝났는지(596차)' },
  { file: 'src/app/nestview.ts', has: 'const end = performance.now() + SLICE', clock: 'mono', why: '① 재단 배치를 나눠 셈하는 한 몫 12 ms의 끝(565차)' },
  { file: 'src/app/nestview.ts', has: 'while (performance.now() < end)', clock: 'mono', why: '① 재단 배치 한 몫이 끝났는지(565차)' },
  { file: 'src/app/platesview.ts', has: 'const end = performance.now() + SLICE', clock: 'mono', why: '① 엣지를 더한 DXF를 나눠 적는 한 몫 12 ms의 끝(574차)' },
  { file: 'src/app/platesview.ts', has: 'while (performance.now() < end)', clock: 'mono', why: '① 엣지를 더한 DXF 한 몫이 끝났는지(574차)' },
  { file: 'src/app/measure.ts', has: 'saveGuides(', clock: 'wall', why: '② 파일별 안내 기억 나이 저장(다시 열 때 견줌 — 미래 시각은 266차가 고정)' },
  { file: 'src/app/measure.ts', has: 'return typeof performance', clock: 'fallback', why: '① 측정 도구 now() — 두 번 누르기·잠금 메뉴 click 거르기·둘레 고르기 예산' },
  { file: 'src/app/recent.ts', has: 'async add(', clock: 'wall', why: '② 최근 문서 연 시각 저장(다른 탭·서비스 워커와 견줌)' },
  { file: 'src/app/recent.ts', has: 'async open(', clock: 'wall', why: '② 최근 문서 다시 연 시각 저장(미래 시각 고정 — 266차 pinFuture)' },
  { file: 'src/app/recent.ts', has: 'async sweepShared(', clock: 'wall', why: '② 공유 사본 나이 10분(서비스 워커가 벽시계로 적은 열쇠와 견줌 — 앞뒤 모두)' },
  { file: 'src/app/release.ts', has: 'const now = ', clock: 'fallback', why: '① 문맥 복구 걸린 시간(상태 보고 restore.ms)' },
  { file: 'src/app/sun.ts', has: 'defaultShadowTime(', clock: 'wall', why: '② 기본 그림자 날짜의 해(올해 11월 8일)' },
  { file: 'src/worker/pack.ts', has: 'const t0 = ', clock: 'fallback', why: '① 짐 꾸리기 걸린 시간 시작' },
  { file: 'src/worker/pack.ts', has: 'st.ms = ', clock: 'fallback', why: '① 짐 꾸리기 걸린 시간' },
  { file: 'src/worker/parse.worker.ts', has: 'const t0 = ', clock: 'mono', why: '① 해석 걸린 시간 시작' },
  // SKP STL 변환 쪽 「모두 ZIP으로 받기」: ZIP 항목 시각(DOS 날짜·시각 — 내려받은 파일 목록에 보이는 저장 시각)
  { file: 'src/convert/zip.ts', has: 'dosTime(e.modified ?? new Date())', clock: 'wall', why: '② ZIP 항목 저장 시각(풀면 파일 수정 시각으로 보임 — 벽시계)' },
  { file: 'src/worker/parse.worker.ts', has: 'result.ms = ', clock: 'mono', why: '① 해석 걸린 시간(정보 탭 「읽은 시간」)' },
  { file: 'src/worker/progress.ts', has: 'export function progressFor(', clock: 'mono', why: '① 진행 알림 거르기 40 ms(기본 시계)' },
  { file: 'src/worker/textures.ts', has: 'const t0 = ', clock: 'mono', why: '① 무늬 손질 걸린 시간 시작' },
  { file: 'src/worker/textures.ts', has: 'const done = ', clock: 'mono', why: '① 무늬 손질 걸린 시간' },
  { file: 'tools/sw-template.js', has: 'const key = `shared:', clock: 'wall', why: '② 공유 받은 큰 파일 사본 열쇠의 시각(창이 벽시계로 나이를 잼)' },
  { file: 'tools/sw-template.js', has: 'objectStore(STORE).put(', clock: 'wall', why: '② 공유 받은 파일의 최근 문서 시각(창의 최근 문서와 같은 시계)' },
];

/** 시계를 읽는 줄(주석 줄 밖): src 아래 .ts 모두 + 서비스 워커 틀 */
function scan(): { file: string; line: number; text: string; clock: Clock }[] {
  const files = [
    ...(readdirSync(join(ROOT, 'src'), { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => `src/${f.split(sep).join('/')}`),
    'tools/sw-template.js',
  ].sort();
  const out: { file: string; line: number; text: string; clock: Clock }[] = [];
  for (const file of files)
    readFileSync(join(ROOT, file), 'utf8')
      .split('\n')
      .forEach((text, i) => {
        if (COMMENT.test(text)) return;
        const wall = WALL.test(text);
        const mono = MONO.test(text);
        if (wall || mono) out.push({ file, line: i + 1, text, clock: wall && mono ? 'fallback' : wall ? 'wall' : 'mono' });
      });
  return out;
}

/**
 * ⑤ 한쪽 시계만 가짜인 자리(vi.useFakeTimers의 toFake에 벽시계·단조 시계 가운데 하나만) — 그 길이 읽는 시계가 가짜 쪽이라 거짓 통과가 아닌 까닭.
 * 열쇠 「파일:가짜인 시계」, 값 [자리 수, 까닭]. 타이머만 가짜(시계 둘 다 진짜)인 자리는 시계를 한쪽만 옮기지 않아 셈 밖
 */
const ONE_SIDED: Record<string, [sites: number, why: string]> = {
  'tests/app/leadview620.test.ts:Date': [1, '오늘이 며칠인지(벽시계)만 정한다 — 기다림과 조각 나누기는 진짜 시계로'],
  'tests/app/bfcache277.test.ts:Date': [1, '최근 문서 시각 — 앱이 벽시계로 저장하고 다른 탭이 쓴 시각과 차례를 견줌'],
  'tests/app/extreme267.test.ts:Date': [1, '장면 하나 재생(369차) — 앱 길은 시계를 읽지 않고 넘기기 시계(가짜)만 걸며, 시험 마감 3초는 가짜 Date로 잼'],
  'tests/app/hiddentab286.test.ts:performance': [1, '걷기 걸음 — 코어 그림 틀 시각(단조)만 읽음'],
  'tests/app/printdate237.test.ts:Date': [1, '인쇄 머리 날짜 — 벽시계 보이기'],
  'tests/app/progress353.test.ts:Date': [1, '시험이 잰 99% 머문 시간(기록 줄의 벽시계) — 앱 길은 시계를 읽지 않고 코어 약속은 시험이 푼다'],
  'tests/app/reopen287.test.ts:performance': [1, '같은 파일 다섯 번 열기(369차) — 시간을 견주는 길(보기 기록 가라앉기·측정 now)은 단조 시계(가짜)만 읽고, 벽시계는 최근 문서 시각 저장·보이기(셈·단언 밖)'],
};

/** 최근 문서 저장소 바탕(메모리) */
function memory(): RecentBackend & { bytes: Map<string, RecentData> } {
  const rows = new Map<string, RecentEntry>();
  const bytes = new Map<string, RecentData>();
  return {
    bytes,
    entries: async () => [...rows.values()].map((e) => ({ ...e })),
    put: async (e, d) => {
      rows.set(e.id, { ...e });
      bytes.set(e.id, d);
    },
    touch: async (e) => void rows.set(e.id, { ...e }),
    data: async (id) => {
      const v = bytes.get(id);
      return v instanceof Blob ? v : v ? new Blob([v]) : null;
    },
    dataKeys: async () => [...bytes.keys()],
    remove: async (ids) => {
      for (const id of ids) {
        rows.delete(id);
        bytes.delete(id);
      }
    },
    clear: async () => {
      rows.clear();
      bytes.clear();
    },
  };
}

const blob = (n: number): Blob => new Blob([new Uint8Array(n)]);

describe('358차 (A) 시간 재기 — 차이·제한은 단조 시계, 시각 보이기·저장은 벽시계', () => {
  it('(1) 소스 글 표: 시계를 읽는 줄마다 표의 자리 하나·쓰는 시계가 표와 같음(새 자리는 판정과 함께 표에) · 표에 낡은 줄 0', () => {
    const found = scan();
    const bad: string[] = [];
    const used = new Map<Site, number>();
    for (const s of found) {
      const hits = SITES.filter((x) => x.file === s.file && s.text.includes(x.has));
      if (hits.length !== 1) {
        bad.push(`${s.file}:${s.line} 표 자리 ${hits.length} — ${s.text.trim().slice(0, 120)}(새 자리는 판정과 함께 표에)`);
        continue;
      }
      used.set(hits[0]!, (used.get(hits[0]!) ?? 0) + 1);
      if (hits[0]!.clock !== s.clock) bad.push(`${s.file}:${s.line} 시계 ${s.clock} — 표 ${hits[0]!.clock}`);
    }
    for (const x of SITES) if (used.get(x) !== 1) bad.push(`표 ${x.file} 「${x.has}」 맞은 줄 ${used.get(x) ?? 0}(하나여야)`);
    expect(bad, bad.join('\n')).toEqual([]);
    const n = (c: Clock): number => found.filter((s) => s.clock === c).length;
    // 382차: 벽 9 → 10(최근 문서 줄 시각 글 고쳐 쓰기 — tickRecent). SKP STL 변환 쪽: 벽 10 → 11(ZIP 항목 시각)
    // 591차: 벽 17 → 18(작업 묶음을 인쇄한 날짜)
    // 590차: 벽 16 → 17(치수 도면을 인쇄한 날짜)
    // 589차: 벽 15 → 16(조립 그림을 인쇄한 날짜), 단조 18 → 21(조립 그림의 셈을 나눠 도는 한 몫의 끝 — 셋)
    // 588차: 벽 14 → 15(가공 도면을 인쇄한 날짜)
    // 574차: 단조 16 → 18(엣지를 더한 DXF를 나눠 적는 한 몫의 끝 — 둘)
    // 565차: 단조 14 → 16(재단 배치를 나눠 셈하는 한 몫의 끝 — 둘)
    // 555차: 단조 13 → 14(시트 높이에 맞춘 카메라로 보기 기록의 지금 칸 고치기 — refitView)
    // 596차: 단조 21 → 23(새로 자를 것을 견주는 첫 몫의 끝 — 둘)
    expect([found.length, n('wall'), n('mono'), n('fallback')], '읽는 줄 · 벽 · 단조 · 대체 꼴').toEqual([83, 56, 23, 4]);
  });

  it('(1) 판정: 벽시계 자리는 모두 ② 보이기·저장, 단조·대체 꼴은 ① 차이·제한 — 대체 꼴은 한 줄 한 꼴(두 시계를 섞어 빼지 않음 ③④)', () => {
    expect(SITES.filter((x) => (x.clock === 'wall') !== x.why.startsWith('②')).map((x) => `${x.file} ${x.has}`)).toEqual([]);
    expect(SITES.filter((x) => !/^[①②] .{8,}/.test(x.why)).map((x) => `${x.file} ${x.has}`)).toEqual([]);
    const mixed = scan().filter((s) => s.clock === 'fallback' && !FALLBACK.test(s.text));
    expect(mixed.map((s) => `${s.file}:${s.line}`)).toEqual([]);
  });

  it('(1) ⑤ 한쪽 시계만 가짜인 자리는 표 그대로(그 길이 읽는 시계가 가짜 쪽 — 거짓 통과 0) · 표에 낡은 줄 0', () => {
    const got: Record<string, number> = {};
    const files = (readdirSync(join(ROOT, 'tests'), { recursive: true }) as string[])
      .filter((f) => f.endsWith('.test.ts'))
      .map((f) => `tests/${f.split(sep).join('/')}`)
      .filter((f) => f !== SELF)
      .sort();
    for (const f of files)
      for (const line of readFileSync(join(ROOT, f), 'utf8').split('\n')) {
        const m = /useFakeTimers\(\s*\{\s*toFake:\s*\[([^\]]*)\]/.exec(line);
        if (!m || COMMENT.test(line)) continue;
        const date = /'Date'/.test(m[1]!);
        const perf = /'performance'/.test(m[1]!);
        if (date !== perf) got[`${f}:${date ? 'Date' : 'performance'}`] = (got[`${f}:${date ? 'Date' : 'performance'}`] ?? 0) + 1;
      }
    expect(got).toEqual(Object.fromEntries(Object.entries(ONE_SIDED).map(([k, [n]]) => [k, n])));
    expect(Object.values(ONE_SIDED).every(([, why]) => why.length > 10)).toBe(true);
  });

  it('(2) 진행 알림 거르기(해석 워커 — 기본 시계 단조): 벽시계를 1시간 뒤로 돌려도 다음 알림이 막히지 않고, 2시간 앞으로 뛰어도 40 ms 거르기를 건너뛰지 않음', () => {
    vi.useFakeTimers({ toFake: ['Date', 'performance'] });
    try {
      const p0 = performance.now();
      const sent: number[] = [];
      const send = progressFor((f) => sent.push(f));
      send(0.1, '모형 요소 읽는 중');
      vi.setSystemTime(Date.now() - HOUR);
      expect(performance.now(), '벽시계만 뜀(가짜 단조 시계 그대로)').toBe(p0);
      vi.advanceTimersByTime(PROGRESS_GAP_MS + 10);
      send(0.2, '모형 요소 읽는 중');
      vi.setSystemTime(Date.now() + 2 * HOUR);
      vi.advanceTimersByTime(10);
      send(0.3, '모형 요소 읽는 중');
      vi.advanceTimersByTime(PROGRESS_GAP_MS);
      send(0.4, '모형 요소 읽는 중');
      expect(sent, '첫 알림 · 뒤로 뛴 뒤 50 ms(보냄) · 앞으로 뛴 뒤 10 ms(거름) · 그 뒤 50 ms(보냄)').toEqual([0.1, 0.2, 0.4]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('(2) 최근 문서(벽시계 — 저장·보이기): 시계를 1시간 뒤로 돌리면 「방금」(「-n분 전」 0), 그사이 다시 연 것이 맨 앞, 앞으로 돌리면 「n시간 전」 · 공유 사본 쓸기는 지금 여는 사본을 둔다', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'performance'] });
    try {
      const mem = memory();
      const store = new RecentStore(mem);
      const D = Date.UTC(2026, 11, 5, 3, 0, 0);
      vi.setSystemTime(D);
      expect(await store.add('clock-a.skp', blob(10))).toBe(true);
      vi.setSystemTime(D + 60_000);
      expect(await store.add('clock-b.skp', blob(20))).toBe(true);
      // 사용자가 시계를 1시간 뒤로(또는 NTP가 맞춤): 적힌 시각이 지금보다 뒤 — 「방금」
      vi.setSystemTime(D - HOUR);
      const back = (await store.list()).map((e) => [e.name, recentTimeText(e.time, Date.now())]);
      expect(back).toEqual([
        ['clock-b.skp', '방금'],
        ['clock-a.skp', '방금'],
      ]);
      // 그사이 a를 다시 연다 — 맨 앞(미래로 적힌 b는 지금 바로 앞으로 고정 — 266차)
      expect((await store.open(recentId('clock-a.skp', 10)))?.entry.name).toBe('clock-a.skp');
      expect((await store.list()).map((e) => e.name)).toEqual(['clock-a.skp', 'clock-b.skp']);
      // 시계를 2시간 앞으로(처음보다 1시간 뒤): 두 항목 모두 「2시간 전」 — 음수·NaN 없음
      vi.setSystemTime(D + HOUR);
      const ahead = (await store.list()).map((e) => [e.name, recentTimeText(e.time, Date.now())]);
      expect(ahead).toEqual([
        ['clock-a.skp', '2시간 전'],
        ['clock-b.skp', '2시간 전'],
      ]);
      // 공유 사본 쓸기(앱을 열 때 — 서비스 워커가 벽시계로 적은 열쇠): 지금 여는 사본은 1시간 앞 시각이어도 두고, 5분 전 사본도 두고, 10분보다 먼(앞뒤) 남은 사본만
      const now = D + HOUR;
      const keep = `shared:${now + HOUR}:open.skp`;
      const fresh = `shared:${now - 5 * 60_000}:fresh.skp`;
      const old = `shared:${now - HOUR}:old.skp`;
      const ahead2 = `shared:${now + HOUR}:other.skp`;
      for (const k of [keep, fresh, old, ahead2]) mem.bytes.set(k, blob(4));
      expect(await store.sweepShared(keep)).toBe(2);
      expect([...mem.bytes.keys()].sort()).toEqual([recentId('clock-a.skp', 10), recentId('clock-b.skp', 20), keep, fresh].sort());
    } finally {
      vi.useRealTimers();
    }
  });

  it('(2) 기본 그림자 날짜(벽시계 — 보이기): 지금 해의 11월 8일 13:30(UTC) — 시계가 해를 넘어 뛰면 그 해', () => {
    vi.useFakeTimers({ toFake: ['Date', 'performance'] });
    try {
      const eve = Date.UTC(2026, 11, 31, 23, 30);
      vi.setSystemTime(eve);
      expect(defaultShadowTime()).toBe(Date.UTC(2026, 10, 8, 13, 30) / 1000);
      vi.setSystemTime(eve + HOUR);
      expect(defaultShadowTime()).toBe(Date.UTC(2027, 10, 8, 13, 30) / 1000);
      vi.setSystemTime(eve - HOUR);
      expect(defaultShadowTime()).toBe(Date.UTC(2026, 10, 8, 13, 30) / 1000);
    } finally {
      vi.useRealTimers();
    }
  });
});
