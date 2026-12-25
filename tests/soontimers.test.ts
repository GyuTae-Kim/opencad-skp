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

it('아무 일이 없으면 놀지 않고, 잇달아 부르면 가끔 1 ms를 쉰다', async () => {
  await rest();
  // 1 ms씩 놀면 40 ms
  expect(await idle(async () => { for (let k = 0; k < 40; k++) await turn(); })).toBeLessThan(10);
  const kinds: string[] = [];
  await rest();
  for (let k = 0; k < 3 * RUN; k++) {
    kinds.push((setTimeout(() => {}, 0) as object).constructor.name);
    await turn();
  }
  expect(kinds.filter((x) => x === 'Timeout').length).toBeGreaterThan(0);
  expect(kinds.filter((x) => x === 'Soon').length).toBeGreaterThan(2 * RUN);
});

it.each([
  ['파일의 지문', () => crypto.subtle.digest('SHA-256', new Uint8Array(1_000))],
  ['Blob', () => new Blob(['글']).arrayBuffer()],
  ['Response', () => new Response('글').text()],
])('%s을(를) 읽는 동안에는 1 ms를 쉬고, 끝나면 다시 바로 부른다', async (_, read) => {
  await rest();
  const kind = (): string => {
    const id = setTimeout(() => {}, 0);
    clearTimeout(id);
    return (id as object).constructor.name;
  };
  expect(kind()).toBe('Soon');
  const p = read();
  expect(kind()).toBe('Timeout');
  await p;
  await rest();
  expect(kind()).toBe('Soon');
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
