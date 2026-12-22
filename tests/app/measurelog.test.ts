// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MEASURE_LOG_LIMIT, measureLine, pushMeasure } from '../../src/app/doc';
import { copyText } from '../../src/app/clipboard';
import { protractorResult, tapeResult } from '../../src/app/measure';
import { DEFAULT_UNITS } from '../../src/app/units';

afterEach(() => vi.unstubAllGlobals());

describe('최근 측정', () => {
  const mm = { ...DEFAULT_UNITS, lengthUnit: 'mm' as const, lengthPrecision: 0 };
  it('새것을 앞에, 바로 앞과 같은 결과는 다시 넣지 않고 한도까지', () => {
    const a = tapeResult([0, 0, 0], [1000, 0, 0]);
    const b = tapeResult([0, 0, 0], [0, 500, 0]);
    let log = pushMeasure([], a);
    log = pushMeasure(log, a);
    expect(log).toHaveLength(1);
    log = pushMeasure(log, b);
    expect(log.map((m) => (m.kind === 'tape' ? m.distance : 0))).toEqual([500, 1000]);
    expect(pushMeasure(log, null)).toEqual(log);
    for (let i = 0; i < 20; i++) log = pushMeasure(log, tapeResult([0, 0, 0], [i + 1, 0, 0]));
    expect(log).toHaveLength(MEASURE_LOG_LIMIT);
  });

  it('복사 글: 거리와 축 성분, 각도', () => {
    expect(measureLine(tapeResult([0, 0, 0], [300, 400, 0]), mm, 1)).toBe('거리 500 mm (dx 300 mm · dy 400 mm · dz 0 mm)');
    expect(measureLine(protractorResult([0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]), mm, 1)).toMatch(/^각도 90/);
  });

  it('548차: float32 좌표의 잡음은 반올림이 아니다 — 원점에서 떨어진 0.1 m·돌린 그룹의 0 성분·직각에 「~」가 없고, 참 반올림에는 남는다', () => {
    const m = { ...DEFAULT_UNITS, lengthUnit: 'm' as const, lengthPrecision: 2 };
    const f = (...p: number[]): number[] => p.map(Math.fround);
    // 전에는 「거리 ~ 0.10 m (dx ~ 0.10 m · dy 0.00 m · dz 0.00 m)」
    expect.soft(measureLine(tapeResult(f(12.3, 4, 2.4), f(12.4, 4, 2.4)), m, 1000)).toBe('거리 0.10 m (dx 0.10 m · dy 0.00 m · dz 0.00 m)');
    expect.soft(measureLine(tapeResult(f(12.3, 4, 2.4), f(12.404, 4, 2.4)), m, 1000)).toBe('거리 ~ 0.10 m (dx ~ 0.10 m · dy 0.00 m · dz 0.00 m)');
    // 30° 돌린 그리기 축에서 X로만 3 m: 다른 두 성분은 0(전에는 「~ 0.00 m」)
    const [c, s] = [Math.cos(Math.PI / 6), Math.sin(Math.PI / 6)];
    const at = (x: number, y: number): number[] => f(20.1 + c * x - s * y, 7.3 + s * x + c * y, 1);
    expect.soft(measureLine(tapeResult(at(0, 0), at(3, 0), { x: [c, s, 0], y: [-s, c, 0], z: [0, 0, 1] }), m, 1000)).toBe('거리 3.00 m (dx 3.00 m · dy 0.00 m · dz 0.00 m)');
    expect.soft(measureLine(protractorResult(at(0.1, 0), at(0, 0), at(0.1, 0.1), [0, 0, 1]), m, 1000)).toBe('각도 90.0°');
    expect.soft(measureLine(protractorResult(at(0, 0), at(1, 0), at(1, 1.002), [0, 0, 1]), m, 1000)).toBe('각도 ~ 45.1°');
    // 100 m부터는 더 봐주지 않는다(먼 묶음은 원점을 따로 둔다): 10 km에서 0.1 mm 다른 것은 반올림
    expect.soft(measureLine(tapeResult([1e4, 0, 0], [1e4 + 3.0001, 0, 0]), m, 1000)).toMatch(/^거리 ~ 3\.00 m/);
  });

  it('클립보드 API가 있으면 쓰고, 없으면 숨긴 글 칸으로 복사한다', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    expect(await copyText('a')).toBe(true);
    expect(writeText).toHaveBeenCalledWith('a');
    vi.stubGlobal('navigator', {});
    const exec = vi.fn().mockReturnValue(true);
    (document as unknown as { execCommand: unknown }).execCommand = exec;
    expect(await copyText('b')).toBe(true);
    expect(exec).toHaveBeenCalledWith('copy');
    expect(document.querySelector('textarea')).toBeNull();
  });
});
