/**
 * 338차 (B): 빌드 재현성 감사(NC 324차와 같은 주제). check:seo는 「unchanged application fingerprint」로 앱 지문을 기록(site/content-history.json)과 견준다 —
 * 지문(opencad-site-kit seo/app-fingerprint·content-dates) = dist/index.html의 제목·대표 주소·검색 정보(meta)·구조화 자료(dateModified·datePublished 뺌)·main 나무(글·속성)·
 * main 그림과 공유 그림(og:image)의 sha256 + dist/assets의 js·mjs·css(이름 정렬)·sha256. 소스 맵·sw.js·언어 쪽·사이트맵·앱 정보는 빠진다.
 * 같은 커밋을 두 번 빌드해 지문이 달라지면 수정일 검사가 헛실패하거나, 앱이 그대로인데 수정일을 바꿔야 한다. 338차 두 빌드 견주기: dist 파일 다른 것 0(.runtime/r338/repro-table.md).
 * 재발 막기(정적 셈 — 빌드를 돌리지 않음): 빌드에 드는 앱 쪽 글(vite.config.ts·tools/site.mjs·tools/sw-template.js·index.html·package.json·src의 import.meta.env)에
 * 빌드 때마다 달라지는 값(시각·임의 값·절대 경로·머신 이름·환경 변수·빌드 때 넣는 상수)이 새로 들면 실패한다.
 * 서비스 워커 본문의 Date.now 둘은 실행 때 부르는 코드 글(공유 받은 파일 열쇠·시각 — receiveShare)이라 셈으로 고정한다.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..');
const read = (f: string): string => readFileSync(join(ROOT, f), 'utf8');

/** 빌드 때마다 달라질 수 있는 값의 꼴 */
const UNSTABLE: [what: string, re: RegExp][] = [
  ['시각(Date.now)', /\bDate\.now\s*\(/g],
  ['시각(new Date)', /\bnew Date\b/g],
  ['시각(performance.now)', /\bperformance\.now\s*\(/g],
  ['임의 값', /\bMath\.random\s*\(|\brandomUUID\s*\(|\brandomBytes\s*\(|\bgetRandomValues\s*\(/g],
  ['작업 폴더', /\bprocess\.cwd\s*\(/g],
  ['머신 이름', /\bhostname\s*\(\s*\)|\buserInfo\s*\(/g],
  ['환경 변수', /\bprocess\.env\b/g],
  ['절대 경로', /\/Users\/|\/home\/[a-z]|\/private\/tmp|\b[A-Z]:\\\\/g],
  ['빌드 때 넣는 상수', /\bdefine\s*:/g],
  ['빌드 환경 자리', /%[A-Z][A-Z_]+%/g],
];
const hits = (text: string): string[] => UNSTABLE.flatMap(([what, re]) => [...text.matchAll(re)].map((m) => `${what} 「${m[0]}」`));

describe('338차 (B) 빌드 재현성 — 빌드에 드는 앱 쪽 글에 빌드마다 달라지는 값이 없다', () => {
  it('vite.config.ts·tools/site.mjs·index.html·package.json 0 · sw-template.js는 실행 때 Date.now 둘만 · src의 import.meta.env는 PROD 하나', () => {
    const want: Record<string, string[]> = {
      'vite.config.ts': [],
      'tools/site.mjs': [],
      'index.html': [],
      'package.json': [],
      'tools/sw-template.js': ['시각(Date.now) 「Date.now(」', '시각(Date.now) 「Date.now(」'],
    };
    expect(Object.fromEntries(Object.keys(want).map((f) => [f, hits(read(f))]))).toEqual(want);
    // 워커 본문의 Date.now는 공유 받기(receiveShare) 안뿐 — 빌드가 채우는 자리는 '__VERSION__'(미리 담는 파일 주소·내용 지문)·__PRECACHE__(주소 목록) 하나씩
    const sw = read('tools/sw-template.js');
    expect(sw.slice(sw.indexOf('async function receiveShare(')).match(/\bDate\.now\s*\(/g)?.length).toBe(2);
    expect([sw.split("'__VERSION__'").length - 1, sw.split('__PRECACHE__').length - 1]).toEqual([1, 1]);
    // src: 빌드 방식에 따라 바뀌는 값은 import.meta.env.PROD 하나(main.ts 서비스 워커 등록 — 배포 빌드마다 같은 값)
    const env: string[] = [];
    for (const f of (readdirSync(join(ROOT, 'src'), { recursive: true }) as string[]).filter((x) => /\.(ts|mts|js|mjs)$/.test(x)))
      for (const m of read(join('src', f)).matchAll(/import\.meta\.env(?:\.(\w+))?/g)) env.push(`${f.split(sep).join('/')} ${m[1] ?? '(통째)'}`);
    expect(env).toEqual(['app/main.ts PROD']);
  });
});
