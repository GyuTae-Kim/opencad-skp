// @vitest-environment jsdom
/**
 * 246차: 저절로 사라지는 알림의 시간 제한(WCAG 2.2.1 Timing Adjustable) — 앱이 띄우고 시간이 지나면 저절로 닫는 내용은
 * (가) 누를 것(동작 버튼)이 들면 시간으로 닫지 않거나 올림·초점 동안 멈추고 떠난 뒤 처음 시간 이상 다시 주고, (나) 읽기만 하는 내용은 같은 글이 다른 자리에 남거나
 * 올림·초점 동안 멈추며(둘 다 아니고 오류·경고면 고칠 거리), (다) 시간을 쓰지 않고 닫는 길(✕·Esc)도 함께 본다. 진행 덮개처럼 일이 끝나면 닫히는 내용은 셈 밖.
 * 감사 표(TIMED — 줄 번호는 .runtime/r246/progress.md 표)와 src의 시간 함수 부름(CALLS)을 소스 글로 대 보고 — 표 밖에 새 자리가 생기면 실패한다.
 * 고친 것: 측정 띠 잠깐 알림(FlashNote — 복사 결과·안내 두기 켬·끔, 1.6초)은 올린 동안만 멈춰, 키보드로 복사했다가 실패한 글(오류 — 다른 곳에 남지 않음)이
 * 그 버튼에 초점을 둔 채 1.6초 뒤 사라졌다 — 띄울 때 키보드 초점이 든 버튼에 초점이 남은 동안은 남고, 떠나면 처음 1.6초를 다시 준다.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FlashNote } from '../../src/app/flash';

// ───────────────────────── 감사 표 ─────────────────────────

type Verdict = '고침' | '지킴' | '셈 밖';
interface Row {
  what: string;
  verdict: Verdict;
  /** 시간으로 닫는 내용이면: 글 갈래·시간(ms)·든 동작·멈춤·같은 글이 남는 다른 자리·✕/Esc */
  kind?: string;
  ms?: number;
  act?: string;
  hold?: string;
  other?: string;
  close?: string;
  /** 셈 밖이면 까닭 */
  why?: string;
}

