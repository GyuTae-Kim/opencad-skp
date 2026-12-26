/**
 * 352차 (B): 시험 중 바깥 망 요청 감사(NC 338·STEP 349·DWG 460차와 같은 주제 — topic-nc338 (B)).
 * 시험이 실제 바깥 망(fetch·XHR·소켓·script src·글꼴·이미지·서비스 워커 등록·sendBeacon·방문 통계)을 부르면 CI에서 느리거나 망 탓으로 흔들린다.
 * 셈(.runtime/r352/network-table.md): tests/ 주소 글 파일 28 — 모두 시험 안 글(예약 이름 x·*.test·*.example·example.com, 글로만 견주는 공개 주소 넷),
 * fetch 대역 11, 실제 바깥 부름 0(의심 파일 여덟을 소켓 잇기·이름 풀기·fetch·http(s) 셈 도구로 돌림 — 일꾼 여덟 0, vitest 본 프로세스 localhost 이름 풀기 2).
 * 앱이 시험 중 부를 수 있는 길: 주소로 열기 fetch(같은 출처만 — 그 길을 부르는 시험은 대역), 방문 통계(main.ts만 켬 — https·사이트 호스트에서만 스크립트를
 * 붙임, jsdom은 localhost), 서비스 워커 등록(main.ts — jsdom에 serviceWorker 없음), jsdom 자원 받기 없음(vitest 기본 resources 없음). 최근 실패 실행 6 — 망 탓 0.
 * 지키는 것(재발 막기 — 판정 글이 주소 글로 셈되지 않게 주소 꼴은 정규식 조각으로만):
 * ① tests/의 주소 호스트는 예약 이름이거나 표(PUBLIC_TEXT)의 공개 주소 — 새 공개 호스트·새 파일은 표에 더해야 통과(그 줄이 부르지 않는 글인지 보게)
 * ② 공개 주소가 든 줄에 망 부르기 꼴(fetch·Request·XHR·sendBeacon·http(s) get·request·WebSocket·EventSource·import()) 0
 * ③ Node 망 모듈(http·https·net·tls·dgram·dns·undici)을 가져오는 시험 0, jsdom 자원 받기를 켜는 꼴(ResourceLoader·resources usable) 0, vite.config 시험 절 environmentOptions 0
 * ④ 시험 코드가 fetch를 부르거나 앱의 주소로 열기(a.openUrl·app.openUrl)를 부르는 파일은 fetch 대역도 둔다
 * 셈 밖: 바깥 fetch를 공용 설정(setupFiles)에서 막는 꼴은 득실 표만(사용자 결정 거리 — NC 338차).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..');
const SELF = 'tests/network352.test.ts';
const files = (readdirSync(join(ROOT, 'tests'), { recursive: true }) as string[])
  .filter((f) => /\.(ts|mjs|js)$/.test(f))
  .map((f) => relative(ROOT, join(ROOT, 'tests', f)).split('\\').join('/'))
  .filter((f) => f !== SELF)
  .sort();
const src = Object.fromEntries(files.map((f) => [f, readFileSync(join(ROOT, f), 'utf8')]));
const code = (l: string): boolean => !/^\s*(\/\/|\*|\/\*)/.test(l);

/** 주소 글의 호스트(스킴 뒤 — 경로·물음·조각·따옴표 앞까지) */
const URL_RE = /https?:\/\/([^\s'"`)\]}>\\/?#]+)/g;
/** 예약 이름(RFC 2606·6761 — 실제로 풀리지 않는 이름)·틀 자리·이 기계 */
const reserved = (host: string): boolean =>
  host === 'x' || host === 'localhost' || host.startsWith('127.0.0.1') || host.startsWith('[::1') || host.includes('${') || /\.(test|example|invalid|localhost)(:\d+)?$/.test(host) || /^example\.(com|org|net)$/.test(host);
/** 글로만 쓰는 공개 주소(링크 href·xmlns·사이트 주소 견주기) → 쓰는 파일 */
const PUBLIC_TEXT: Record<string, string[]> = {
  'github.com': ['tests/app/offline313.test.ts', 'tests/app/openurl.test.ts', 'tests/app/wcag22new280.test.ts'],
  // 유입 ⑤: 위챗 띠의 안내 쪽 링크 주소 견주기(글로만)
  'gyutae-kim.github.io': ['tests/app/input.test.ts', 'tests/app/openlink304.test.ts', 'tests/app/wcag22new280.test.ts', 'tests/app/wechat.test.ts', 'tests/i18n.test.ts'],
  // 유입 ④-1: GitHub 파일 쪽 주소를 원본 파일 주소로 바꾸는 규칙 견주기(글로만 — 받기는 가짜 fetch)
  'raw.githubusercontent.com': ['tests/app/openurl.test.ts'],
  'sketchup.google.com': ['tests/matattrs.test.ts'],
  'www.w3.org': ['tests/app/dimmarks.test.ts', 'tests/app/printscale561.test.ts'],
};
const CALL = /(^|[^\w.])fetch\(|new Request\(|XMLHttpRequest|sendBeacon\(|\bhttps?\.(get|request)\(|new WebSocket\(|new EventSource\(|\bimport\(/;
const STUB = /stubGlobal\(\s*['"]fetch['"]|(globalThis|window)\.fetch\s*=|spyOn\(\s*(globalThis|window),\s*['"]fetch['"]|defineProperty\(\s*globalThis,\s*['"]fetch['"]/;

describe('352차 (B) 시험 중 바깥 망 요청 0', () => {
  it('① 주소 호스트는 예약 이름이거나 공개 주소 표의 그 파일 · ② 공개 주소가 든 줄에 망 부르기 꼴 0', () => {
    const bad: string[] = [];
    const pub: Record<string, Set<string>> = {};
    let withUrl = 0;
    for (const f of files) {
      let any = false;
      src[f]!.split('\n').forEach((l, i) => {
        for (const m of l.matchAll(URL_RE)) {
          any = true;
          const host = m[1]!.toLowerCase();
          if (reserved(host)) continue;
          (pub[host] ??= new Set()).add(f);
          if (!PUBLIC_TEXT[host]?.includes(f)) bad.push(`① ${f}:${i + 1} 표에 없는 공개 호스트 ${host}`);
          if (code(l) && CALL.test(l)) bad.push(`② ${f}:${i + 1} 공개 주소 줄에 망 부르기 꼴: ${l.trim().slice(0, 120)}`);
        }
      });
      if (any) withUrl++;
    }
    // 표에 남은 쓰지 않는 줄도 지운다(셈이 비지 않게)
    for (const [host, fs] of Object.entries(PUBLIC_TEXT)) for (const f of fs) if (!pub[host]?.has(f)) bad.push(`① 표의 ${host} — ${f}에 그 주소 없음(표에서 지움)`);
    expect(bad, bad.join('\n')).toEqual([]);
    // 셈(352차): 주소 글이 든 시험 파일 28 — 늘면 새 파일이 시험 안 글인지 보고 이 수를 고친다(유입 ④-1 openurl +1 → 29, ⑤ wechat +1 → 30,
    // 474차 openurllang474 +1 → 31 — 시작 주소 물음 글의 예약 이름(files.example)·앱 쪽 경로뿐, 받지 않는 주소라 부르지 않음,
    // 484차 sourcelink484 +1 → 32 — 받기 실패 알림 「원래 주소 열기」의 예약 이름(files.example) 주소, 가짜 fetch가 TypeError로 거절해 부르지 않음)
    // 485차 launchurl485 +1 → 33 — 열린 설치 앱에 링크로 온 다른 사이트 ?open= 주소의 예약 이름(files.example — 받지 않고 갈래만 셈)
    // 486차 swlife486 +1 → 34 — 서비스 워커 범위의 예약 이름(x.test — swupdate303 꼴, 워커의 fetch는 가짜 망이라 부르지 않음)
    // 524차 openpaths523 +1 → 35 — 공유 받기 서비스 워커 범위·설치 앱 시작 주소의 예약 이름(x.test — twotabs288 꼴, 워커의 fetch는 가짜 망이라 부르지 않음)
    // 558차 partscsv558 +1 → 36 — 정의 이름이 수식(HYPERLINK) 꼴인 글의 예약 이름(a.test), 부르지 않음
    // 561차 printscale561 +1 → 37 — 덧그림 SVG 요소를 만드는 이름공간 글(www.w3.org), 부르지 않음
    // 619차 qr619 · shopview601 +2 → 39 — 이 앱의 이름표가 아닌 QR의 글의 예약 이름(a.test), 부르지 않음
    expect(withUrl).toBe(39);
  });

  it('③ Node 망 모듈·jsdom 자원 받기 0, vite.config 시험 절 environmentOptions 0 · ④ fetch·주소로 열기를 부르는 시험은 fetch 대역', () => {
    const bad: string[] = [];
    const NET_IMPORT = /from ['"](node:)?(http|https|net|tls|dgram|dns|undici)['"]|require\(['"](node:)?(http|https|net|tls|dgram|dns|undici)['"]\)/;
    const stubs: string[] = [];
    for (const f of files) {
      const s = src[f]!;
      const lines = s.split('\n');
      lines.forEach((l, i) => {
        if (NET_IMPORT.test(l)) bad.push(`③ ${f}:${i + 1} Node 망 모듈: ${l.trim()}`);
        if (code(l) && /ResourceLoader|resources:\s*['"]usable['"]/.test(l)) bad.push(`③ ${f}:${i + 1} jsdom 자원 받기: ${l.trim()}`);
      });
      if (STUB.test(s)) stubs.push(f);
      // 따옴표·정규식 안 글(「'fetch(u…'」)은 부르는 줄이 아니다 — 앞 글자가 글자·점·따옴표·사선이 아닌 fetch( 만
      const calls = lines.filter((l) => code(l) && (/(^|[^\w.'"`/])fetch\(/.test(l) || /\b(a|app)\.openUrl\(/.test(l)));
      if (calls.length && !STUB.test(s)) bad.push(`④ ${f}: fetch·주소로 열기를 부르는데 fetch 대역 없음 — ${calls[0]!.trim().slice(0, 100)}`);
    }
    const vite = readFileSync(join(ROOT, 'vite.config.ts'), 'utf8');
    if (/environmentOptions|resources:/.test(vite)) bad.push('③ vite.config: 시험 절에 jsdom 자원 설정');
    expect(bad, bad.join('\n')).toEqual([]);
    // 셈(352차): fetch 대역을 둔 시험 파일 11 → 353차 12(progress353 — 주소로 열기 진행: 받기를 쥐었다 푸는 가짜 fetch)
    // → 355차 13(response355 — 주소로 열기 응답: 진짜 Response를 돌려주는 가짜 fetch)
    // → 359차 14(rawerror359 — 오류 글: 값을 던지거나 몸을 읽다 끊기는 가짜 fetch)
    // → 376차 15(reconnect376 — 연결이 돌아옴: 끊긴 동안 거절하고 이어지면 404를 돌려주는 가짜 fetch)
    // → 유입 ④-1 16(openurl — 파일 주소로 열기: 다른 사이트 받기 실패·http로 넘김을 돌려주는 가짜 fetch)
    // → 474차 17(openurllang474 — 받지 않는 주소의 까닭 알림 언어: 받기를 모두 실패로 돌리고 부른 수가 0인지 보는 가짜 fetch)
    // → 483차 18(openaddr483 — 다른 파일을 연 뒤 주소의 ?open: 예제 바이트·503을 돌려주는 가짜 fetch)
    // → 484차 20(sampleaddr484 — 다른 파일을 연 뒤 주소의 ?sample: 예제 바이트·503을 돌려주는 가짜 fetch · sourcelink484 — 받기 실패 알림의 새 창 예고: TypeError로 거절하는 가짜 fetch)
    // → 485차 21(urlopen485 — 주소로 연 파일의 최근 문서·바이트 진행: 머리·몸 조각을 정해 돌려주는 가짜 fetch)
    // → 503차 22(busyregion503 — 여는 동안 영역의 aria-busy: 끊을 때까지 받는 중이거나 TypeError로 거절하는 가짜 fetch)
    // → 523차 23(openpaths523 — 같은 파일을 여는 다섯 길: ?open= 주소로 열기에 파일 바이트를 돌려주는 가짜 fetch)
    expect(stubs).toHaveLength(23);
  });
});
