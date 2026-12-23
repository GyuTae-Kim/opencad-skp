// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FlashNote, barShown, noticeFree, sayLive } from '../../src/app/flash';

describe('측정 띠 알림', () => {
  afterEach(() => vi.useRealTimers());

  it('잠깐 보이고 사라지며, 새 알림은 앞 알림의 시간을 바꾼다', () => {
    vi.useFakeTimers();
    const el = document.createElement('div');
    el.hidden = true;
    const n = new FlashNote(el);
    n.show('복사했습니다');
    expect(el.hidden).toBe(false);
    expect(el.textContent).toBe('복사했습니다');
    vi.advanceTimersByTime(1000);
    n.show('잠글 방향이 없습니다', 3200, 'no-lock');
    vi.advanceTimersByTime(1000);
    // 앞 알림의 1.6초가 지났어도 새 알림은 그대로
    expect(el.hidden).toBe(false);
    expect(el.textContent).toBe('잠글 방향이 없습니다');
    vi.advanceTimersByTime(2300);
    expect(el.hidden).toBe(true);
  });

  it('종류를 붙인 알림만 그 종류로 거둔다(잠근 뒤 잠글 방향이 없다는 알림이 남지 않게)', () => {
    vi.useFakeTimers();
    const el = document.createElement('div');
    const n = new FlashNote(el);
    n.show('잠글 방향이 없습니다', 3200, 'no-lock');
    n.drop('other');
    expect(el.hidden).toBe(false);
    n.drop('no-lock');
    expect(el.hidden).toBe(true);
    // 거둔 뒤 남은 시간에 다시 띄운 알림을 앞 타이머가 지우지 않는다
    n.show('복사했습니다');
    vi.advanceTimersByTime(1500);
    expect(el.hidden).toBe(false);
    // 종류 없는 알림(복사)은 잠금으로 거두지 않는다
    n.drop('no-lock');
    expect(el.hidden).toBe(false);
    vi.advanceTimersByTime(200);
    expect(el.hidden).toBe(true);
  });
});

describe('166차: 잠깐 알림 위에 마우스·펜을 올린 동안은 사라지지 않는다(WCAG 2.2.1 연장 — 측정 띠 화면의 복사 결과는 다시 볼 곳이 없음)', () => {
  afterEach(() => vi.useRealTimers());

  it('올린 동안 멈추고 떠나면 그 시간을 처음부터 다시 재며, 올린 채 바뀐 알림도 떠날 때까지 남는다', () => {
    vi.useFakeTimers();
    const el = document.createElement('div');
    el.hidden = true;
    const n = new FlashNote(el);
    n.show('복사했습니다');
    vi.advanceTimersByTime(1000);
    el.dispatchEvent(new Event('pointerenter'));
    // 1.6초가 한참 지나도 올린 동안은 남는다(고치기 전에는 0.6초 뒤 사라졌다)
    vi.advanceTimersByTime(5000);
    expect(el.hidden).toBe(false);
    // 올린 채 새 알림으로 바뀌어도 남는다
    n.show('복사하지 못했습니다');
    vi.advanceTimersByTime(5000);
    expect(el.hidden).toBe(false);
    expect(el.textContent).toBe('복사하지 못했습니다');
    // 떠나면 처음부터 다시 1.6초
    el.dispatchEvent(new Event('pointerleave'));
    vi.advanceTimersByTime(1500);
    expect(el.hidden).toBe(false);
    vi.advanceTimersByTime(100);
    expect(el.hidden).toBe(true);
    // 떠난 뒤의 알림은 지금처럼 1.6초
    n.show('복사했습니다');
    vi.advanceTimersByTime(1600);
    expect(el.hidden).toBe(true);
  });

  it('올린 채 종류로 거두면 숨고, 다음 알림은 다시 시간을 잰다(숨은 칸에는 떠남이 오지 않을 수 있음)', () => {
    vi.useFakeTimers();
    const el = document.createElement('div');
    const n = new FlashNote(el);
    n.show('잠글 방향이 없습니다', 3200, 'no-lock');
    el.dispatchEvent(new Event('pointerenter'));
    n.drop('no-lock');
    expect(el.hidden).toBe(true);
    n.show('복사했습니다');
    vi.advanceTimersByTime(1600);
    expect(el.hidden).toBe(true);
  });
});

