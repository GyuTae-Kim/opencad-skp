// @vitest-environment jsdom
/**
 * 257차: 끝난 뒤 늦게 도는 콜백 감사(254차 쌓이는 듣기의 짝 — 기능 쪽, NC 239·DWG 365·STEP 255차와 같은 주제).
 * 기준: 시계(setTimeout)·그림 틀(requestAnimationFrame)·약속 뒤 코드처럼 나중에 도는 콜백이, 그것을 건 파일·작업·창·측정이 이미 끝난 뒤
 * (새 파일 열기·장면 바꿈·창 닫기·측정 끄기·Esc·다른 언어 고르기) 돌아 옛 상태를 건드리면 안 된다. 통과 꼴은 셋: 끝날 때 거둠(clear·cancel·terminate),
 * 콜백 머리에서 살아 있는지 봄(isConnected·this.doc === d·차례 번호), 건드려도 해가 없음(한 번 그리기 요청 등 — 근거 한 줄).
 * (ㄱ) 소스 글 셈: src의 시계·그림 틀 부름(LATE — .runtime/r257/progress.md 표 A·B)과 워커(표 C)를 견줘 표 밖에 새 자리가 생기면(없어지면) 실패하고,
 *     열기 입구마다 차례 번호(openSeq)를 첫 기다림 앞에서 잡는지(NC 239차 꼴 — 기다림 뒤에 잡으면 그 사이 시작한 새 열기를 버리고 늦게 끝난 앞 열기가 열림),
 *     openBlob이 기다림마다 뒤에서 차례를 보는지 본다.
 * (ㄴ) 고친 것: 좁은 화면에서 「자세히」·패널 열고 닫기가 두 프레임 뒤에 하는 맞춰 보기가, 그 사이 다른 파일이 열려도 새 문서에 돌아
 *     새 문서의 처음 보기(파일이 기억한 카메라·장면 맞춤)를 덮었다 — 실제 앱(가짜 WebGL2·가짜 그림 틀)에서 건다 → 다른 파일 → 그림 틀을 돌린다.
 *     언어 바꾸기: 사전을 받는 사이 다른 언어를 다시 받으면(메뉴 버튼은 받는 동안 꺼지지만 앞서 받지 못한 언어 알림의 「다시 시도」는 그대로) 늦게 온 앞 사전이
 *     뒤에 받은 언어 위에 앞 언어를 다시 세웠다(받지 못했으면 그 실패를 알렸다) — 실제 앱 틀과 번역층에서 사전 받기를 가짜로 늦춘다(vi.doMock — loadfail228 꼴).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { NARROW_WIDTH, SkpViewerApp } from '../../src/app/app';

// ───────────────────────── (ㄱ) 감사 표 ─────────────────────────

type Guard = '거둠' | '살아 있음' | '해 없음';
interface Row {
  what: string;
  guards: Guard[];
  verdict: '통과' | '고침';
  /** 짝(clear·cancel)이 없는 시계·그림 틀 */
  alone?: true;
  /** 거둠이 다른 파일에 있으면: [파일, 그 글] */
  by?: [string, string];
  /** 고친 줄: [파일, 꼴] */
  fix?: [string, RegExp];
}