/** progress.md 표 1~16줄(부르는 자리마다 한 줄) */
const TIMED: Record<number, Row> = {
  1: {
    what: '측정 띠 잠깐 알림(FlashNote — 복사했습니다·복사하지 못했습니다·안내 두기 켬·끔)',
    verdict: '고침',
    kind: '읽기만(버튼 없음, role=status)',
    ms: 1600,
    act: '없음',
    hold: '올림(166차)·띄운 버튼의 키보드 초점(246차) — 떠나면 처음 1.6초',
    other: '복사 결과는 없음(실패는 오류 — 고친 까닭), 안내 두기는 버튼 aria-pressed·title',
    close: '✕ 없음(새 버튼·글 — 166·180차 판단), Esc는 측정 몫(지울 것을 지우거나 도구를 꺼 띠째 숨음)',
  },
  2: { what: '열기 중 한 프레임 쉬기', verdict: '셈 밖', why: '진행 덮개 단계 글을 그리게 쉼 — 닫지 않음' },
  3: { what: '보기 기록 가라앉기', verdict: '셈 밖', why: '이전·다음 보기 버튼 상태 — 글 없음' },
  4: { what: '장면 재생 넘기기', verdict: '셈 밖', why: '사용자가 ▶로 켜고 ■·키·누르기로 멈춤(166차 2.2.2) — 닫는 내용 아님' },
  5: { what: '구성 찾기 다시 채우기', verdict: '셈 밖', why: '입력 뒤 늦게 채움' },
  6: { what: '모형 글 라벨 가림 판정', verdict: '셈 밖', why: '카메라가 멈춘 뒤 3D 가림 — 시간 제한 아님' },
  7: { what: '치수 표식 가림 판정', verdict: '셈 밖', why: '카메라가 멈춘 뒤 3D 가림 — 시간 제한 아님' },
  8: { what: '내려받기 주소 풀기', verdict: '셈 밖', why: '화면 글 없음' },
  9: { what: '인쇄 쪽 거두기(afterprint가 오지 않을 때)', verdict: '셈 밖', why: '화면에서 display: none·aria-hidden(인쇄 때만 보임)' },
  10: { what: '바깥 누르기·밖 초점 듣기 켜기', verdict: '셈 밖', why: '닫는 것은 사용자 누름·초점' },
  11: { what: '겹친 것 목록 길게 누르기', verdict: '셈 밖', why: '띄우는 손짓 판정' },
  12: { what: '손가락으로 고른 잠글 방향 줄 닫기', verdict: '셈 밖', why: '누름에서 이미 고름 — 뒤따를 click이 오지 않을 때의 고르기 끝' },
  13: { what: '가상 커서 자리 글 가라앉기', verdict: '셈 밖', why: '가라앉은 뒤 한 번 알림 — 닫지 않음' },
  14: { what: '머물러 끌어오기', verdict: '셈 밖', why: '띄우는 추론' },
  15: { what: '정밀 조준 길게 누르기', verdict: '셈 밖', why: '띄우는 손짓 판정' },
  16: { what: '워커 무늬 받기 한 차례 쉬기', verdict: '셈 밖', why: '화면 없음' },
  // 291차(화면 낭독기 알림 홍수·누락): 알림 칸을 닫지 않고 한 박자 뒤·멈춘 뒤 한 번 읽게 하는 시계 셋
  17: { what: '숨었다 보인 알림 칸 글 다시 붙이기(sayShown)', verdict: '셈 밖', why: '0.1초 뒤 같은 마디를 다시 붙여 읽게 함 — 닫지 않음' },
  18: { what: '구성 찾기 찾은 수 멈춘 뒤 알리기', verdict: '셈 밖', why: '입력이 1초 멈추면 알림을 켜고 한 번 — 닫지 않음' },
  19: { what: '측정 툴팁 멈춘 뒤 알리기', verdict: '셈 밖', why: '글이 0.5초 그대로면 알림을 켜고 한 번 — 닫지 않음' },
  // 294차(키를 누르고 있을 때): 누른 채 되풀이가 멈춘 뒤(0.3초) 한 번 하는 시계 셋 — 무엇도 닫지 않는다
  20: { what: '가르개 화살표 되풀이가 멈춘 뒤 크기 저장', verdict: '셈 밖', why: '저장소 쓰기 한 번 — 화면 글 없음' },
  21: { what: '가상 커서 되풀이가 멈춘 뒤 알리기', verdict: '셈 밖', why: '알림을 켜고 마지막 자리 글을 한 번 — 닫지 않음' },
  22: { what: '안내 되돌리기 되풀이가 멈춘 뒤 파일별 안내 저장', verdict: '셈 밖', why: '저장소 쓰기 한 번 — 화면 글 없음' },
  // 317차(되돌리기 어려운 일): 최근 문서를 지운 뒤 알림 상자의 되돌리기 단추 — 누를 것을 시간으로 떼는 자리, (가) 꼴로 올림·초점 동안 멈춤
  // 499차(WCAG 2.2.1 20 Hour Exception — 리드 결정 12-11, STEP 503 꼴): 같은 일을 할 다른 길이 없는 알림이라 올림·초점·숨은 탭 멈춤은 끄기·고치기·늘이기가
  // 아니었다 — 10초·멈춤 → 24시간 한 번(RECENT_UNDO_MS). 지킴 → 고침
  23: {
    what: '최근 문서 지운 뒤 알림 상자의 되돌리기 단추(24시간 뒤 뗌 — 「최근 문서에서 지웠습니다」 글은 ✕까지 남음)',
    verdict: '고침',
    kind: '안내(role=status) 안 동작 버튼(되돌리기)',
    ms: 86_400_000,
    act: '되돌리기(지운 줄·바이트를 원래 시각·크기로)',
    hold: '멈춤 없음 — 20시간 넘음(2.2.1 20 Hour Exception, 499차 — 전에는 1초마다 세고 올림·초점·숨은 탭 동안 처음 10초로)',
    other: '알림 글은 남고 지운 결과는 최근 문서 목록에 보임(줄이 빠짐) — 되돌리기는 쥔 바이트를 놓아야 해서 시간 제한(휴대폰 메모리)',
    close: '✕(알림 닫기 — 되돌리기 없이)·다른 알림이 덮으면 그 자리에서 단추를 떼고 시계를 거둠(쥔 바이트를 놓음 — 499차 drop)',
  },
  // 382차: 처음 화면을 켜 둔 채 시간이 흐르면 최근 문서 줄 시각 글이 바뀌는 때에 그 칸 글만 지금 값으로(무엇도 닫지 않음)
  24: { what: '처음 화면 최근 문서 줄 시각 글 고쳐 쓰기(tickRecent)', verdict: '셈 밖', why: '바뀌는 때에 그 줄 시각 글만 지금 값으로 — 닫지 않음' },
  // SKP STL 변환 쪽(convert/tool.ts saveBlob): 표 8과 같은 내려받기 주소 풀기(4초 뒤)
  25: { what: 'SKP STL 변환 쪽 내려받기 주소 풀기', verdict: '셈 밖', why: '화면 글 없음(표 8과 같은 길)' },
  // 480차(WebGL 규격 — 문맥 되돌림에 기한 없음): 잃은 뒤 10초에 한 번 잃음 안내 글을 할 일(새로 고침)로 바꿈
  26: { what: '문맥을 못 되찾은 채 10초 — 잃음 안내를 할 일 글로', verdict: '셈 밖', why: '같은 안내 글만 바꿈(되찾으면 거둠) — 닫지 않음' },
  // 554차: 무늬 그림이 풀리는 동안 치수선을 끊는 토막 색을 다시 고름
  27: { what: '치수선 토막 색 다시 고르기(무늬 그림을 푸는 중)', verdict: '셈 밖', why: '글 뒤 토막의 색만 — 닫지 않음' },
  // 561차: 그림 저장 창을 연 채 카메라를 돌린 뒤
  28: { what: '축척을 고를 수 있는 보기인지 살피기(카메라가 멈춘 뒤)', verdict: '셈 밖', why: '칸을 열거나 막고 까닭 글만 — 닫지 않음' },
  // 565차: 재단 배치를 나눠 셈하기
  29: { what: '재단 배치를 나눠 셈하는 다음 몫', verdict: '셈 밖', why: '화면에 돌려준 뒤 이어서 셈함 — 닫지 않음' },
  // 574차: 엣지로 고른 변을 더한 DXF를 나눠 적기
  // 589차: 조립 그림
  31: { what: '조립 그림과 치수 도면(590차)을 나눠 셈하는 다음 몫', verdict: '셈 밖', why: '화면에 돌려준 뒤 이어서 셈함 — 닫지 않음' },
  32: { what: '카메라가 멈춘 뒤 부품 번호를 다시 놓기', verdict: '셈 밖', why: '가려진 번호를 빼고 보이는 것을 붙임 — 카메라를 돌리면 다시 나오고 같은 번호가 목록에 있음' },
  // 610차
  33: { what: '발주 목록에서 손을 뗀 다음, 누른 단추의 일이 끝나고 미룬 그리기를 하기', verdict: '셈 밖', why: '친 값과 초점이 간 칸이 그대로 남음 — 닫지 않음' },
  34: { what: '발주 목록의 칸을 고친 다음 다시 그리기', verdict: '셈 밖', why: '〃' },
  35: { what: '카메라에서 QR을 읽는 사이의 쉼', verdict: '셈 밖', why: '읽거나 그만둘 때까지 이어서 읽음 — 닫지 않음(619차)' },
  37: { what: '손가락을 뗀 다음 click을 기다리기', verdict: '셈 밖', why: '미룬 그리기를 풀 뿐 — 닫지 않음(619차)' },
  36: { what: '누르는 중에 부른 그리기를 손을 뗀 다음 하기', verdict: '셈 밖', why: '친 값과 초점이 간 칸이 그대로 남음 — 닫지 않음(619차)' },
  30: { what: '판 부품 DXF를 나눠 적는 다음 몫', verdict: '셈 밖', why: '화면에 돌려준 뒤 이어서 적음 — 닫지 않음' },
};

