/**
 * 0 ~ 1 ms 시계를 기다리지 않고 다음 차례에 부른다(setupFiles — file-end-timers.ts 앞, 모든 시험 파일). Node의 setTimeout(0)은 적어도 1 ms를 논다. 화면 시험은 다시 그리기를 기다리며 그런 쉼을
 * 수백 번 하여, 시간의 다섯에 하나를 아무 일 없이 보냈다. 0 ms 시계끼리의 차례와, 한 차례 안에서 건 것이 다음 차례로 넘어가는 것은 그대로다.
 *
 * 진짜 일이 끝나기를 기다리는 동안에는 전처럼 1 ms를 쉰다. 「몇 차례 조용하면 끝」인 기다림이 그 일보다 먼저 끝나지 않게:
 * 모듈을 받는 중 · 파일의 지문(crypto.subtle)이나 Blob · Response를 읽는 중 · Node가 파일을 읽거나 자식 프로세스를 돌리는 중.
 * 모르는 일을 기다리는 되풀이가 CPU를 헛돌리지 않게, 잇달아 RUN번을 부르면 한 번은 1 ms를 쉰다.
 */
import { Blob as NodeBlob } from 'node:buffer';

type SetTimer = (fn: unknown, ms?: number, ...args: unknown[]) => unknown;
type Method = (...args: unknown[]) => unknown;
const KEY = '__opencadSoonTimers';
export const RUN = 50;

/** setImmediate로 건 시계. Node의 Timeout처럼 다룰 수 있다 */
class Soon {
  constructor(readonly at: NodeJS.Immediate) {}
  ref(): this {
    this.at.ref();
    return this;
  }
  unref(): this {
    this.at.unref();
    return this;
  }
  hasRef(): boolean {
    return this.at.hasRef();
  }
}

const g = globalThis as unknown as Record<string, unknown>;
if (!g[KEY]) {
  g[KEY] = true;
  const setT = g.setTimeout as SetTimer;
  const clearT = g.clearTimeout as (id?: unknown) => void;
  const [soon, drop] = [setImmediate, clearImmediate];

  /** 끝나지 않은 읽기의 수 */
  let reading = 0;
  const count = (of: object | undefined, names: readonly string[]): void => {
    for (const name of names) {
      const real = (of as Record<string, unknown> | undefined)?.[name];
      if (typeof real !== 'function') continue;
      const done = (): void => void reading--;
      const counted = function (this: unknown, ...args: unknown[]): unknown {
        const p = (real as Method).apply(this, args);
        if (p instanceof Promise) {
          reading++;
          p.then(done, done);
        }
        return p;
      };
      Object.defineProperty(of, name, { value: counted, configurable: true, writable: true });
    }
  };
  count(g.crypto && Object.getPrototypeOf((g.crypto as Crypto).subtle ?? {}), ['digest']);
  for (const B of new Set([g.Blob as typeof Blob | undefined, NodeBlob as unknown as typeof Blob])) count(B?.prototype, ['arrayBuffer', 'text']);
  count((g.Response as typeof Response | undefined)?.prototype, ['arrayBuffer', 'blob', 'bytes', 'json', 'text']);

  const busy = (): boolean =>
    reading > 0 || !!(g.__vitest_worker__ as { resolvingModules?: Set<string> } | undefined)?.resolvingModules?.size || process.getActiveResourcesInfo().some((x) => /Req|Process/.test(x));

  /** 1 ms를 쉬지 않고 잇달아 부른 수 */
  let run = 0;
  g.setTimeout = (fn: unknown, ms?: number, ...args: unknown[]): unknown => {
    if (typeof fn !== 'function' || Number(ms) > 1) return setT(fn, ms, ...args);
    if (run < RUN && !busy()) {
      run++;
      return new Soon(soon(fn as Method, ...args));
    }
    run = 0;
    return setT(fn, ms, ...args);
  };
  g.clearTimeout = (id?: unknown): void => (id instanceof Soon ? drop(id.at) : clearT(id));
}