describe('154차: 복사 결과를 알릴 곳(넓은 마우스 화면·측정을 끈 때는 측정 띠가 숨어 있다)', () => {
  /** 앱 bandQuery 흉내(측정 띠를 쓰는 화면 — styles.css .measure-bar와 같은 조건: 좁은 화면·손가락 기기) */
  const band = (matches: boolean): MediaQueryList => ({ matches }) as MediaQueryList;

  it('측정 띠 잠깐 알림은 띠가 켜져 있고 띠를 쓰는 화면일 때만 보인다', () => {
    const bar = document.createElement('div');
    // 좁은 화면·손가락 기기에서 측정 중: 띠가 보인다(지금처럼 띠 잠깐 알림)
    expect(barShown(bar, band(true))).toBe(true);
    // 넓은 마우스 화면: 측정 중이어도 스타일시트가 띠를 늘 숨긴다
    expect(barShown(bar, band(false))).toBe(false);
    // matchMedia가 없는 환경
    expect(barShown(bar, null)).toBe(false);
    // 측정을 끈 때(패널 아래 띠의 복사): 띠째 숨는다 — 어느 화면이든
    bar.hidden = true;
    expect(barShown(bar, band(true))).toBe(false);
    expect(barShown(bar, band(false))).toBe(false);
  });

  it('알림 상자에는 비었거나 안내(info)·앞 복사 결과일 때만 복사 결과를 띄운다 — 떠 있는 해석 경고·오류는 덮어쓰지 않는다', () => {
    const box = document.createElement('div');
    box.hidden = true;
    // 빈 알림 상자
    expect(noticeFree(box, undefined, false)).toBe(true);
    box.hidden = false;
    // 안내(2점 투시·앞 복사 성공 등)는 바꿔 띄운다
    expect(noticeFree(box, 'info', false)).toBe(true);
    // 해석 경고·열기 오류 등은 그대로 둔다(복사 결과는 띄우지 않음 — 고치기 전과 같음). 복사 실패(error)도 같은 규칙
    expect(noticeFree(box, 'warn', false)).toBe(false);
    expect(noticeFree(box, 'error', false)).toBe(false);
    // 앞 복사 실패가 떠 있으면 다음 복사 결과로 바꾼다(지난 「복사하지 못했습니다」가 남지 않게)
    expect(noticeFree(box, 'error', true)).toBe(true);
  });

  it('앱: 복사 결과는 띠가 보이면 띠 잠깐 알림, 아니면 알림 상자(성공 info·실패 error — 그림 저장 실패·2점 투시 안내와 같은 길), 띠 밖에서 부르는 길은 복사뿐 — 떠 있는 경고·오류는 덮어쓰지 않음', () => {
    const app = readFileSync(resolve(__dirname, '../../src/app/app.ts'), 'utf8');
    // 291차: 숨었다 보인 알림 칸 다시 붙이기(sayShown)도 같은 모듈에서
    expect(app).toMatch(/import \{ FlashNote, barShown, noticeFree, sayShown \} from '\.\/flash';/);
    const copy = app.slice(app.indexOf('  copyMeasure(which'), app.indexOf('  clearMeasureLog(): void'));
    expect(copy).toMatch(
      /void copyText\(text\)\.then\(\(ok\) => \{\n\s*const t = ok \? '복사했습니다' : '복사하지 못했습니다';\n(?:\s*\/\/[^\n]*\n)*\s*if \(barShown\(this\.els\.measureBar, this\.bandQuery\)\) this\.flashMeasure\(t\);\n\s*else this\.showNotice\(ok \? 'info' : 'error', t, '', true\);\n\s*\}\);/,
    );
    // 떠 있는 경고·오류를 덮지 않는 판정은 159차부터 알림 상자를 쓰는 한 자리(가벼운 글 light — 아래 159차). 띄운 복사 결과를 따로 쥐지 않는다
    expect(app).not.toMatch(/copyNotice/);
    // 띠 잠깐 알림을 부르는 다른 길은 띠 안 안내 두기 버튼(측정 중에만)뿐 — 띠가 숨으면 누를 수 없다
    expect(app.match(/this\.flashMeasure\(/g)).toHaveLength(2);
    expect(app).toMatch(/measureGuide\.addEventListener\('click', \(\) => \{\n\s*const t = this\.measureTool;\n\s*if \(!t\?\.active\) return;\n\s*t\.setGuideMode\(!t\.guideMode\);\n\s*this\.flashMeasure\(/);
  });
});

describe('159차: 한 칸 알림 상자의 가벼운 글(복사 결과·2점 투시 거절·문맥 잃음·되찾는 중 안내)은 떠 있는 경고·오류를 덮지 않는다', () => {
  it('판정: 비었거나 안내(info)·앞 가벼운 글이면 띄우고, 앞 무거운 경고·오류(해석 경고·열기 오류·문맥 안내의 일부 실패)는 둔다', () => {
    const box = document.createElement('div');
    box.hidden = false;
    // 앞 가벼운 글이 오류여도(복사 실패) 다음 가벼운 글(2점 투시 거절·문맥 잃음 안내·복사 결과)로 바꾼다 — 154차 「자기 앞 글」을 「앞 가벼운 글」로
    expect(noticeFree(box, 'error', true)).toBe(true);
    expect(noticeFree(box, 'info', false)).toBe(true);
    // 해석 경고(warn)·열기 오류(error)·문맥 안내의 일부 실패(warn — 무거운 글)는 그대로 둔다(가벼운 글을 띄우지 않음)
    expect(noticeFree(box, 'warn', false)).toBe(false);
    expect(noticeFree(box, 'error', false)).toBe(false);
  });

  it('앱: 규칙은 showNotice 한 자리 — 가벼운 글은 여덟(561차 다른 탭에서 끝난 견주기 결과 info·복사 결과·2점 투시 거절·문맥 안내 info·292차 안내 기억 못 함 warn·293차 여러 파일 놓기 info·유입 ④-1 링크 복사 결과·508차 꺼진 태그의 분리 info)만 light로 부르고, 문맥 안내는 띄웠을 때만 쥔다(남의 경고를 쥐면 거둘 때 그것을 닫음)', () => {
    const app = readFileSync(resolve(__dirname, '../../src/app/app.ts'), 'utf8');
    const show = app.slice(app.indexOf('  private showNotice('), app.indexOf('  /** 알림 제목·글을 지금 언어로'));
    // light면 154차 판정(비었거나 info거나 앞 가벼운 글)일 때만 띄우고 띄웠는지 돌려준다. 무거운 글은 지금처럼 늘 띄운다.
    // 499차: 실제로 덮을 때(light 거름 뒤)만 앞 알림이 쥔 것을 거둔다(drop — 최근 문서 되돌리기 24시간 시계·바이트)
    expect(show).toMatch(
      /^ {2}private showNotice\(kind: NoticeKind, title: string \| Mixed, text: string \| Mixed, light = false\): boolean \{\n\s*const n = this\.els\.notice;\n\s*if \(light && !noticeFree\(n, this\.notice\?\.kind, !!this\.notice\?\.light\)\) return false;\n\s*\/\/ 499차[^\n]*\n\s*this\.notice\?\.drop\?\.\(\);\n\s*this\.notice = \{ kind, title: [^\n]*, light \};\n/,
    );
    expect(show).toMatch(/n\.hidden = false;\n\s*return true;\n\s*\}\n/);
    expect(app).toMatch(/interface NoticeState \{\n {2}kind: NoticeKind;\n {2}title: Mixed;\n {2}text: Mixed;\n {2}\/\*\*[^\n]*\*\/\n {2}light: boolean;\n {2}\/\*\*[^\n]*\*\/\n {2}drop\?: \(\) => void;\n\}/);
    // 판정을 부르는 곳은 이 한 자리뿐, 복사 결과를 따로 쥐던 것은 없다
    expect(app.match(/noticeFree\(/g)).toHaveLength(1);
    expect(app).not.toMatch(/copyNotice/);
    // 부르는 곳 18 가운데 가벼운 글은 셋 — 나머지(열기 결과·해석 경고·오류, 빈 장면 info도 사용자가 연 파일의 결과)는 넷째 인자 없이 늘 띄운다
    // (228차 +1: 조각·사전을 받지 못한 알림 loadFailed 한 자리 — 무거운 글, 다시 시도 버튼은 띄운 뒤 그 상자에 더한다)
    // (292차 +1: 파일별 안내를 이 브라우저에 기억하지 못함 — 측정 도구가 도구마다 한 번 부르는 가벼운 경고, 떠 있는 경고·오류는 덮지 않고 못 띄우면 다음 실패에 다시)
    // (293차 +1: 여러 파일을 놓으면 연 뒤 「놓은 파일 N개 가운데 "이름"만 열었습니다」 — 가벼운 안내, 떠 있는 해석 경고는 덮지 않는다)
    // (311차 +1: 그릴 것이 모두 숨긴 형상인 모형을 연 뒤 손상 알림이 없으면 워커가 만든 안내(res.empty — 빈 장면 꼴 info) — 사용자가 연 파일의 결과라 무거운 글)
    // (317차 +1: 최근 문서를 지운 뒤 「최근 문서에서 지웠습니다」와 되돌리기 — 사용자가 누른 일의 결과라 무거운 글, light 셈 그대로)
    // (362차 +1: 파일 목록이 빈 끌어 놓기 — 「놓은 것에 파일이 없었습니다 …」 경고, 사용자가 놓은 일의 결과라 무거운 글(공유 받기에 파일이 없을 때처럼), light 셈 그대로)
    // (유입 ④-1 +1: 정보 탭 「링크 복사」 결과 — 측정 결과 복사와 같은 가벼운 글, 떠 있는 경고·오류는 덮지 않는다)
    // (유입 ④-2 +1: 공유용 HTML을 저장하지 못함 — 사용자가 누른 일의 결과라 무거운 글, light 셈 그대로)
    // (508차 +1: 태그가 꺼진 것을 분리해서 보기 — 어느 태그를 켜면 보이는지, 2점 투시 거절과 같은 가벼운 안내)
    // (527차 −1: 「파일이 너무 큽니다」 — 크기로 거절하지 않게 되어 뺌, light 셈 그대로)
    // (558차 +1: 컴포넌트 목록 CSV를 저장하지 못함 — 사용자가 누른 일의 결과라 무거운 글, light 셈 그대로)
    // (559차 +1: 3D 파일을 저장하지 못함 — 사용자가 누른 일의 결과라 무거운 글, light 셈 그대로)
    // (561차 +1: 앞 판과 견주기가 다른 탭이나 닫은 패널에서 끝남 — 끝났다는 안내는 가벼운 글, 견주지 못함은 무거운 글)
    // (563차 +1: 판 부품 찾기가 다른 탭이나 닫은 패널에서 끝남 — 견주기와 같은 꼴)
    expect(app.match(/this\.showNotice\(/g)).toHaveLength(29);
    // (252차: 언어 사전이면 이름 조각의 언어 — 넷째 인자가 언어 코드, WCAG 3.1.2. 313차: 글 칸은 연결이 끊겼으면 그 까닭 — offlineText, 연결됐으면 전처럼 빈 글)
    expect(app).toMatch(/\n {4}this\.showNotice\('error', loadFailText\(name, key === name \? undefined : key\), offlineText\(\)\);\n/);
    expect(app.match(/this\.showNotice\([^\n]*, (?:true|kind === 'info')\)/g)).toHaveLength(9);
    expect(app).toMatch(/this\.showNotice\(ok \? 'info' : 'error', ok \? '링크를 복사했습니다' : '링크를 복사하지 못했습니다', '', true\)/);
    // 526차: 여러 파일 안내는 onlyFirst 한 자리(끌어 놓기·설치 앱·넣은 화면·홈 화면 앱 공유 받기 — light 셈 그대로)
    expect(app).toMatch(/this\.showNotice\('info', mix`놓은 파일 \$\{fmtCount\(n\)\}개 가운데 "\$\{fileText\(name\)\}"만 열었습니다`, '', true\)/);
    expect(app).toMatch(/onSaveFail: \(t\) => this\.showNotice\('warn', t, '', true\),/);
    expect(app).toMatch(/else this\.showNotice\(ok \? 'info' : 'error', t, '', true\);/);
    expect(app).toMatch(/this\.showNotice\('info', '2점 투시로 바꿀 수 없습니다', '[^'\n]*', true\);/);
    expect(app).toMatch(/if \(res\.notice\) this\.showNotice\('warn', res\.notice\.title, res\.notice\.text\);/);
    expect(app).toMatch(/if \(n\) this\.showNotice\(n\.kind, n\.title, n\.text\);/);
    // 문맥 안내: 잃음·되찾는 중(info)은 가벼운 글, 일부 실패(warn)는 무거운 글. 띄우지 못하면 ctxNotice를 바꾸지 않아 hide가 떠 있는 경고를 닫지 않는다
    expect(app).toMatch(
      /show: \(kind, title, text\) => \{\n(?:\s*\/\/[^\n]*\n)*\s*if \(this\.showNotice\(kind, title, text, kind === 'info'\)\) this\.ctxNotice = this\.notice;\n\s*\},\n\s*hide: \(\) => \{\n\s*if \(this\.ctxNotice && this\.notice === this\.ctxNotice\) this\.closeNotice\(\);/,
    );
    expect(app.match(/this\.ctxNotice = this\.notice/g)).toHaveLength(1);
    const rel = readFileSync(resolve(__dirname, '../../src/app/release.ts'), 'utf8');
    // (299차 +1: 잃은 동안 연 새 문서 — 앞 문서를 거두는 setSource(null)에서 잃음 안내를 다시 띄움(앱이 새 문서에서 알림을 닫는다), 가벼운 글 그대로)
    // (480차 +1: 잃은 뒤 10초 안에 못 되찾으면 같은 잃음 안내를 할 일 글(CONTEXT_STUCK_TEXT)로 다시 띄움 — 가벼운 글(info) 그대로, 떠 있는 경고를 덮지 않음)
    expect(rel.match(/this\.ui\.show\(/g)).toHaveLength(6);
    expect(rel.match(/this\.ui\.show\('info', (?:CONTEXT_LOST|RESTORE)_TITLE/g)).toHaveLength(5);
    expect(rel.match(/this\.ui\.show\('warn', RESTORE_FAIL_TITLE/g)).toHaveLength(1);
  });
});

describe('222차: 사용자가 같은 동작을 거듭해 같은 알림이 나오면 그 칸만 한 프레임 비웠다 다시 넣는다(aria-live는 같은 글로 바뀌면 다시 알리지 않음 — WCAG 4.1.3), 앱이 스스로 넣는 같은 글은 그대로', () => {
  /** 다음 프레임 목록(requestAnimationFrame — 시험이 넘긴다, 221차 측정 띠 시험 꼴) */
  const frames = new Map<number, FrameRequestCallback>();
  let ids = 0;
  const flush = (): void => {
    const list = [...frames.values()];
    frames.clear();
    for (const cb of list) cb(0);
  };
  beforeEach(() => {
    frames.clear();
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => (frames.set(++ids, cb), ids));
    vi.stubGlobal('cancelAnimationFrame', (id: number) => void frames.delete(id));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('측정 띠 잠깐 알림: 떠 있는 동안·사라진 뒤 같은 알림(거듭 복사)은 비웠다 다음 프레임에 — 한 프레임 안 거듭은 한 번, 다른 알림은 곧바로(비운 프레임을 거둠)', () => {
    // 프레임은 시험이 넘기고 사라지는 시간만 가짜 시계로
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const el = document.createElement('div');
    el.hidden = true;
    const n = new FlashNote(el);
    n.show('복사했습니다');
    // 처음 알림은 곧바로(앞 글이 없음)
    expect([el.textContent, el.hidden, frames.size]).toEqual(['복사했습니다', false, 0]);
    // 떠 있는 동안 거듭 복사: 같은 글 — 칸은 보인 채 비우고 다음 프레임에 다시(고치기 전에는 글이 그대로라 읽히지 않았다)
    vi.advanceTimersByTime(500);
    n.show('복사했습니다');
    expect([el.textContent, el.hidden, frames.size]).toEqual(['', false, 1]);
    // 한 프레임 안 거듭은 한 번
    n.show('복사했습니다');
    expect([el.textContent, frames.size]).toEqual(['', 1]);
    flush();
    expect([el.textContent, frames.size]).toEqual(['복사했습니다', 0]);
    // 사라지는 시간은 마지막 알림부터 1.6초 그대로
    vi.advanceTimersByTime(1500);
    expect(el.hidden).toBe(false);
    vi.advanceTimersByTime(100);
    expect(el.hidden).toBe(true);
    // 사라진 뒤 같은 알림: 숨은 칸에 같은 글이 남아 있다 — 보이면서 비우고 다음 프레임에
    n.show('복사했습니다');
    expect([el.textContent, el.hidden, frames.size]).toEqual(['', false, 1]);
    // 비운 사이 다른 알림은 곧바로 그 글(앞 프레임은 거둔다 — 덮지 않는다)
    n.show('복사하지 못했습니다');
    expect([el.textContent, frames.size]).toEqual(['복사하지 못했습니다', 0]);
    flush();
    expect(el.textContent).toBe('복사하지 못했습니다');
    // 다른 글(안내 두기 켬·끔은 번갈아 다른 글)은 곧바로
    n.show('안내 두기 켬: 누르면 안내점·안내선을 둡니다');
    expect([el.textContent, frames.size]).toEqual(['안내 두기 켬: 누르면 안내점·안내선을 둡니다', 0]);
  });

  it('도움 함수 sayLive: 사용자 거듭(again)만 같은 글을 다시 넣고, 앱이 스스로 넣는 같은 글은 그대로 — 번역층이 옮긴 칸도 넣은 원문으로 견주고, 비운 사이 앱이 비우면 다시 넣지 않는다', () => {
    const el = document.createElement('div');
    sayLive(el, '찍을 점이 없습니다');
    // 앱이 스스로 같은 글(다시 그리기 등)은 그대로 — 비우지 않아 다시 알리지 않는다
    sayLive(el, '찍을 점이 없습니다');
    expect([el.textContent, frames.size]).toEqual(['찍을 점이 없습니다', 0]);
    // 번역층이 칸 글을 옮겨도(칸 글이 원문과 달라도) 넣은 원문으로 견준다
    el.textContent = 'No point to place';
    sayLive(el, '찍을 점이 없습니다', true);
    expect([el.textContent, frames.size]).toEqual(['', 1]);
    // 비운 사이 앱이 비우면(언어 바꿈) 그 프레임을 거두어 앞 글을 다시 넣지 않는다
    sayLive(el, '');
    expect(frames.size).toBe(0);
    flush();
    expect(el.textContent).toBe('');
    // 빈 칸 뒤 같은 글은 곧바로(앞 글과 다름)
    sayLive(el, '찍을 점이 없습니다', true);
    expect([el.textContent, frames.size]).toEqual(['찍을 점이 없습니다', 0]);
    // 빈 글은 거듭이어도 그대로 비운다(알리지 않는다)
    sayLive(el, '', true);
    sayLive(el, '', true);
    expect([el.textContent, frames.size]).toEqual(['', 0]);
    // 프레임이 없는 곳(requestAnimationFrame 없음)은 그대로 넣는다
    sayLive(el, '찍을 점이 없습니다', true);
    vi.stubGlobal('requestAnimationFrame', undefined);
    sayLive(el, '찍을 점이 없습니다', true);
    expect([el.textContent, frames.size]).toEqual(['찍을 점이 없습니다', 0]);
  });
});
