// @vitest-environment jsdom
/**
 * 284차(CI — 공용 규칙 19번 들이기, NC 266차 꼴): 모든 시험 파일 앞에서 읽히는 tests/file-end-timers.ts(vite.config.ts test.setupFiles)가 jsdom 파일이 건 시계를
 * 적어 두고 파일 끝에 비우며, 끝난 뒤에 울리는 것은 부르지 않는지 본다. 설정에서 빠지거나 감싸기가 풀리면 실패한다(공용 규칙 18번의 재발 막기 — 파일 끝 차례가
 * 다른 main 배포(한 러너 전체 시험)에서만 드러나는 「Unhandled Errors」). SKP가 이미 쓰는 두 꼴 — 18번 시계 장부(vi.spyOn 감싸기 — zoominput283 등)와
 * 가짜 시계(vi.useFakeTimers) — 가 이 감싸기 위에 얹혔다가 그대로 돌아오는지도 본다.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { fileTimers } from '../file-end-timers';

const ROOT = join(__dirname, '..', '..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');

describe('jsdom 시험 파일 끝 시계 비우기(284차 — 공용 규칙 19번)', () => {
  it('설정이 모든 시험 파일 앞에서 읽고, 파일 끝 고리로 비운다', () => {
    expect(read('vite.config.ts')).toMatch(/^\s*setupFiles: \['\.\/tests\/file-end-timers\.ts', '\.\/tests\/idle-wait\.ts'\],$/m);
    const src = read('tests/file-end-timers.ts');
    expect(src).toMatch(/^ {2}afterAll\(\(\) => \{$/m);
    expect(src.match(/^ {2}g\.(?:setTimeout|setInterval|clearTimeout|clearInterval) = /gm)?.length).toBe(4);
  });

  it('이 파일이 건 setTimeout·setInterval은 울리거나 비울 때까지 적혀 있고, 파일이 끝난 뒤에 울리는 것은 부르지 않는다', async () => {
    const s = fileTimers()!;
    expect(s.open).toBe(true);
    const long = setTimeout(() => {}, 60_000);
    const tick = setInterval(() => {}, 60_000);
    expect([s.pending.has(long), s.pending.has(tick)]).toEqual([true, true]);
    clearTimeout(long);
    clearInterval(tick);
    expect([s.pending.has(long), s.pending.has(tick)]).toEqual([false, false]);
    // 파일 끝(afterAll이 하는 것)을 흉내: 끝나기 전에 건 것·끝난 뒤에 건 것 모두 울려도 부르지 않는다
    let called = 0;
    const before = setTimeout(() => called++, 0);
    s.open = false;
    const after = setTimeout(() => called++, 0);
    try {
      await vi.waitFor(() => expect([s.pending.has(before), s.pending.has(after)]).toEqual([false, false]), { timeout: 2000, interval: 10 });
    } finally {
      s.open = true;
    }
    expect(called).toBe(0);
    // 다시 연 뒤에 건 것은 그대로 부른다
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  });

  it('SKP의 18번 시계 장부(vi.spyOn)와 가짜 시계가 감싸기 위에 얹혔다가 그대로 돌아온다', () => {
    const s = fileTimers()!;
    const wrapped = globalThis.setTimeout;
    // 18번 꼴: 감싼 setTimeout을 spy가 다시 감싸고, 기록한 id로 비우면 장부에서도 빠진다
    const spy = vi.spyOn(globalThis, 'setTimeout');
    const id = setTimeout(() => {}, 60_000);
    expect([spy.mock.calls.length, s.pending.has(id)]).toEqual([1, true]);
    clearTimeout(spy.mock.results[0]!.value as ReturnType<typeof setTimeout>);
    expect(s.pending.has(id)).toBe(false);
    spy.mockRestore();
    expect(globalThis.setTimeout).toBe(wrapped);
    // 가짜 시계: 그동안 건 시계는 장부에 들지 않고, 진짜 시계로 돌아오면 다시 감싼 것
    vi.useFakeTimers();
    try {
      const fake = setTimeout(() => {}, 60_000);
      expect(s.pending.has(fake)).toBe(false);
      vi.clearAllTimers();
    } finally {
      vi.useRealTimers();
    }
    expect(globalThis.setTimeout).toBe(wrapped);
    const back = setTimeout(() => {}, 60_000);
    expect(s.pending.has(back)).toBe(true);
    clearTimeout(back);
  });
});