/** src의 시간 함수 부름 — 파일(src 기준) → [수, 표 줄(파일 안 차례)] */
const CALLS: Record<string, [count: number, rows: number[]]> = {
  'app/annotations.ts': [2, [27, 6]],
  'app/app.ts': [6, [24, 23, 2, 3, 4, 20]],
  'app/dimmarks.ts': [1, [7]],
  'app/exporter.ts': [2, [8, 9]],
  'app/flash.ts': [2, [1, 17]],
  'app/infotab.ts': [2, [18, 5]],
  'app/kbd.ts': [1, [10]],
  'app/keypick.ts': [1, [21]],
  'app/measure.ts': [6, [12, 22, 13, 14, 15, 19]],
  'app/nestview.ts': [1, [29]],
  'app/picklist.ts': [1, [11]],
  'app/platesview.ts': [1, [30]],
  'app/apartmesh.ts': [1, [31]],
  'app/apartview.ts': [1, [32]],
  'app/stockview.ts': [2, [34, 33]],
  'app/scan.ts': [1, [35]],
  'app/press.ts': [2, [36, 37]],
  'app/printscale.ts': [1, [28]],
  'app/release.ts': [1, [26]],
  'convert/tool.ts': [1, [25]],
  'worker/textures.ts': [1, [16]],
};