/** progress.md 표 A(T — 시계)·B(R — 그림 틀)·C(W — 워커) */
const ROWS: Record<string, Row> = {
  T1: { what: '라벨 가림 판정(카메라가 멈춘 뒤 — 새 문서 setData가 거둠)', guards: ['거둠', '살아 있음'], verdict: '통과' },
  T2: { what: '열기 중 한 프레임 쉬기(뒤에서 openSeq)', guards: ['살아 있음'], verdict: '통과', alone: true },
  T3: { what: '보기 기록 가라앉기(새 문서 reset이 pending을 비움)', guards: ['거둠', '살아 있음'], verdict: '통과' },
  T4: { what: '장면 재생 넘기기(새 문서 stopSlideshow)', guards: ['거둠', '살아 있음'], verdict: '통과' },
  T5: { what: '치수 표식 가림 판정', guards: ['거둠', '살아 있음'], verdict: '통과' },
  T6: { what: '내려받기 주소 풀기(그 주소만)', guards: ['해 없음'], verdict: '통과', alone: true },
  T7: { what: '인쇄 쪽 거두기(그 쪽·주소만 — 두 번이어도 아무 일 없음)', guards: ['해 없음'], verdict: '통과', alone: true },
  T8: { what: '측정 띠 잠깐 알림 닫기', guards: ['거둠', '살아 있음'], verdict: '통과' },
  T9: { what: '구성 찾기 다시 채우기(지운 칸이면 화면 밖, 패널은 지금 문서로 한 번)', guards: ['거둠', '해 없음'], verdict: '통과' },
  T10: { what: '바깥 누르기·밖 초점 듣기 켜기', guards: ['거둠'], verdict: '통과' },
  T11: { what: '손가락 잠글 방향 줄 닫기(닫힌 줄이면 그대로)', guards: ['거둠', '해 없음'], verdict: '통과' },
  T12: { what: '가상 커서 자리 글 가라앉기', guards: ['거둠', '살아 있음'], verdict: '통과' },
  T13: { what: '머물러 끌어오기', guards: ['거둠', '살아 있음'], verdict: '통과' },
  T14: { what: '정밀 조준 길게 누르기', guards: ['거둠', '살아 있음'], verdict: '통과' },
  T15: { what: '겹친 것 목록 길게 누르기', guards: ['거둠', '살아 있음'], verdict: '통과' },
  T16: { what: '해석 워커 무늬 받기 한 차례 쉬기(다른 열기·취소는 워커째 끝냄, 늦은 답은 id로 버림)', guards: ['거둠', '살아 있음'], verdict: '통과', alone: true, by: ['app/client.ts', '.terminate()'] },
  // 291차: 알림 칸을 한 박자 뒤·멈춘 뒤 한 번 읽게 하는 시계 셋 — 그 칸의 마디만 다시 붙이거나 aria-live를 켠다(문서·도구 상태를 바꾸지 않음)
  T17: { what: '숨었다 보인 알림 칸 글 다시 붙이기(그때 숨었으면 그대로, 떨어진 칸이면 화면 밖)', guards: ['해 없음'], verdict: '통과', alone: true },
  T18: { what: '구성 찾기 찾은 수 멈춘 뒤 알리기(다시 채우면 거둠, 지운 칸이면 화면 밖)', guards: ['거둠', '해 없음'], verdict: '통과' },
  T19: { what: '측정 툴팁 멈춘 뒤 알리기(글이 바뀌거나 숨으면 거둠, 버린 도구의 툴팁은 화면 밖)', guards: ['거둠', '해 없음'], verdict: '통과' },
  // 294차(키를 누르고 있을 때): 누른 채 되풀이가 멈춘 뒤 한 번 하는 시계 셋 — 다음 키가 거두고, 돌면 그때의 지금 값을 쓰거나 그 칸만 다시 켠다
  T20: { what: '가르개 화살표 되풀이가 멈춘 뒤 크기 저장(다음 키가 거둠, 지금 크기를 씀)', guards: ['거둠', '해 없음'], verdict: '통과' },
  T21: { what: '가상 커서 되풀이가 멈춘 뒤 알림 칸 다시 켜기(다음 글이 거둠, 그 칸의 마디만 다시 붙임)', guards: ['거둠', '해 없음'], verdict: '통과' },
  T22: { what: '되돌리기 되풀이가 멈춘 뒤 파일별 안내 저장(다음 저장·다른 파일 열기·떠남이 곧바로 쓰고 거둠)', guards: ['거둠', '해 없음'], verdict: '통과' },
  // 317차: 최근 문서를 지운 뒤 되돌리기 단추의 1초 셈 — 10초(올림·초점 동안 더) 뒤 그 단추만 뗀다(알림이 먼저 닫히거나 덮였으면 숨은·떨어진 단추 — 해 없음, 쥔 바이트를 놓음)
  // 499차(WCAG 2.2.1 20 Hour Exception — STEP 503 꼴): 1초 셈 → 24시간 한 번(RECENT_UNDO_MS). 알림이 닫히거나 덮이면 drop이 그 단추를 떼고 시계를 거둠(쥔 바이트를 곧 놓음)
  T23: { what: '최근 문서 되돌리기 24시간 시계(그 단추만 뗌 — 다른 상태를 건드리지 않음)', guards: ['거둠', '해 없음'], verdict: '통과', alone: true, by: ['app/app.ts', 'clearTimeout(t), b.remove()'] },
  // 382차: 처음 화면 최근 문서 줄 시각 글이 바뀌는 때에 고쳐 쓰는 시계 — 다시 그릴 때 거두고, 울릴 때 처음 화면(문서 열림)·탭이 숨었으면 쓰지도 다시 걸지도 않음
  T24: { what: '최근 문서 줄 시각 글 고쳐 쓰기(다시 그리면 거둠, 처음 화면·탭이 숨었으면 그대로, 그 줄 글 칸만)', guards: ['거둠', '살아 있음'], verdict: '통과' },
  // SKP STL 변환 쪽(convert/tool.ts saveBlob): T6과 같은 내려받기 주소 풀기 — 그 주소만(쪽을 떠나거나 두 번이어도 아무 일 없음)
  T25: { what: 'SKP STL 변환 쪽 내려받기 주소 풀기(그 주소만)', guards: ['해 없음'], verdict: '통과', alone: true },
  // 480차(WebGL 규격 — 문맥 되돌림에 기한 없음): 잃은 뒤 10초에 한 번 잃음 안내 글을 할 일로 — 되찾음·없앰·다시 잃음이 거두고, 울릴 때 잃은 상태가 아니면 아무 일 없음
  // (release.ts는 W3 워커 표에도 있어 파일 찾기가 겹치므로 거두는 글을 by로 적는다)
  T26: { what: '문맥을 못 되찾은 채 10초 — 잃음 안내를 할 일 글로(되찾음·없앰·다시 잃음이 거둠, 잃은 상태일 때만)', guards: ['거둠', '살아 있음'], verdict: '통과', by: ['app/release.ts', 'clearTimeout(this.stuck)'] },
  // 554차: 파일을 막 열어 무늬 그림을 푸는 중이면 치수선을 끊는 토막 색을 다시 고르게 하는 시계 — 라벨 층이 살아 있을 때 다음 그림에서 한 번 더 고르게 할 뿐
  T27: { what: '치수선 토막 색 다시 고르기(닫은 층이면 아무 일 없음, 새 문서면 그 문서의 색을 한 번 더 고름)', guards: ['살아 있음', '해 없음'], verdict: '통과', alone: true },
  // 561차: 그림 저장 창의 「인쇄 크기」 — 카메라가 멈춘 뒤 고를 수 있는 보기인지 한 번 살핌
  T28: { what: '축척을 고를 수 있는 보기인지 살피기(다음 움직임·창 닫기가 거둠, 그때의 문서·카메라로 그 칸만 고침)', guards: ['거둠', '해 없음'], verdict: '통과' },
  // 565차: 재단 배치와 그 DXF 쓰기를 조금씩 나눠 함
  T30: { what: '엣지를 더한 판 부품 DXF를 나눠 적는 다음 몫(다시 찾기·다른 문서면 그만둠)', guards: ['살아 있음'], verdict: '통과' },
  // 589차: 조립 그림의 셈과 사본 만들기를 조금씩 나눠 함, 카메라가 멈춘 뒤 번호 다시 놓기
  T31: { what: '조립 그림과 치수 도면(590차)을 나눠 셈하는 다음 몫(접기·다시 찾기·다시 그리기·다른 문서면 그만둠)', guards: ['살아 있음'], verdict: '통과' },
  T33: { what: '발주 목록의 칸을 고친 다음 다시 그리기(탭에서 떼어졌으면 아무 일 없음)', guards: ['살아 있음'], verdict: '통과' },
  T32: { what: '카메라가 멈춘 뒤 번호를 다시 놓기(다음 움직임·접기가 거둠, 번호 층이 없으면 아무 일 없음)', guards: ['거둠', '살아 있음'], verdict: '통과' },
  // 619차
  T34: { what: '카메라에서 QR을 읽는 사이의 쉼(읽거나 그만두거나 작업장을 닫으면 끝)', guards: ['살아 있음'], verdict: '통과' },
  T35: { what: '누르는 중에 부른 그리기를 손을 뗀 다음 한 번(그사이 다시 그렸으면 버린다. 떼어진 묶음과 다른 문서면 그리는 쪽이 아무 일 하지 않는다)', guards: ['살아 있음', '해 없음'], verdict: '통과' },
  T29: { what: '재단 배치를 나눠 셈하는 다음 몫(취소·다시 찾기·다른 문서면 그 일이 아니라 그만둠)', guards: ['살아 있음'], verdict: '통과' },
  R1: { what: '창 폭 바뀜 뒤 장면 맞춤(그때의 문서·맞춤을 읽음 — 새 문서는 같은 종횡비로 이미 맞춤)', guards: ['해 없음'], verdict: '통과', alone: true },
  R2: { what: '열기 중 한 프레임 쉬기(T2와 같은 줄)', guards: ['살아 있음'], verdict: '통과', alone: true },
  R3: {
    what: '좁은 화면 「자세히」 두 프레임 뒤 고른 것 맞춰 보기 — 그 사이 다른 파일이 열리면 새 문서의 장면 맞춤을 끝냈다',
    guards: ['살아 있음'],
    verdict: '고침',
    alone: true,
    fix: ['app/app.ts', /requestAnimationFrame\(\(\) => requestAnimationFrame\(\(\) => this\.doc === d && this\.zoomSelection\(\)\)\);/],
  },
  R4: {
    what: '좁은 화면 패널 열고 닫기 두 프레임 뒤 전체 보기 — 그 사이 다른 파일이 열리면 새 문서가 기억한 처음 보기를 덮었다',
    guards: ['살아 있음'],
    verdict: '고침',
    alone: true,
    fix: ['app/app.ts', /const d = this\.doc;\n\s*requestAnimationFrame\(\(\) =>\n\s*requestAnimationFrame\(\(\) => \{\n\s*if \(this\.doc !== d\) return;\n/],
  },
  R5: { what: '같은 글 다시 알리기(그 칸에 그 글만)', guards: ['거둠', '해 없음'], verdict: '통과' },
  R6: { what: '잠글 방향 없음 알림 다시 넣기', guards: ['거둠', '살아 있음', '해 없음'], verdict: '통과' },
  R7: { what: '덧그림 다시 그리기 요청(한 번 그림)', guards: ['거둠', '해 없음'], verdict: '통과' },
  W1: { what: '해석 워커(늦은 답은 id)', guards: ['거둠', '살아 있음'], verdict: '통과' },
  W2: { what: '지문 워커(늦은 지문은 측정 도구 fileTicket)', guards: ['거둠', '살아 있음'], verdict: '통과' },
  W3: { what: '다시 칠하기 워커(job·src·scene·gen)', guards: ['거둠', '살아 있음'], verdict: '통과' },
  W4: { what: '풀기 워커', guards: ['거둠'], verdict: '통과', by: ['inflatepipe.ts', '.terminate()'] },
};

/** src의 나중에 도는 부름(시계·그림 틀) — 파일(src 기준) → 그 파일 안 차례대로 표 줄(app.ts 2514·2991~2992는 두 프레임이라 둘씩) */
const CALLS: Record<string, string[]> = {
  'app/annotations.ts': ['T27', 'T1'],
  'app/app.ts': ['T24', 'T23', 'R1', 'R2', 'T2', 'T3', 'T4', 'R3', 'R3', 'R4', 'R4', 'T20'],
  'app/dimmarks.ts': ['T5'],
  'app/exporter.ts': ['T6', 'T7'],
  'app/flash.ts': ['T8', 'R5', 'T17'],
  'app/infotab.ts': ['T18', 'T9'],
  'app/kbd.ts': ['T10'],
  'app/keypick.ts': ['T21'],
  'app/measure.ts': ['R6', 'T11', 'T22', 'T12', 'T13', 'T14', 'T19'],
  'app/nestview.ts': ['T29'],
  'app/platesview.ts': ['T30'],
  'app/apartmesh.ts': ['T31'],
  'app/apartview.ts': ['T32'],
  'app/stockview.ts': ['T33', 'T33'],
  'app/scan.ts': ['T34'],
  'app/press.ts': ['T35', 'T35'],
  'app/overlay.ts': ['R7'],
  'app/picklist.ts': ['T15'],
  'app/printscale.ts': ['T28'],
  'app/release.ts': ['T26'],
  'convert/tool.ts': ['T25'],
  'worker/textures.ts': ['T16'],
};
/** src의 new Worker — 파일 → 표 줄 */
const WORKERS: Record<string, string[]> = {
  'app/client.ts': ['W1', 'W2'],
  'app/release.ts': ['W3'],
  'worker/parse.worker.ts': ['W4'],
};

const SRC = resolve(__dirname, '../../src');
const read = (f: string): string => readFileSync(resolve(SRC, f), 'utf8');
const LATE = /\b(setTimeout|setInterval|requestIdleCallback|requestAnimationFrame)\(/g;

describe('257차 감사 표 — 나중에 도는 부름(소스 글)', () => {
  it('src의 시계·그림 틀·워커가 모두 표에 들고 줄마다 지키는 꼴을 가진다 — 새 자리는 표에 더해야 통과, 고친 줄 셋(좁은 화면 두 프레임 둘·언어 바꾸기 차례)이 있다', () => {
    const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => f.split(sep).join('/'));
    expect(files.length).toBeGreaterThan(40);
    const kinds: Record<string, string[]> = {};
    const workers: Record<string, number> = {};
    for (const f of files) {
      const s = read(f);
      const k = [...s.matchAll(LATE)].map((m) => (m[1] === 'requestAnimationFrame' ? 'R' : 'T'));
      if (k.length) kinds[f] = k;
      const w = s.match(/new Worker\(/g)?.length ?? 0;
      if (w) workers[f] = w;
    }
    // 부름의 갈래(시계 T·그림 틀 R)와 차례가 표와 같다(setTimeout 셈은 timing246 표 1~16과 같은 자리)
    expect(kinds).toEqual(Object.fromEntries(Object.entries(CALLS).map(([f, ids]) => [f, ids.map((id) => id[0])])));
    expect(workers).toEqual(Object.fromEntries(Object.entries(WORKERS).map(([f, ids]) => [f, ids.length])));
    // 표 줄은 모두 쓰이고(빠진 줄·남는 줄 없음) 지키는 꼴을 하나 이상 가진다
    const used = new Set([...Object.values(CALLS), ...Object.values(WORKERS)].flat());
    expect([...used].sort()).toEqual(Object.keys(ROWS).sort());
    const fileOf = (id: string): string => Object.entries({ ...CALLS, ...WORKERS }).find(([, ids]) => ids.includes(id))![0];
    for (const [id, r] of Object.entries(ROWS)) {
      expect(r.guards.length, id).toBeGreaterThan(0);
      // 거둠: 그 파일(또는 by)에 거두는 부름이 있다
      if (r.guards.includes('거둠')) {
        const [f, text] = r.by ?? [fileOf(id), id[0] === 'T' ? 'clearTimeout(' : id[0] === 'R' ? 'cancelAnimationFrame(' : '.terminate()'];
        expect(read(f), `${id} ${f}`).toContain(text);
      }
      if (r.verdict === '고침') expect(read(r.fix![0]), id).toMatch(r.fix![1]);
    }
    // 셈: 시계 37(619차 +3 카메라에서 QR을 읽는 사이의 쉼과 누르는 중에 미룬 그리기, 610차 +2 발주 목록의 칸을 고친 다음 다시 그리기, 589차 +2 조립 그림을 나눠 셈하기 · 번호 다시 놓기, 574차 +1 판 부품 DXF 나눠 적기, 565차 +1 재단 배치 나눠 셈하기, 561차 +1 축척을 고를 수 있는 보기인지, 291차 +3·294차 +3·317차 +1·382차 +1·SKP STL 변환 쪽 +1·480차 +1 문맥 할 일 안내·554차 +1 토막 색)·그림 틀 부름 9(자리 일곱), 짝 없는 것 열둘(시계 여덟·그림 틀 넷), 고친 것 둘(R3·R4) — 언어 바꾸기(약속 뒤)는 아래 줄
    const ids = Object.values(CALLS).flat();
    expect([ids.filter((x) => x[0] === 'T').length, ids.filter((x) => x[0] === 'R').length, new Set(ids.filter((x) => x[0] === 'R')).size]).toEqual([37, 9, 7]);
    expect(Object.keys(ROWS).filter((id) => ROWS[id]!.alone)).toEqual(['T2', 'T6', 'T7', 'T16', 'T17', 'T23', 'T25', 'T27', 'R1', 'R2', 'R3', 'R4']);
    expect(Object.keys(ROWS).filter((id) => ROWS[id]!.verdict === '고침')).toEqual(['R3', 'R4']);
    // 약속 뒤 P17(언어 바꾸기): 바꾸기 차례 번호 — 늦게 온 앞 사전은 받음·받지 못함 모두 버린다
    expect(read('app/i18n.ts')).toMatch(/const mine = \+\+turn;\n\s*try \{ await loadLanguage\(next\); \} catch \(e\) \{ if \(mine === turn\) fail\(next, e\); return; \}\n\s*if \(mine !== turn\) return;\n/);
  });

  it('열기 입구 다섯은 차례 번호를 첫 기다림 앞에서 잡고(NC 239차 꼴 없음), openBlob은 기다림 다섯 뒤마다 차례를 본다', () => {
    const lines = read('app/app.ts').split('\n');
    const HEAD = /^  (?:private |public )?(?:async )?([A-Za-z]+)\(/;
    // 다른 입구로 넘기는 줄(그 입구도 이 셈에 든다). 526차: 연 결과를 보는 꼴(if (await this.openRecent(…)) — 공유 받은 파일 여럿 알림)도
    const DELEGATE = /^\s*(?:if \()?await this\.open(?:Recent|File|Url|Sample)\(/;
    const entries: string[] = [];
    lines.forEach((l, i) => {
      if (!l.includes('++this.openSeq')) return;
      let j = i;
      while (j > 0 && !HEAD.test(lines[j]!)) j--;
      const name = HEAD.exec(lines[j]!)![1]!;
      entries.push(name);
      expect(lines.slice(j + 1, i).filter((x) => !DELEGATE.test(x) && /await /.test(x)), name).toEqual([]);
    });
    expect(entries).toEqual(['openRecent', 'openFile', 'openUrl', 'openSample', 'openShared']);
    // 「취소」 버튼(cancelOpen)이 차례를 올리는 하나
    expect(lines.filter((l) => l.includes('this.openSeq++'))).toHaveLength(1);
    const from = lines.findIndex((l) => l.startsWith('  private async openBlob('));
    const to = lines.findIndex((l, k) => k > from && l === '  }');
    const body = lines.slice(from + 1, to);
    const waits = body.map((l, k) => (/await /.test(l) && !l.trim().startsWith('//') ? k : -1)).filter((k) => k >= 0);
    expect(waits).toHaveLength(5);
    for (const k of waits) {
      const indent = body[k]!.search(/\S/);
      let end = k;
      while (!(body[end]!.trimEnd().endsWith(';') && body[end]!.search(/\S/) === indent)) end++;
      const next = body.slice(end + 1).find((l) => l.trim() && !l.trim().startsWith('//')) ?? '';
      expect(body[k]!.includes('seq !== this.openSeq') || next.includes('seq !== this.openSeq'), body[k]).toBe(true);
    }
  });
});

// ───────────────────────── (ㄴ) 실제 앱: 좁은 화면 두 프레임 뒤 맞춰 보기 ─────────────────────────

/** matchMedia 흉내: 좁은 화면(앱 NARROW_MQ로 시작하는 질의 — 휴대폰·측정 띠 화면도)과 움직임 줄이기(코어가 카메라를 바로 옮김)만 맞음 */
const NARROW_MQ = `(max-width: ${NARROW_WIDTH - 0.02}px)`;
class FakeMql {
  readonly matches: boolean;
  onchange: unknown = null;
  constructor(readonly media: string) {
    this.matches = media.startsWith(NARROW_MQ) || media === '(prefers-reduced-motion: reduce)';
  }
  addEventListener(): void {}
  removeEventListener(): void {}
  addListener(): void {}
  removeListener(): void {}
  dispatchEvent(): boolean {
    return true;
  }
}
class FakeRO {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

/** 가짜 그림 틀: 부르면 쌓아 두고 frame()이 그때 쌓인 것을 한 번씩 돌린다(돌다 던진 것은 모아 끝에 본다) */
const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
const frameErrors: unknown[] = [];
function frame(): void {
  const due = [...frames.values()];
  frames.clear();
  const t = performance.now();
  for (const cb of due)
    try {
      cb(t);
    } catch (e) {
      frameErrors.push(e);
    }
}
/** 세 프레임(두 프레임 뒤 콜백과 그것이 부른 그리기까지) */
const frames3 = (): void => {
  frame();
  frame();
  frame();
};

/** 번역층·다시 그리기를 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(listeners254 꼴 — 공용 규칙 13번) */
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

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  viewer: { getCamera(): object; fit(animate?: boolean): Promise<boolean>; dispose(): void } | null;
  sceneFit: unknown;
  measureTool: { dispose(): void } | null;
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setPanelOpen(on: boolean): void;
  setView(v: 'front'): void;
  showEntityTab(): void;
  zoomSelection(): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
/** 예제 모형 문서(열 때마다 새로 — 파일이 기억한 처음 카메라가 있다) */
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

describe('257차: 실제 앱 — 좁은 화면에서 두 프레임 뒤에 하는 맞춰 보기는 그 사이 다른 파일이 열리면 새 문서를 건드리지 않는다', () => {
  const undo: (() => void)[] = [];
  const uncaught: unknown[] = [];
  const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? e);
  let a: Inner;
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각(탭 몸통·측정 도구·치수 끝 표시·문맥 복구·속성 사전 칸)을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview')]) await m;
    vi.stubGlobal('ResizeObserver', FakeRO);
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
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onError);
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    a = app as unknown as Inner;
    expect(await a.ensureViewer()).toBe(true);
    for (const end = Date.now() + 5_000; !a.measureTool && Date.now() < end; ) await new Promise((r) => setTimeout(r, 10));
    await settle();
  });
  afterAll(() => {
    a?.measureTool?.dispose();
    a?.viewer?.dispose();
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onError);
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
    frames.clear();
  });

  it('패널 열고 닫기(보기를 움직이지 않음): 같은 문서면 두 프레임 뒤 전체 보기(지금처럼), 그 사이 다른 파일이 열리면 새 문서가 기억한 처음 보기·장면 맞춤 그대로', async () => {
    const v = a.viewer!;
    await a.setDoc(sampleDoc());
    a.setPanelOpen(false);
    frames3();
    // 표준 뷰는 「움직이지 않음」(userMoved false) — 패널 높이가 바뀌면 두 프레임 뒤 전체 보기
    a.setView('front');
    frames3();
    const fit = vi.spyOn(v, 'fit');
    a.setPanelOpen(true);
    expect(fit).not.toHaveBeenCalled();
    frames3();
    expect(fit).toHaveBeenCalledTimes(1);
    // 끝난 뒤: 패널을 닫아 건 뒤 두 프레임 안에 다른 파일이 열림(열던 파일의 해석이 이때 끝남 — 새 문서 setDoc이 스스로 맞춘 것은 세지 않는다)
    a.setPanelOpen(false);
    const next = sampleDoc();
    await a.setDoc(next);
    fit.mockClear();
    const cam = v.getCamera();
    const sceneFit = a.sceneFit;
    frames3();
    // 고치기 전에는 옛 문서의 콜백이 새 문서를 전체 보기로 맞춰 파일이 기억한 처음 카메라를 덮고 장면 맞춤을 끝냈다
    expect(fit).not.toHaveBeenCalled();
    expect(a.doc).toBe(next);
    expect(v.getCamera()).toEqual(cam);
    expect(a.sceneFit).toBe(sceneFit);
    fit.mockRestore();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('고른 것 카드의 「자세히」: 같은 문서면 두 프레임 뒤 고른 것 맞춰 보기(지금처럼), 그 사이 다른 파일이 열리면 새 문서에 하지 않는다(장면 맞춤 그대로)', async () => {
    await a.setDoc(sampleDoc());
    a.setPanelOpen(true);
    frames3();
    const zoom = vi.spyOn(a, 'zoomSelection');
    a.showEntityTab();
    frames3();
    expect(zoom).toHaveBeenCalledTimes(1);
    zoom.mockClear();
    a.showEntityTab();
    const next = sampleDoc();
    await a.setDoc(next);
    const sceneFit = a.sceneFit;
    frames3();
    // 고치기 전에는 새 문서에 맞춰 보기가 돌아 그 장면 맞춤을 끝냈다(세로 화면에서 넓힌 시야각을 되돌림)
    expect(zoom).not.toHaveBeenCalled();
    expect(a.doc).toBe(next);
    expect(a.sceneFit).toBe(sceneFit);
    zoom.mockRestore();
    expect([frameErrors, uncaught]).toEqual([[], []]);
    expect(document.activeElement?.isConnected).toBe(true);
  });
});

// ───────────────────────── (ㄴ) 실제 앱 틀·번역층: 언어 바꾸기 늦은 사전 ─────────────────────────

const EN = JSON.parse(readFileSync(resolve(__dirname, '../../site/locales/en.json'), 'utf8')) as Record<string, string>;
const deferred = (): { promise: Promise<void>; resolve: () => void } => {
  let done: () => void = () => undefined;
  const promise = new Promise<void>((r) => (done = r));
  return { promise, resolve: () => done() };
};
const pick = (code: string): HTMLButtonElement => document.querySelector<HTMLButtonElement>(`[data-language="${code}"]`)!;
/** 알림 상자의 「다시 시도」(한국어 쪽) */
const retry = (n: HTMLElement): HTMLButtonElement => [...n.querySelectorAll('button')].find((b) => b.textContent === '다시 시도')!;
/** 받는 모듈이 던진다(브라우저가 조각을 받지 못한 꼴의 글 — loadfail228 꼴) */
const fail = (name: string) => (): never => {
  throw new TypeError(`Failed to fetch dynamically imported module: http://x/assets/${name}-x.js`);
};

/**
 * 닿는 길: 언어 메뉴 버튼은 사전을 받는 동안 꺼지지만(사이트 키트 — 메뉴를 다시 열 수 없음) 앞서 받지 못한 언어의 알림 상자 「다시 시도」는 그대로라,
 * 메뉴로 고른 영어 사전이 늦게 오는 사이 독일어를 다시 받을 수 있다(사용자가 마지막에 고른 것은 독일어)
 */
describe('257차: 언어 바꾸기 — 사전을 받는 사이 다른 언어를 다시 받으면 늦게 온 앞 사전은 버린다', () => {
  let dispose: (() => void) | undefined;
  afterEach(() => {
    dispose?.();
    dispose = undefined;
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    vi.doUnmock('../../site/locales/en.json');
    vi.doUnmock('../../site/locales/de.json');
    vi.restoreAllMocks();
  });

  /** 앱 틀과 번역층(main.ts처럼 — 사전을 받지 못한 알림은 앱 loadFailed로)을 한국어 쪽에 새로 세운다 */
  async function mount(): Promise<{ notice: HTMLElement }> {
    history.replaceState(null, '', '/opencad-skp/');
    const mod = await import('../../src/app/app');
    const i18n = await import('../../src/app/i18n');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new mod.SkpViewerApp(root);
    app.mount();
    dispose = await i18n.installLocalization(root, (...x) => app.loadFailed(...x));
    await settle();
    return (app as unknown as { els: { notice: HTMLElement } }).els;
  }

  /**
   * 독일어를 한 번 받지 못해 알림(다시 시도)을 띄운 뒤, 영어 사전은 gate까지 늦게(then이 받음·받지 못함을 정한다) 메뉴로 영어를 고르고 다시 시도로 독일어를 받는다.
   * 369차(CI — 실시간 기다림): 이 묶음의 vi.waitFor는 5 ms마다 묻는다(간격을 주지 않으면 vitest 기본 50 ms — 조건이 서도 다음 물음까지 진짜 시계로 기다렸다). 마감 5초 그대로
   */
  async function race(late: () => Promise<{ default: Record<string, string> }>): Promise<{ notice: HTMLElement; gate: () => void }> {
    vi.resetModules();
    vi.doMock('../../site/locales/de.json', fail('de'));
    const gate = deferred();
    vi.doMock('../../site/locales/en.json', async () => {
      await gate.promise;
      return late();
    });
    const els = await mount();
    expect(document.documentElement.lang).toBe('ko');
    pick('de').click();
    await vi.waitFor(() => expect(els.notice.hidden).toBe(false), { timeout: 5_000, interval: 5 });
    vi.doUnmock('../../site/locales/de.json');
    pick('en').click();
    // 메뉴 버튼은 영어 사전을 받는 동안 꺼진다(메뉴로는 다른 언어를 고를 수 없다)
    expect(document.querySelector<HTMLButtonElement>('.language-trigger')!.disabled).toBe(true);
    retry(els.notice).click();
    await vi.waitFor(() => expect(document.documentElement.lang).toBe('de'), { timeout: 5_000, interval: 5 });
    await settle();
    expect(els.notice.hidden).toBe(true);
    return { notice: els.notice, gate: gate.resolve };
  }

  it('영어 사전이 늦게 오는 사이 다시 시도로 받은 독일어가 남는다(문서 언어·메뉴·주소) — 고치기 전에는 늦게 온 영어가 독일어 위에 섰다', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let served = false;
    const { gate } = await race(async () => {
      served = true;
      return { default: EN };
    });
    gate();
    await vi.waitFor(() => expect(served).toBe(true), { timeout: 5_000, interval: 5 });
    await settle();
    expect(document.documentElement.lang).toBe('de');
    expect(pick('de').getAttribute('aria-checked')).toBe('true');
    expect(pick('en').getAttribute('aria-checked')).toBe('false');
    expect(location.pathname).toMatch(/\/de\/$/);
  });

  it('늦게 온 영어 사전을 받지 못해도 알리지 않는다(다시 시도로 받은 독일어가 섰다) — 고치기 전에는 「English」 실패 알림과 다시 시도가 떴다', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    let served = false;
    const { notice, gate } = await race(async () => {
      served = true;
      return fail('en')();
    });
    // 앞서 독일어를 받지 못한 한 번
    expect(err).toHaveBeenCalledTimes(1);
    gate();
    await vi.waitFor(() => expect(served).toBe(true), { timeout: 5_000, interval: 5 });
    await settle();
    expect(notice.hidden).toBe(true);
    expect(err).toHaveBeenCalledTimes(1);
    expect(document.documentElement.lang).toBe('de');
  });
});
