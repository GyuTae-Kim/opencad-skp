/**
 * 351차 (B): 시험 조각 무게표(tests/shard-weights.json — tests/weighted-sequencer.ts가 CI `vitest run --shard=i/5`를 고르게 나눈다) 낡음 재발 막기(NC 337 꼴).
 * 350차까지 표는 열쇠 200·시험 파일 247 — 무게 없는 47개(CI 실제 평균 합 46.9초, 2초 넘는 것 7)가 표의 가운데 값으로 셈되어 조각 시험 시간 합이 최장-최단 13~36초로 기울었다
 * (345~350차 PR 여섯: 최장 평균 77.2초). 351차가 표를 최근 여섯 번의 파일별 가장 긴 값(공용 규칙 14번)으로 새로 했다 — 한 번씩 뺀 다섯으로 만든 표로 흉내 낸 최장 평균 69.0초·폭 8.0초.
 * 지키는 것: ① 없는 파일의 무게 0(지우거나 옮긴 시험의 열쇠를 함께 지운다) ② 무게 없는 시험 파일 12개 이하(차수마다 새 시험 한두 개 — 2초 넘으면 그 차수에 더한다, 공용 규칙 10번)
 * ③ 열쇠는 `tests/…` 경로의 사전 차례(jq -S)이고 값은 양의 정수 ms. 판정 표: .runtime/r351/weights-table.md.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..');
const weights = JSON.parse(readFileSync(join(ROOT, 'tests/shard-weights.json'), 'utf8')) as Record<string, number>;
/** vite.config test.include(tests/**\/*.test.ts)와 같은 시험 파일 */
const files = (readdirSync(join(ROOT, 'tests'), { recursive: true }) as string[])
  .map((f) => `tests/${f.split(sep).join('/')}`)
  .filter((f) => f.endsWith('.test.ts'))
  .sort();

describe('351차 (B) 시험 조각 무게표', () => {
  it('① 없는 파일의 무게 0 · ② 무게 없는 시험 파일 12개 이하', () => {
    const set = new Set(files);
    expect(Object.keys(weights).filter((k) => !set.has(k)), '시험 파일이 없는 무게 열쇠').toEqual([]);
    const missing = files.filter((f) => weights[f] === undefined);
    expect(missing.length, `무게 없는 시험 파일 ${missing.length}: ${missing.join(', ')}`).toBeLessThanOrEqual(12);
  });

  it('③ 열쇠는 tests/ 경로의 사전 차례, 값은 양의 정수 ms', () => {
    const keys = Object.keys(weights);
    expect(keys.every((k) => k.startsWith('tests/') && k.endsWith('.test.ts'))).toBe(true);
    expect(keys).toEqual([...keys].sort());
    expect(Object.entries(weights).filter(([, v]) => !Number.isInteger(v) || v < 1)).toEqual([]);
  });
});
