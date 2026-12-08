import { describe, expect, it } from 'vitest';
import { entityInfo, entityTitle } from '../../src/app/entity';
import { fmtCount, fmtNum, fmtPt, formatBytes, formatMs, opacityText } from '../../src/app/format';
import { DEFAULT_UNITS } from '../../src/app/units';

/**
 * 443차: 정보 탭 값 글(제목·행 값·행 도움말)이 수 아닌 값(NaN·±Infinity)을 「NaN」·「Infinity」·「∞」 글자로 보이지 않는다.
 * 파일에서 온 수 필드는 entity.ts isNum(Number.isFinite)이 거르고, 유한한 큰 값 × 장면 한 단위 mm가 넘친 값은
 * units 글 함수(439차)가 「—」로 바꾼다. 이 시험은 그 두 겹을 함께 굳힌다(고치기 전 셈 0 — 가드).
 * 속성 사전 값(attributeText)은 파일 값을 그대로 보이는 자리라 여기서 세지 않는다.
 */
type Input = Parameters<typeof entityInfo>[0];

const BAD = [NaN, Infinity, -Infinity];
const KINDS = ['component', 'face', 'group'] as const;
const SUPPRESSED = { ...DEFAULT_UNITS, suppressUnits: true };

function screen(e: Input, mmPerUnit: number, units = DEFAULT_UNITS): string {
  const info = entityInfo(e, units, mmPerUnit);
  return [info.title, ...info.rows.flatMap((r) => [r.value, r.title ?? ''])].join('\n');
}

const leaks = (s: string): number => s.match(/NaN|Infinity|∞/g)?.length ?? 0;

describe('정보 탭 값 글 — 비유한 수(443차)', () => {
  it('수 필드가 NaN·±Infinity면 그 행을 빼고 글자로 새지 않는다', () => {
    let n = 0;
    for (const v of BAD) {
      for (const kind of KINDS) {
        const e = { kind, name: 'A', count: v, instances: v, size: [v, v, v], length: v, radius: v, segments: v, area: v, volume: v, faces: v, edges: v } as Input;
        n += leaks(screen(e, 25.4)) + leaks(screen(e, 25.4, SUPPRESSED)) + leaks(entityTitle(e));
      }
    }
    expect(n).toBe(0);
  });

  it('장면 한 단위 mm가 비유한이면 1로 셈해 정상 값만 보인다', () => {
    let n = 0;
    for (const k of BAD) {
      const e = { kind: 'component', name: 'A', instances: 2, size: [100, 200, 300], length: 10, area: 5, volume: 7, faces: 3, edges: 4 } as Input;
      const s = screen(e, k);
      n += leaks(s);
      expect(entityInfo(e, DEFAULT_UNITS, k).rows.some((r) => r.label === '크기')).toBe(true);
    }
    expect(n).toBe(0);
  });

  it('유한한 큰 값 × 장면 단위가 넘쳐도 글자로 새지 않는다', () => {
    const items = [
      { kind: 'face', name: 'F', length: 1e308, radius: 1e308, size: [1e308, 1e308, 1e308], area: 1e307 },
      { kind: 'component', name: 'C', size: [-1e308, 1e308, 1], volume: 1e306, area: 1e307 },
      { kind: 'group', name: 'G', volume: 1e306, length: 1e308 },
    ] as Input[];
    let n = 0;
    for (const e of items) n += leaks(screen(e, 25.4)) + leaks(screen(e, 25.4, SUPPRESSED));
    expect(n).toBe(0);
  });

  it('정보 탭이 쓰는 수 글 함수도 비유한이면 「—」', () => {
    let n = 0;
    for (const v of BAD) {
      const out = [fmtNum(v), fmtNum(v, 0), fmtCount(v), formatBytes(v), formatMs(v), fmtPt([v, v, v]), opacityText(v)];
      n += leaks(out.join('\n'));
      expect(fmtNum(v)).toBe('—');
      expect(fmtCount(v)).toBe('—');
    }
    expect(n).toBe(0);
  });
});