const SRC = resolve(__dirname, '../../src');
const TIMER = /\b(?:setTimeout|setInterval|requestIdleCallback)\(/g;
const ROWS = Array.from({ length: 37 }, (_, i) => i + 1);

describe('246차 감사 표 — 시간으로 닫는 자리(소스 글)', () => {
  it('src의 시간 함수 부름이 모두 표(CALLS)에 들고 그 줄이 판정을 가진다 — 새 자리는 표에 더해야 통과, 애니메이션·전환 끝으로 닫는 길은 없고 CSS 키프레임은 모름 꼴 막대 하나', () => {
    const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => f.split(sep).join('/'));
    expect(files.length).toBeGreaterThan(40);
    const found: Record<string, number> = {};
    const ends: string[] = [];
    for (const f of files) {
      const s = readFileSync(resolve(SRC, f), 'utf8');
      const n = s.match(TIMER)?.length ?? 0;
      if (n) found[f] = n;
      for (const m of s.matchAll(/(['"`])(?:animationend|transitionend)\1/g)) ends.push(`${f}: ${m[0]}`);
    }
    expect(found).toEqual(Object.fromEntries(Object.entries(CALLS).map(([f, [n]]) => [f, n])));
    expect(ends).toEqual([]);
    // 504차: 키프레임은 여는 중 모름 꼴 막대(끝이 없는 되풀이 — 시간으로 닫는 것이 아님) 하나
    expect([...readFileSync(resolve(SRC, 'app/styles.css'), 'utf8').matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1])).toEqual(['bar-slide']);
    // 표 줄: 1~16이 부르는 자리마다 하나씩, 시간으로 닫는 내용(고침·지킴)은 갈래·시간·동작·멈춤·다른 자리·✕/Esc를, 셈 밖은 까닭을 가진다
    expect(Object.keys(TIMED).map(Number)).toEqual(ROWS);
    for (const [f, [n, rows]] of Object.entries(CALLS)) expect(rows, f).toHaveLength(n);
    expect(Object.values(CALLS).flatMap(([, rows]) => rows).sort((a, b) => a - b)).toEqual(ROWS);
    for (const [n, r] of Object.entries(TIMED)) {
      if (r.verdict === '셈 밖') expect(r.why, n).toBeTruthy();
      else expect([r.kind, r.act, r.hold, r.other, r.close].every((t) => !!t) && r.ms! > 0, n).toBe(true);
    }
    // 셈: 시간으로 닫는 내용 2(고친 것 1 — 측정 띠 잠깐 알림, 지킴 1 — 317차 되돌리기 알림: 동작 버튼이 든 것, 올림·초점 동안 멈춤), 셈 밖 21(291차 +3 — 알림을 닫지 않는 다시 붙이기·멈춘 뒤 알리기, 294차 +3 — 키 되풀이가 멈춘 뒤 저장·알림)
    // 382차: 셈 밖 22(+1 — 최근 문서 줄 시각 글 고쳐 쓰기). SKP STL 변환 쪽: 셈 밖 23(+1 — 내려받기 주소 풀기). 480차: 셈 밖 24(+1 — 못 되찾은 잃음 안내를 할 일 글로, 닫지 않음)
    // 499차: 표 23 지킴 → 고침(되돌리기 24시간 — 20 Hour Exception)
    const by = (v: Verdict): number => Object.values(TIMED).filter((r) => r.verdict === v).length;
    // 554차: 셈 밖 25(+1 — 치수선 토막 색 다시 고르기)
    // 589차: 셈 밖 30(+2 — 조립 그림을 나눠 셈하기 · 번호 다시 놓기)
    // 574차: 셈 밖 28(+1 — 판 부품 DXF를 나눠 적기)
    // 565차: 셈 밖 27(+1 — 재단 배치를 나눠 셈하기)
    // 561차: 셈 밖 26(+1 — 축척을 고를 수 있는 보기인지 살피기)
    expect([by('고침'), by('지킴'), by('셈 밖')]).toEqual([2, 0, 35]);
  });

  it('앱: 잠깐 알림 칸에는 버튼이 없고(읽기만) 부르는 곳 둘은 기본 1.6초, 동작 버튼이 든 알림 상자(✕·다시 시도)·새 판 띠(새로 고침)에는 시간 닫힘이 없다 — app.ts 타이머 셋은 표 2·3·4', () => {
    const app = readFileSync(resolve(SRC, 'app/app.ts'), 'utf8');
    expect(app).toMatch(/const measureFlash = h\('div', \{ class: 'measure-flash', role: 'status', hidden: true \}\);/);
    expect(app).not.toMatch(/measureFlash\.(?:append|prepend|replaceChildren|innerHTML)/);
    expect(app).toMatch(/private flashMeasure\(text: string, ms = 1600, kind: string \| null = null\): void \{/);
    expect(app).toMatch(/this\.flashMeasure\(t\.guideMode \? '[^'\n]*' : '[^'\n]*'\);/);
    expect(app).toMatch(/if \(barShown\(this\.els\.measureBar, this\.bandQuery\)\) this\.flashMeasure\(t\);/);
    expect(app.match(/this\.flashMeasure\(/g)).toHaveLength(2);
    // 셋(CALLS의 3)이 이 자리들뿐이라 다시 시도 알림 상자·새 판 띠를 시간으로 닫는 길은 없다.
    // 317차(표 23): 알림 상자 안 누를 것을 시간으로 떼는 것은 최근 문서 되돌리기 단추 하나(알림은 닫지 않음) — 1초마다 세고 올림·초점 동안은 처음 10초로 되돌린다.
    // 335차(WCAG 2.2.6 감사): 탭이 숨은 동안도 처음 10초로(돌아오기 전에 되돌리기가 모르게 떨어졌다 — 측정 띠 잠깐 알림 286차와 같은 멈춤, tests/app/expiry335가 동작으로 봄)
    // 499차(표 23 고침): 1초 셈·멈춤 → 24시간 한 번(RECENT_UNDO_MS), 닫히거나 덮이면 drop이 떼고 거둠
    expect(app).toMatch(/const t = setTimeout\(\(\) => b\.remove\(\), RECENT_UNDO_MS\);\n\s*this\.notice!\.drop = \(\) => \(clearTimeout\(t\), b\.remove\(\)\);/);
    expect(app).not.toContain("box.matches(':hover,:focus-within')");
    expect(app).toContain('await new Promise<void>((r) => (document.hidden ? r() : requestAnimationFrame(() => setTimeout(r, 0))));');
    expect(app).toMatch(/this\.historyTimer = window\.setTimeout\(\(\) => \{\n\s*if \(this\.history\.settle\(performance\.now\(\)\)\) this\.refreshToolbar\(\);\n\s*\}, HISTORY_SETTLE_MS \+ 30\);/);
    expect(app).toContain('this.slideTimer = window.setTimeout(() => this.slideNext(), slideDurationMs(d.pages[next]!, seconds));');
  });
});

// ───────────────────────── 고친 것: 측정 띠 잠깐 알림의 키보드 초점 ─────────────────────────

describe('246차: 측정 띠 잠깐 알림 — 키보드로 띄우면 그 버튼에 초점이 남은 동안 남고, 떠나면 처음 1.6초(실패 글은 다른 곳에 남지 않음)', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  /** 측정 띠 흉내: 버튼 둘(복사·안내 두기)과 잠깐 알림(app.ts 띠 안 차례 — 알림 칸에는 버튼이 없음) */
  const band = (): { copy: HTMLButtonElement; guide: HTMLButtonElement; el: HTMLElement; n: FlashNote } => {
    const bar = document.createElement('div');
    bar.setAttribute('role', 'group');
    const copy = document.createElement('button');
    const guide = document.createElement('button');
    const el = document.createElement('div');
    el.setAttribute('role', 'status');
    el.hidden = true;
    bar.append(copy, guide, el);
    document.body.append(bar);
    return { copy, guide, el, n: new FlashNote(el) };
  };

  it('키보드 초점이 띄운 버튼에 남은 동안은 1.6초가 지나도 남고(같은 버튼을 거듭 눌러 바뀐 알림도), 다른 칸으로 떠나면 처음부터 1.6초', () => {
    vi.useFakeTimers();
    const { copy, guide, el, n } = band();
    copy.focus();
    // jsdom은 초점 든 칸을 :focus-visible로 본다(키보드 초점 흉내 — 브라우저는 마우스·손가락으로 누른 버튼을 넣지 않음)
    expect(copy.matches(':focus-visible')).toBe(true);
    n.show('복사하지 못했습니다');
    vi.advanceTimersByTime(5000);
    // 고치기 전에는 1.6초 뒤 사라졌다(다시 볼 곳이 없는 오류 글)
    expect([el.hidden, el.textContent]).toEqual([false, '복사하지 못했습니다']);
    n.show('복사했습니다');
    vi.advanceTimersByTime(5000);
    expect([el.hidden, el.textContent]).toEqual([false, '복사했습니다']);
    // 다른 버튼으로 떠나면 처음부터 다시 1.6초(새 버튼이 띄운 것이 아니라 멈추지 않음)
    guide.focus();
    vi.advanceTimersByTime(1500);
    expect(el.hidden).toBe(false);
    vi.advanceTimersByTime(100);
    expect(el.hidden).toBe(true);
  });

  it('띄운 버튼이 문서에서 빠지면(떠남이 오지 않을 수 있음) 다음 때에 거두고, 올림과 함께면 둘 다 걷혀야 시간을 잰다', () => {
    vi.useFakeTimers();
    const { copy, guide, el, n } = band();
    copy.focus();
    n.show('복사했습니다');
    vi.advanceTimersByTime(3000);
    expect(el.hidden).toBe(false);
    copy.remove();
    vi.advanceTimersByTime(1600);
    expect(el.hidden).toBe(true);
    // 올림 + 초점: 포인터가 떠나도 초점이 남으면 남고, 초점이 떠나도 포인터가 위에 있으면 남는다
    guide.focus();
    n.show('안내 두기 켬: 누르면 안내점·안내선을 둡니다');
    el.dispatchEvent(new Event('pointerenter'));
    vi.advanceTimersByTime(5000);
    el.dispatchEvent(new Event('pointerleave'));
    vi.advanceTimersByTime(5000);
    expect(el.hidden).toBe(false);
    el.dispatchEvent(new Event('pointerenter'));
    guide.blur();
    vi.advanceTimersByTime(5000);
    expect(el.hidden).toBe(false);
    el.dispatchEvent(new Event('pointerleave'));
    vi.advanceTimersByTime(1599);
    expect(el.hidden).toBe(false);
    vi.advanceTimersByTime(1);
    expect(el.hidden).toBe(true);
  });

  it('마우스·손가락으로 누른 버튼의 초점(:focus-visible 아님)·선택자를 모르는 브라우저·버튼 밖 초점(3D 보기)·초점 없음은 지금처럼 1.6초 — 보통 화면 그대로', () => {
    vi.useFakeTimers();
    const { copy, el, n } = band();
    const hides = (): boolean => {
      n.show('복사했습니다');
      vi.advanceTimersByTime(1599);
      const shown = !el.hidden;
      vi.advanceTimersByTime(1);
      return shown && el.hidden === true;
    };
    /** 그 버튼의 선택자 맞춤을 바꾼다(브라우저의 마우스 초점·옛 브라우저 흉내) */
    const matchesBy = (b: Element, f: (s: string) => boolean): void => void Object.defineProperty(b, 'matches', { value: f, configurable: true });
    copy.focus();
    matchesBy(copy, (s) => s !== ':focus-visible' && Element.prototype.matches.call(copy, s));
    expect(hides()).toBe(true);
    matchesBy(copy, () => {
      throw new SyntaxError(':focus-visible');
    });
    expect(hides()).toBe(true);
    const canvas = document.createElement('canvas');
    canvas.tabIndex = 0;
    document.body.append(canvas);
    canvas.focus();
    expect(canvas.matches(':focus-visible')).toBe(true);
    expect(hides()).toBe(true);
    canvas.blur();
    expect(hides()).toBe(true);
  });
});
