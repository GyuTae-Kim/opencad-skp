import { siteLocalization } from 'opencad-site-kit/i18n/localization-plugin';
import { siteInputs, siteMetadata } from 'opencad-site-kit/seo/site-plugin';
import { serviceWorker } from 'opencad-site-kit/pwa/sw-plugin';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { readFileSync } from 'node:fs';
import { localWorkers } from './tests/local-workers';
import { WeightedSequencer } from './tests/weighted-sequencer';
import { offline, site } from './tools/site.mjs';

/**
 * 앱(index.html → src/app/main.ts)과 앱 안 도구 쪽(skp-stl-converter/index.html → src/convert/main.ts) 빌드·개발 서버와 시험 설정을 함께 둔다.
 * base './': GitHub Pages 프로젝트 사이트(https://gyutae-kim.github.io/opencad-skp/)처럼 하위 경로에서도 돌게 상대 경로로 낸다.
 * 언어 페이지·검색 정보·언어별 앱 정보와 빌드 끝의 오프라인 서비스 워커(dist/sw.js)는 공용 도구(opencad-site-kit)가 tools/site.mjs 설정으로 만든다.
 */
/** 시작 페이지 안내(site/start-guide.html)를 index.html의 <!-- start-guide --> 자리에 넣는다 — 번역(post)보다 먼저라 언어 쪽도 사전으로 옮긴다 */
const startGuide = (): Plugin => ({
  name: 'opencad-skp-start-guide',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => html.replace('<!-- start-guide -->', () => readFileSync(new URL('./site/start-guide.html', import.meta.url), 'utf8').trim()),
  },
});

export default defineConfig({
  base: './',
  plugins: [startGuide(), siteLocalization(site), siteMetadata(site), serviceWorker(offline)],
  build: {
    target: 'es2022',
    sourcemap: true,
    // 입구: 앱 뿌리(index)와 도구 쪽(tools/site.mjs의 pages — SKP STL 변환 skp-stl-converter/index.html). 검색 정보·언어 쪽은 공용 사이트 도구가 쪽마다 만든다
    rollupOptions: { input: siteInputs(site) },
  },
  worker: {
    format: 'es',
  },
  // 워커만 쓰는 earcut을 처음부터 미리 묶어, 첫 해석 때 개발 서버가 페이지를 다시 읽지 않게 한다
  optimizeDeps: {
    include: ['earcut'],
  },
  server: {
    // .runtime/(확인용 표본·임시 파일)이 바뀌어도 페이지를 다시 읽지 않는다
    watch: { ignored: ['**/.runtime/**'] },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    // 284차(공용 규칙 19번 — NC 266차 꼴): jsdom 시험 파일이 건 시계를 파일 끝에 비우고 그 뒤 울림은 부르지 않는다(환경을 닫은 뒤 울린 앱 시계의
    // `document is not defined`가 「Unhandled Errors」로 실행을 실패시키지 않게 — 파일 끝 차례가 다른 main 배포에서만 드러나던 꼴). 18번 시계 장부·가짜 시계는 그 위에 얹힌다
    // 570차: 아무 일 없이 오래 기다리는 시험을 알리고 막는다(tests/idle-wait.ts)
    setupFiles: ['./tests/compile-cache.ts', './tests/soon-timers.ts', './tests/file-end-timers.ts', './tests/fast-frames.ts', './tests/idle-wait.ts', './tests/fast-dom.ts'],
    testTimeout: 120_000,
    // 638차: 준비 단계(beforeAll)도 시험과 같은 만큼. 기본 10초는 느린 CI에서 앱을 띄우는 준비에 모자랐다(STEP 624차)
    hookTimeout: 120_000,
    // 568차: CI가 아니면 일꾼 하나만(tests/local-workers.ts)
    ...localWorkers,
    // CI 8차: --shard 조각을 파일 무게(tests/shard-weights.json)로 고르게 나눈다(tests/weighted-sequencer.ts)
    sequence: { sequencer: WeightedSequencer },
  },
});
