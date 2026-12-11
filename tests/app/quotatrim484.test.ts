/**
 * 484차: 저장 공간이 찼을 때 최근 문서(292차 남은 일 (2) — 483차가 근거만 찾고 484차 후보로 넘김).
 * 근거: MDN 「Storage quotas and eviction criteria」(483차 읽음) — 한도에 닿으면 QuotaExceededError를 던지니 try…catch로 처리하고, 버릴 때는
 * 가장 오래 쓰지 않은 것부터(LRU). MDN 「IDBTransaction: error」 — IndexedDB 기록 실패는 그 이름(예: QuotaExceededError)의 DOMException.
 * 전에는 넘침이 어떤 실패와도 같게 삼켜져(add → false) 새로 연 파일을 기억하지 못했고, 옛 항목은 그대로 자리를 쥐었다.
 * 고침(recent.ts add): 두 번 넣기(바이트로 한 번 더 — 292차)가 넘침으로 실패하면 가장 오래된 최근 문서부터 새 파일 크기만큼 지우고 한 번 더(되풀이 0).
 * 넘침이 아닌 실패·지울 옛 항목이 없음·다시 넘침은 지금처럼 false(대조). 함수 단위(가짜 저장소 — 용량 한도에서 넘침을 던짐).
 */
import { describe, expect, it } from 'vitest';
import { RecentStore, type RecentBackend, type RecentEntry } from '../../src/app/recent';

type Fail = 'none' | 'clone' | 'always';

/** 용량(바이트 합) 한도가 있는 가짜 저장소 — 넘으면 QuotaExceededError(DOMException). 넣기 횟수·지운 묶음을 센다 */
function capped(cap: number, fail: Fail, rows: [string, number, number][]) {
  const map = new Map<string, RecentEntry>(rows.map(([name, size, time]) => [name, { id: name, name, size, time }]));
  const removed: string[][] = [];
  let puts = 0;
  const backend: RecentBackend = {
    entries: async () => [...map.values()].map((e) => ({ ...e })),
    put: async (e) => {
      puts++;
      if (fail === 'clone') throw new DOMException('Blob을 받지 않음', 'DataCloneError');
      const used = [...map.values()].filter((x) => x.id !== e.id).reduce((n, x) => n + x.size, 0);
      if (fail === 'always' || used + e.size > cap) throw new DOMException('저장 공간 넘침', 'QuotaExceededError');
      map.set(e.id, { ...e });
    },
    touch: async (e) => void map.set(e.id, { ...e }),
    data: async () => null,
    dataKeys: async () => [...map.keys()],
    remove: async (ids) => {
      removed.push([...ids]);
      for (const id of ids) map.delete(id);
    },
    clear: async () => map.clear(),
  };
  return { backend, removed, puts: () => puts };
}

const OLD: [string, number, number][] = [
  ['a.skp', 10, 1],
  ['b.skp', 20, 2],
  ['c.skp', 10, 3],
];

/**
 * [경우, 용량, 실패 꼴, 처음 항목(이름·크기·시각), 새 파일 크기, add 결과, 남은 이름(새것부터), 지운 묶음, 넣기 횟수]
 * 고치기 전: 넘침 셋(첫째·둘째·여섯째)은 지우지 않고 false(넣기 둘)
 */
const CASES: [string, number, Fail, [string, number, number][], number, boolean, string[], string[][], number][] = [
  ['넘치면 가장 오래된 것부터 새 파일 크기만큼 지우고 한 번 더 — 넣음', 45, 'none', OLD, 25, true, ['new.skp', 'c.skp'], [['a.skp', 'b.skp']], 3],
  ['가장 오래된 하나로 자리가 나면 그 하나만 지움', 45, 'none', [['a.skp', 30, 1], ['b.skp', 10, 2]], 10, true, ['new.skp', 'b.skp'], [['a.skp']], 3],
  ['대조 — 넘치지 않으면 지우지 않음', 1000, 'none', OLD, 25, true, ['new.skp', 'c.skp', 'b.skp', 'a.skp'], [], 1],
  ['대조 — 넘침이 아닌 실패(DataCloneError)는 지우지 않고 false', 1000, 'clone', OLD, 25, false, ['c.skp', 'b.skp', 'a.skp'], [], 2],
  ['대조 — 지울 옛 항목이 없으면 그대로 false', 10, 'none', [], 25, false, [], [], 2],
  ['지운 뒤에도 넘치면 false — 되풀이 없이 한 번만 더', 1000, 'always', OLD.slice(0, 2), 25, false, [], [['a.skp', 'b.skp']], 4],
];

describe('484차 저장 공간이 찼을 때 최근 문서 — 가장 오래된 것부터 지워 자리를 냄(MDN QuotaExceededError·LRU)', () => {
  it.each(CASES)('%s', async (_case, cap, fail, rows, size, ok, names, removed, puts) => {
    const s = capped(cap, fail, rows);
    const store = new RecentStore(s.backend);
    expect(await store.add('new.skp', new Blob([new Uint8Array(size)]), 100)).toBe(ok);
    expect([(await store.list()).map((e) => e.name), s.removed, s.puts()]).toEqual([names, removed, puts]);
  });
});
