/** 짧은 시계(tests/soon-timers.ts): 놀지 않고, 차례는 Node와 같고, 진짜 일이 남아 있으면 1 ms를 쉬는지 */
import { performance as real } from 'node:perf_hooks';
import { expect, it, vi } from 'vitest';
import { RUN } from './soon-timers';

const turn = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
/** 진짜로 쉬어, 잇달아 부른 수를 처음으로 */
const rest = (): Promise<void> => new Promise((r) => setTimeout(r, 5));
/** fn을 하는 동안 이벤트 루프가 논 시간(ms) */
async function idle(fn: () => Promise<void>): Promise<number> {
  const from = real.eventLoopUtilization();
  await fn();
  return real.eventLoopUtilization(from).idle;
}

it('0 ms 시계끼리는 건 차례로 부르고, 안에서 건 것은 그 뒤로, 긴 시계보다 먼저 부른다. 지운 것은 부르지 않고 넘긴 값은 그대로 받는다', async () => {
  await rest();
  const got: string[] = [];
  const say = (a: string, b = ''): void => void got.push(a + b);
  setTimeout(say, 2, '긴 것');
  setTimeout(() => {
    say('첫째');
    setTimeout(say, 0, '안에서');
  }, 0);
  const gone = setTimeout(say, 0, '지운 것');
  setTimeout(say, 1, '둘', '째');
  setTimeout(() => say('시간을 안 적은 것'));
  clearTimeout(gone);
  await rest();
  expect(got).toEqual(['첫째', '둘째', '시간을 안 적은 것', '안에서', '긴 것']);
});

it('아무 일이 없으면 놀지 않는다', async () => {
  await rest();
  // 1 ms씩 놀면 40 ms
  expect(await idle(async () => { for (let k = 0; k < 40; k++) await turn(); })).toBeLessThan(20);
});

/** 끝내라고 할 때까지 읽는 중인 응답 */
function held(): { read: Promise<string>; end: () => void } {
  let end = (): void => {};
  const read = new Response(new ReadableStream({ start: (c) => void (end = () => c.close()) })).text();
  return { read, end };
}

it('파일을 읽는 동안에는 차례마다 1 ms를 쉰다', async () => {
  await rest();
  const { read, end } = held();
  const from = real.now();
  for (let k = 0; k < 10; k++) await turn();
  expect(real.now() - from).toBeGreaterThan(8);
  end();
  await read;
});

it('쉬는 동안 읽기가 끝나도, 나중에 건 시계가 앞지르지 않는다', async () => {
  await rest();
  const got: string[] = [];
  const { read, end } = held();
  setTimeout(() => got.push('결과'), 0);
  end();
  await read;
  setTimeout(() => got.push('지문'), 0);
  for (let k = 0; k < RUN + 5; k++) setTimeout((n: number) => got.push(String(n)), 0, k);
  await vi.waitFor(() => expect(got).toHaveLength(RUN + 7), { timeout: 2_000, interval: 5 });
  expect(got).toEqual(['결과', '지문', ...Array.from({ length: RUN + 5 }, (_, k) => String(k))]);
});

it('한 차례 동안만 있는 상태도 vi.waitFor가 놓치지 않고, 기다리던 쪽이 그 상태에서 이어 간다', async () => {
  await rest();
  for (let n = 0; n < 20; n++) {
    let state = '앞';
    const seen: string[] = [];
    const chain = (async () => {
      for (const s of ['가', '나', '다', '라']) {
        await turn();
        state = s;
      }
      await turn();
      seen.push('끝');
    })();
    await vi.waitFor(() => expect(state).toBe('나'), { timeout: 2_000, interval: 5 });
    seen.push(state);
    await chain;
    expect(seen).toEqual(['나', '끝']);
  }
});

it('조건이 던진 까닭과 돌려준 값은 vitest의 것 그대로다', async () => {
  await expect(vi.waitFor(() => { throw new Error('아직'); }, { timeout: 20, interval: 5 })).rejects.toThrow('아직');
  expect(await vi.waitFor(() => 7, { interval: 5 })).toBe(7);
  let n = 0;
  expect(await vi.waitFor(async () => { if (++n < 3) throw new Error('아직'); return n; }, { interval: 5 })).toBe(3);
});

it('가짜 시계는 그대로 얹힌다', () => {
  vi.useFakeTimers();
  try {
    const fn = vi.fn();
    setTimeout(fn, 0);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
  }
});
