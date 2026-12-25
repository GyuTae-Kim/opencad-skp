/** 589차: 조립 그림의 번호 놓기(src/app/apartmarks.ts) — 번호와 지시선이 서로 겹치지 않고, 면 위의 점을 고른다 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { pace } from '../../src/app/apartmesh';
import { markSize, placeMarks, spotsOf, type Want } from '../../src/app/apartmarks';

type P2 = [number, number];
/** 정해진 차례의 수 */
const rolls = (seed: number): (() => number) => { let r = seed; return () => (r = (r * 48271) % 2147483647) / 2147483647; };

describe('589차 번호 놓기', () => {
  it('몰려 있는 점들: 번호 상자끼리, 지시선과 다른 번호가 겹치지 않고 화면 밖으로 나가지 않는다. 큰 부품이 제자리를 먼저 갖는다', () => {
    const wrong: string[] = [];
    let [placed, leads, left] = [0, 0, 0];
    for (let seed = 1; seed <= 12; seed++) {
      const r = rolls(seed * 7919);
      const wants = Array.from({ length: 60 }, (_, i): Want => ({ text: String(i % 9 ? i + 1 : 1000 + i), at: Array.from({ length: 1 + (i % 3) }, (): P2 => [100 + 200 * r(), 60 + 180 * r()]), size: r() }));
      const marks = placeMarks(wants, 12, 390, 300, [[330, 0, 60, 60]]);
      placed += marks.length;
      left += wants.length - marks.length;
      const first = wants.reduce((m, w, i) => (w.size > wants[m]!.size ? i : m), 0);
      const top = marks.find((m) => m.of === first)!;
      if (top.lead || top.x !== wants[first]!.at[0]![0]) wrong.push(`${seed}: 가장 큰 것이 제자리가 아님`);
      for (const m of marks) {
        const [w, h] = markSize(wants[m.of]!.text, 12);
        if (m.x - w / 2 < 0 || m.y - h / 2 < 0 || m.x + w / 2 > 390 || m.y + h / 2 > 300 || (m.x + w / 2 > 330 && m.y - h / 2 < 60)) wrong.push(`${seed}: ${m.of} 화면 밖`);
        if (m.lead) leads++;
        for (const o of marks) {
          if (o === m) continue;
          if (Math.abs(o.x - m.x) < (o.w + m.w) / 2 && Math.abs(o.y - m.y) < (o.h + m.h) / 2) wrong.push(`${seed}: ${m.of}×${o.of}`);
          if (m.lead) for (let t = 0; t <= 1; t += 0.05) {
            const [x, y] = [m.lead[0] + (m.x - m.lead[0]) * t, m.lead[1] + (m.y - m.lead[1]) * t];
            if (Math.abs(x - o.x) < o.w / 2 - 1 && Math.abs(y - o.y) < o.h / 2 - 1) { wrong.push(`${seed}: ${m.of}의 지시선×${o.of}`); break; }
          }
        }
      }
    }
    expect([wrong, placed > 200, leads > 30, left > 0]).toEqual([[], true, true, true]);
  });
  it('떨어뜨린 동안에는 번호 밖의 덧그림을 감춘다(styles.css — 깃발은 apart589 시험이 본다)', () => {
    expect(readFileSync(resolve(__dirname, '../../src/app/styles.css'), 'utf8')).toMatch(/\.overlay\.is-apart > \.overlay-svg > :not\(\.apart-marks\),\s*\.overlay\.is-apart > \.overlay-labels \{\s*display: none;/);
  });
  it('놓을 점은 면 위에 있다: 가운데가 뚫린 판이면 구멍 밖의 살 위로 옮긴다', () => {
    // 100 × 100에서 가운데 60 × 60을 뚫은 윗면(삼각형 여덟)과 한쪽 옆면
    const [o, i]: [P2[], P2[]] = [[[0, 0], [100, 0], [100, 100], [0, 100]], [[20, 20], [80, 20], [80, 80], [20, 80]]];
    const top = o.flatMap((p, k) => { const [q, a, b] = [o[(k + 1) % 4]!, i[k]!, i[(k + 1) % 4]!]; return [[p, q, b], [p, b, a]].flatMap((t) => t.flatMap(([x, y]) => [x, y, 10])); });
    const spots = spotsOf([...top, 0, 0, 0, 100, 0, 0, 100, 0, 10, 0, 0, 0, 100, 0, 10, 0, 0, 10]);
    const [up, side] = [spots.filter((s) => s.n[2] > 0.9), spots.filter((s) => Math.abs(s.n[1]) > 0.9)];
    expect(up.length).toBeGreaterThan(1);
    expect(up.filter(({ p: [x, y, z] }) => z !== 10 || (x > 20 && x < 80 && y > 20 && y < 80))).toEqual([]);
    expect([up[0]!.area, side[0]!.p, side[0]!.area]).toEqual([6400, [50, 0, 5], 1000]);
  });
});

describe('592차 나눠 돌기', () => {
  it('보이는 탭에서는 10 ms마다 쉬고, 숨은 탭에서는 덜 쉰다(브라우저가 숨은 탭의 기다림을 1초에 한 번으로 줄인다). 그만두라면 어느 쪽에서도 멈춘다', async () => {
    let now = 0;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => now);
    const wait = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((f: () => void) => (f(), 0)) as never);
    /** 한 걸음에 5 ms씩, 모두 1초 */
    const work = function* (): Generator<void, string> { for (let k = 0; k < 200; k++) { now += 5; yield; } return '다 함'; };
    const waits = async (hidden: boolean, alive = (): boolean => true): Promise<unknown[]> => {
      vi.stubGlobal('document', { hidden });
      wait.mockClear();
      return [await pace(work(), alive), wait.mock.calls.length];
    };
    try {
      expect([await waits(false), await waits(true), await waits(true, () => false)]).toEqual([['다 함', 100], ['다 함', 4], [undefined, 1]]);
    } finally {
      vi.unstubAllGlobals();
      clock.mockRestore();
      wait.mockRestore();
    }
  });
});
