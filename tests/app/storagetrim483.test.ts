/**
 * 483차 가드: 292차가 「사용자 결정 거리」로 둔 지우는 길 둘이 근거와 같음을 굳힌다(앱 코드 0).
 * (1) 최근 문서 상한 8 — SketchUp File 메뉴 최근 파일도 8개(SketchUp 포럼 「only 8 files are saved in the registry」), 넘치면 가장 오래 쓰지 않은 것부터 지운다.
 * (2) 안내 저장이 저장 공간 가득(QuotaExceededError)으로 막히면 지금 파일은 남기고 다른 파일 가운데 오래 쓰지 않은 절반을 버려 한 번 더 —
 *     MDN 「Storage quotas and eviction criteria」: 넘침은 try…catch로 다루고, 버릴 때는 브라우저도 가장 오래 쓰지 않은 것부터(LRU).
 */
import { describe, expect, it } from 'vitest';
import { RECENT_MAX, overflowIds, type RecentEntry } from '../../src/app/recent';
import { readGuideFiles, saveGuides, GUIDE_STORE_KEY, type GuideStorage } from '../../src/app/guidestore';

/** 메모리 저장소 — limit을 넘는 글은 저장 공간 가득(QuotaExceededError)으로 막는다(guidestore.test 꼴) */
function store(limit = Infinity): GuideStorage & { m: Map<string, string> } {
  const m = new Map<string, string>();
  return {
    m,
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => {
      if (v.length > limit) throw new DOMException('full', 'QuotaExceededError');
      m.set(k, v);
    },
    removeItem: (k) => void m.delete(k),
  };
}
const key = (n: number): string => n.toString(16).padStart(64, '0');

/** [경우, 셈 → [얻은 것, 기대]] */
const CASES: [string, () => [unknown, unknown]][] = [
  [
    '최근 문서 — 상한 8(SketchUp File 메뉴와 같음), 아홉째가 들면 가장 오래 쓰지 않은 하나만 지움',
    () => {
      // 목록 차례 그대로(최근 것 먼저 — RecentStore.list 꼴), 시각은 차례대로 오래됨
      const list: RecentEntry[] = Array.from({ length: RECENT_MAX + 1 }, (_, i) => ({ id: `f${RECENT_MAX - i}`, name: `f${RECENT_MAX - i}.skp`, size: 1, time: 1_000 - i }));
      return [[RECENT_MAX, overflowIds(list)], [8, ['f0']]];
    },
  ],
  [
    '안내 저장 — 가득 차면 지금 파일은 남기고 다른 파일 열 가운데 오래 쓰지 않은 다섯을 버려 한 번 더(LRU 절반)',
    () => {
      const s = store();
      for (let i = 0; i < 10; i++) saveGuides(s, key(i), [[i, i, i]], [], i);
      const tight = store(s.m.get(GUIDE_STORE_KEY)!.length + 20);
      tight.m.set(GUIDE_STORE_KEY, s.m.get(GUIDE_STORE_KEY)!);
      const ok = saveGuides(tight, key(50), [[50, 50, 50], [51, 51, 51]], [], 50);
      return [[ok, Object.keys(readGuideFiles(tight)).sort()], [true, [5, 6, 7, 8, 9, 50].map(key).sort()]];
    },
  ],
];

describe('483차 저장 넘침 때 지우는 길 — 근거와 같음(가드)', () => {
  it.each(CASES)('%s', (_case, run) => {
    const [got, want] = run();
    expect(got).toEqual(want);
  });
});
