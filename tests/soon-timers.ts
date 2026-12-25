/**
 * 0 ~ 1 ms 시계를 기다리지 않고 다음 차례에 부른다(setupFiles — file-end-timers.ts 앞, 모든 시험 파일). Node의 setTimeout(0)은 적어도 1 ms를 논다. 화면 시험은 다시 그리기를 기다리며 그런 쉼을
 * 수백 번 하여, 시간의 다섯에 하나를 아무 일 없이 보냈다. 0 ~ 1 ms 시계는 모두 한 줄에 서서, 건 차례대로 하나씩 부른다(안에서 건 것은 맨 뒤로). 쉴 때도 차례는 같다:
 * 워커의 「결과」와 「지문」을 저마다 0 ms 시계로 넘기는 시험에서 뒤의 것이 앞지르면 앱은 끝나지 않는 열기를 기다린다.
 *
 * - 진짜 일이 끝나기를 기다리는 동안에는 전처럼 1 ms를 쉰다. 「몇 차례 조용하면 끝」인 기다림이 그 일보다 먼저 끝나지 않게:
 *   모듈을 받는 중 · 파일의 지문(crypto.subtle)이나 Blob · Response를 읽는 중 · Node가 파일을 읽거나 자식 프로세스를 돌리는 중.
 *   모르는 일을 기다리는 되풀이가 CPU를 헛돌리지 않게, 쉬지 않고 RUN번을 부르면 한 번은 1 ms를 쉰다
 * - 시계 하나를 부르기 앞마다 기다리는 조건(watch — idle-wait.ts의 vi.waitFor)을 본다. 참이 되면 그 시계를 한 차례 미뤄, 기다리던 시험이 먼저 이어 간다.
 *   5 ms마다 보기만 하면 한 틀 동안만 있는 상태(「화면에 올리는 중」)를 놓친다
 */
import { Blob as NodeBlob } from 'node:buffer';

type SetTimer = (fn: unknown, ms?: number, ...args: unknown[]) => unknown;
type Method = (...args: unknown[]) => unknown;
const KEY = '__opencadSoonTimers';
export const RUN = 50;

/** 기다리지 않는 시계. Node의 Timeout처럼 다룰 수 있다 */
class Soon {
  gone = false;
  constructor(
    readonly fn: Method,
    readonly args: unknown[],
  ) {}
  ref(): this {
    return this;
  }
  unref(): this {
    return this;
  }
  hasRef(): boolean {
    return !this.gone;
  }
}

interface State {
  /** 기다리는 조건들: 참이 되었으면 true */
  readonly looks: Set<() => boolean>;
}
const g = globalThis as unknown as Record<string, unknown>;
const state = ((g[KEY] as State | undefined) ?? install()) as State;

/** 시계를 부르기 앞마다 look을 본다. 돌려준 것을 부르면 그만둔다 */
export function watch(look: () => boolean): () => void {
  state.looks.add(look);
  return () => void state.looks.delete(look);
}

function install(): State {
  const looks: State['looks'] = new Set();
  const setT = g.setTimeout as SetTimer;
  const clearT = g.clearTimeout as (id?: unknown) => void;
  const next = setImmediate;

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

  const queue: Soon[] = [];
  let armed = false;
  /** 쉬지 않고 잇달아 부른 수 */
  let run = 0;
  /** 1 ms를 쉬고 깨어난 때 이미 서 있던 것의 남은 수: 저마다 또 쉬지 않게(Node도 때가 된 시계를 한꺼번에 부른다) */
  let due = 0;
  const arm = (): void => {
    if (armed || !queue.length) return;
    armed = true;
    if (due > 0 || (run < RUN && !busy())) next(step);
    else {
      run = 0;
      setT(() => {
        due = queue.length;
        step();
      }, 1);
    }
  };
  /** 하나를 부른다. 사이에 약속이 이어진 것들이 돌게 한 차례에 하나씩 */
  const step = (): void => {
    armed = false;
    while (queue[0]?.gone) {
      queue.shift();
      due--;
    }
    if (!queue.length) {
      due = 0;
      return;
    }
    let met = false;
    for (const look of [...looks]) if (look()) met = true;
    if (met) return arm();
    const s = queue.shift()!;
    s.gone = true;
    due--;
    run++;
    arm();
    s.fn(...s.args);
  };

  g.setTimeout = (fn: unknown, ms?: number, ...args: unknown[]): unknown => {
    if (typeof fn !== 'function' || Number(ms) > 1) return setT(fn, ms, ...args);
    const s = new Soon(fn as Method, args);
    queue.push(s);
    arm();
    return s;
  };
  g.clearTimeout = (id?: unknown): void => {
    if (id instanceof Soon) id.gone = true;
    else clearT(id);
  };
  return (g[KEY] = { looks });
}
