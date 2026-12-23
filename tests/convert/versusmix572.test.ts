/** 572차: 두 판의 부품 견주기(src/convert/versus.ts) — 답을 아는 무작위 가구: 부품마다 태그를 붙여 두고 정해 둔 고침만 나오는지 본다(만드는 규칙은 versusents.ts versusCase) */
import { describe, expect, it } from 'vitest';
import { mfcOf, vffOf } from '../twowriters';
import { compared, said, told, versusCase, wanted, type Model } from '../versusents';

const FIXES = ['길이', '폭', '두께', '재질', '옆면 재질', '없앰', '하나 없앰', '하나 더', '새 부품', '갈라짐', '이름만', '자리만', '더함', '따냄', '뺌', '옮김', '다른 것과 같게'];
const SHAPES = ['민판', '따냄', '턱', '홈', '자리', '옆 홈', '창', '둥근 구멍', '연귀', '휜 변', '여러 번 놓음', '거울(다른 부품)', '거울(같은 부품)', '같은 크기의 다른 부품', '통째로 옮김', '인치', 'mm', 'm', '소수 3자리', '소수 4자리', '그대로 적은 좌표'];
/** 견준 줄과 답이 같은지. 「다른 것과 같게」 한 고침은 무엇이 다른지까지는 정해 두지 않았다(any) */
async function mixed(from: number, count: number, of: (m: Model) => Uint8Array): Promise<{ done: number; skips: string[]; tags: Set<string>; kinds: Set<string> }> {
  let seed = from;
  const roll = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const out = { done: 0, skips: [] as string[], tags: new Set<string>(), kinds: new Set<string>() };
  for (let k = 0; k < count; k++) {
    const c = versusCase(roll);
    if (c.skip) {
      out.skips.push(c.skip);
      continue;
    }
    out.done++;
    const want = wanted(c.want);
    const any = new Set(want.filter((s) => s.startsWith('any ')).map((s) => s.slice(4)));
    const r = await compared(c.was, c.now, of);
    const got = told(r).map((s) => {
      const pair = /^\S+ (.*? → \S+)/.exec(s)![1]!;
      return any.has(pair) ? `any ${pair}` : s;
    });
    expect([k, got.sort()]).toEqual([k, want]);
    // 두 판을 바꾸면 더함과 빠짐이 서로 바뀌고 나머지는 같다
    if (k % 4 === 1) {
      const back = told(await compared(c.now, c.was, of)).map((s) => {
        const [, what, a, b, d = ''] = /^(\S+) (.*?) → (\S+) ?(.*)$/.exec(s)!;
        const [x, y, z] = d.split('/');
        return `${what === 'new' ? 'gone' : what === 'gone' ? 'new' : what} ${b} → ${a} ${y === undefined ? d : `${y}/${x}/${z}`}`.trim();
      });
      expect([k, back.sort()]).toEqual([k, told(r)]);
    }
    // 같은 파일 둘이면 다른 것이 없다
    if (k % 7 === 2) expect(said(await compared(c.was, c.was, of))).toEqual([]);
    for (const t of c.tags) out.tags.add(t);
    for (const { what } of c.want) out.kinds.add(what);
  }
  return out;
}
describe('572차 무작위 가구와 정해 둔 고침', () => {
  it('정해 둔 고침만 나온다: 이름·차례·그룹 나눔·단위·좌표의 자릿수가 다른 두 판', async () => {
    const { done, skips, tags, kinds } = await mixed(18, 14, vffOf);
    expect([done, skips]).toEqual([14, []]);
    expect([...SHAPES, ...FIXES.map((s) => `고침: ${s}`)].filter((t) => !tags.has(t))).toEqual([]);
    expect([...kinds].sort()).toEqual(['any', 'count', 'cut', 'drill', 'edge', 'gone', 'new', 'same']);
  });
  it('2021부터의 꼴로 적은 파일도 같다', async () => {
    expect((await mixed(77, 4, mfcOf)).done).toBe(4);
  });
});
