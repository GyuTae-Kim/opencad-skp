/**
 * 486차: README 「앞으로 안내 저장 판(v)을 올리면 옛 탭이 새 판 값을 덮고, 옛 탭은 모르는 칸을 다시 쓸 때 뺍니다」(판단 거리)를 근거로 풀었다 —
 * Protocol Buffers 언어 안내 「Unknown Fields」(주소는 .runtime/r486/progress.md): 새 판이 더한 칸은 옛 판에 모르는 칸이 되고, 읽을 때 지니고 다시 쓸 때 그대로 낸다.
 * 안내 기억(src/app/guidestore.ts)도 같게: 맨 위·파일 항목의 모르는 칸은 다시 써도 남고(아는 칸 t·p·l·hp·hl만 새 값), 이 앱보다 새 저장 판(v > 1)은
 * 읽지도 쓰지도 않는다(새 판 값을 덮지 않음 — 이 탭은 이번 세션만 기억). 대조: 아는 칸 hp가 빠지는 것·`__proto__` 칸·판 없음·글 판·모두 지운 항목은 지금처럼.
 */
import { describe, expect, it } from 'vitest';
import { GUIDE_STORE_KEY, loadGuides, saveGuides, type GuideStorage } from '../../src/app/guidestore';

const A = 'a'.repeat(64);
const B = 'b'.repeat(64);
const P: number[][] = [[1, 2, 3]];

/** 메모리 저장소(처음 글 raw — 없으면 빈 저장소) */
function mem(raw?: string): GuideStorage & { text(): string | null } {
  const m = new Map<string, string>();
  if (raw !== undefined) m.set(GUIDE_STORE_KEY, raw);
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    text: () => m.get(GUIDE_STORE_KEY) ?? null,
  };
}
const json = (s: { text(): string | null }): { [k: string]: unknown; files?: Record<string, unknown> } => JSON.parse(s.text() ?? 'null');

/** 모르는 칸(c·tags)을 지닌 A 항목 */
const ENTRY_A = { t: 100, p: P, l: [], c: 'red', tags: ['x'] };

/** [이름, 돌려 [본 것, 바라는 것]] */
const CASES: [string, () => [unknown, unknown]][] = [
  [
    '다른 파일(B)을 써도 A 항목의 모르는 칸(c·tags)은 그대로',
    () => {
      const s = mem(JSON.stringify({ v: 1, files: { [A]: ENTRY_A } }));
      const ok = saveGuides(s, B, [[4, 5, 6]], [], 200);
      return [[ok, json(s).files?.[A]], [true, ENTRY_A]];
    },
  ],
  [
    '같은 파일(A)을 다시 써도 그 항목의 모르는 칸은 그대로(아는 칸은 새 값)',
    () => {
      const s = mem(JSON.stringify({ v: 1, files: { [A]: ENTRY_A } }));
      const ok = saveGuides(s, A, [[7, 8, 9]], [], 300);
      return [[ok, json(s).files?.[A]], [true, { t: 300, p: [[7, 8, 9]], l: [], c: 'red', tags: ['x'] }]];
    },
  ],
  [
    '맨 위 모르는 칸(meta)도 다시 써도 그대로',
    () => {
      const s = mem(JSON.stringify({ v: 1, files: { [A]: { t: 100, p: P, l: [] } }, meta: { by: 'next' } }));
      const ok = saveGuides(s, B, [[4, 5, 6]], [], 200);
      return [[ok, json(s).meta, json(s).v], [true, { by: 'next' }, 1]];
    },
  ],
  [
    '새 판(v 2) 저장은 옛 탭이 덮지 않는다(쓰지 않음 — false, 글 그대로)',
    () => {
      const raw = JSON.stringify({ v: 2, files: { [A]: { t: 100, p: P, l: [] } }, next: true });
      const s = mem(raw);
      const ok = saveGuides(s, B, [[4, 5, 6]], [], 200);
      return [[ok, s.text()], [false, raw]];
    },
  ],
  [
    '대조: 새 판(v 2)은 읽지 않는다(그 꼴을 모름 — 지금처럼)',
    () => {
      const s = mem(JSON.stringify({ v: 2, files: { [A]: { t: 100, p: P, l: [] } } }));
      return [loadGuides(s, A), null];
    },
  ],
  [
    '대조: 숨김을 모두 풀면 아는 칸 hp는 빠진다(모르는 칸으로 옮기지 않음)',
    () => {
      const s = mem(JSON.stringify({ v: 1, files: { [A]: { t: 100, p: P, l: [], hp: [0] } } }));
      const ok = saveGuides(s, A, P, [], 300, new Set());
      return [[ok, json(s).files?.[A]], [true, { t: 300, p: P, l: [] }]];
    },
  ],
  [
    '대조: `__proto__` 칸은 옮기지 않는다(맨 위·항목 — 원형을 바꾸지 않음)',
    () => {
      const s = mem(`{"v":1,"files":{"${A}":{"t":100,"p":[[1,2,3]],"l":[],"__proto__":{"polluted":1}}},"__proto__":{"polluted":1}}`);
      const ok = saveGuides(s, B, [[4, 5, 6]], [], 200);
      return [[ok, s.text()?.includes('polluted'), ({} as { polluted?: unknown }).polluted], [true, false, undefined]];
    },
  ],
  [
    '대조: 판이 없거나 글 판("2")이면 깨진 값 — 지금처럼 새로 쓴다',
    () => {
      const s1 = mem(JSON.stringify({ files: { [A]: { t: 100, p: P, l: [] } } }));
      const s2 = mem(JSON.stringify({ v: '2', files: { [A]: { t: 100, p: P, l: [] } } }));
      const ok1 = saveGuides(s1, B, [[4, 5, 6]], [], 200);
      const ok2 = saveGuides(s2, B, [[4, 5, 6]], [], 200);
      return [
        [ok1, Object.keys(json(s1).files ?? {}), json(s1).v, ok2, Object.keys(json(s2).files ?? {}), json(s2).v],
        [true, [B], 1, true, [B], 1],
      ];
    },
  ],
  [
    '대조: 안내를 모두 지우면 그 항목은 모르는 칸과 함께 빠진다(다른 파일은 그대로)',
    () => {
      const s = mem(JSON.stringify({ v: 1, files: { [A]: ENTRY_A, [B]: { t: 50, p: P, l: [] } } }));
      const ok = saveGuides(s, A, [], [], 300);
      return [[ok, Object.keys(json(s).files ?? {})], [true, [B]]];
    },
  ],
];

describe('486차 안내 저장 — 모르는 칸 보존·새 판 덮지 않음(근거 Protocol Buffers Unknown Fields)', () => {
  it.each(CASES)('%s', (_name, run) => {
    const [got, want] = run();
    expect(got).toEqual(want);
  });
});
