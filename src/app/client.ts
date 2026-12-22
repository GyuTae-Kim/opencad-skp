/**
 * 해석 워커 손님: 파일(Blob·File)을 워커로 넘기고, 진행률을 받아 결과 장면을 돌려받는다. 결과에는 뒤따라 오는 파일 내용 지문의
 * 약속(print)을 붙인다. 워커는 처음 쓸 때 만들고 하나를 계속 쓴다. 워커가 죽으면 기다리던 요청을 모두 실패로(지문은 null로) 끝내고
 * 다음에 새로 만든다.
 * 34차: 큰 모형(워커가 결과에 separatePrint를 단다)은 결과를 받자마자 해석 워커를 끝낸다. 그 워커의 heap과 해석하며 남긴 쓰레기(다음 GC까지
 * 남던 배열 — 165 MB 표본에서 화면이 장면을 올리는 동안 렌더러 프로세스 메모리 최고치의 2할)를 한꺼번에 놓고, 지문은 해석기를 싣지 않은
 * 작은 지문 워커(worker/print.worker.ts)가 구한다. 다음 열기는 새 해석 워커로 한다.
 *
 * 삼각형 파일(mesh — SKP STL 변환 쪽): 파일을 넘기면 워커가 앱 열기와 같은 길로 해석해 STL·OBJ·GLB 바이트만 돌려준다(장면·지문은 오지 않는다).
 * 취소·워커 멈춤·오류는 열기와 같은 길이다(보내기도 open과 한 길 — send).
 */
import type { CompareAnswer, CompareRequest, DeferNotice, MeshRequest, MeshResult, MeshScope, ObjNames, ParseRequest, ParseResponse, ParseResult, PrintRequest, SaveFormat } from './protocol';

interface Pending {
  /** 열기(open)는 ParseResult, 삼각형 파일(mesh)은 MeshResult, 앞 판과 견주기(compare)는 CompareAnswer */
  resolve: (r: ParseResult & MeshResult & CompareAnswer) => void;
  reject: (e: Error) => void;
  progress?: ((fraction: number, stage: string) => void) | undefined;
  /** 결과를 받은 뒤 지문을 기다린다(이때도 pending에 남는다) */
  print?: (digest: ArrayBuffer | null) => void;
  /** 지문을 따로 구할 때 줄 파일 */
  file: Blob;
  /** 지문을 구하는 지문 워커(큰 모형 — 해석 워커가 죽어도 이 요청의 지문은 그대로 기다린다) */
  printer?: Worker;
}

export class ParseClient {
  private worker: Worker | null = null;
  private seq = 0;
  /** 결과나 지문을 기다리는 요청 */
  private pending = new Map<number, Pending>();

  /**
   * 파일 해석(Blob은 복사 없이 넘어간다). textureLimit: 워커가 푸는 무늬 그림의 긴 변 한도.
   * defer(62차): 놓기 조각 받기 — 받으면 이 열기의 워커에 알린다(DeferNotice — 그 뒤에만 워커가 큰 모형의 색 바꾸기를 첫 그림 뒤로 미룬다. 받지 못하면 알리지 않는다).
   * 결과의 print는 파일 내용 SHA-256(워커가 결과 뒤에 구해 보낸다 — 못 구했거나 워커가 멈추면 null)
   */
  open(name: string, file: Blob, progress?: (fraction: number, stage: string) => void, opts: { textureLimit?: number; defer?: Promise<unknown> } = {}): Promise<ParseResult> {
    const req: Omit<ParseRequest, 'id'> = { type: 'open', name, file };
    if (opts.textureLimit) req.textureLimit = opts.textureLimit;
    return this.send<ParseResult>(req, progress, (w) =>
      opts.defer?.then(
        () => w.postMessage({ type: 'defer' } satisfies DeferNotice),
        () => undefined,
      ),
    );
  }

  /**
   * 파일 하나를 해석해 워커 안에서 STL(이진)·OBJ·GLB 바이트로(SKP STL 변환 쪽 — Blob은 복사 없이 넘어간다). 장면·지문은 넘어오지 않고 워커에도 남지 않는다.
   * 오류·취소·워커 멈춤은 open과 같은 길(cancel·dispose가 이 요청도 실패로 끝낸다). scope: 앱 화면에서 고른 범위(559차)
   */
  mesh(name: string, file: Blob, format: SaveFormat, progress?: (fraction: number, stage: string) => void, names?: ObjNames, scope?: MeshScope, edges?: boolean): Promise<MeshResult> {
    return this.send<MeshResult>({ type: 'mesh', name, file, format, ...(names ? { names } : {}), ...(scope ? { scope } : {}), ...(edges ? { edges } : {}) }, progress);
  }

  /** 561차: 앞 판(file)과 지금 문서의 파일(now)을 워커 안에서 견준다(src/compare.ts). 두 모형은 워커에 남지 않는다 */
  compare(name: string, file: Blob, now: Blob, nowName: string, progress?: (fraction: number, stage: string) => void): Promise<CompareAnswer> {
    return this.send<CompareAnswer>({ type: 'compare', name, file, now, nowName }, progress);
  }

  /** 파일을 넘기는 요청 하나(열기·삼각형 파일·견주기). after: 보낸 뒤 그 워커에 할 일(열기의 놓기 조각 알림) */
  private send<R>(body: Omit<ParseRequest, 'id'> | Omit<MeshRequest, 'id'> | Omit<CompareRequest, 'id'>, progress?: (fraction: number, stage: string) => void, after?: (w: Worker) => unknown): Promise<R> {
    let w: Worker;
    try {
      w = this.ensure();
    } catch (e) {
      return Promise.reject(e instanceof Error ? e : new Error(String(e)));
    }
    const id = ++this.seq;
    return new Promise<R>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as Pending['resolve'], reject, progress, file: body.file });
      const req = { id, ...body } as ParseRequest | MeshRequest | CompareRequest;
      try {
        w.postMessage(req);
      } catch (e) {
        this.pending.delete(id);
        reject(e instanceof Error ? e : new Error(String(e)));
      }
      after?.(w);
    });
  }

  /**
   * 진행 중인 해석을 멈춘다(워커를 끝내고 기다리던 요청은 실패로). 다음 open에서 워커를 새로 만든다. 지문만 기다리면 그대로 둔다.
   * 273차: 지문 워커가 따로 구하는 지문(열려 있는 큰 모형 문서의 것)도 그대로 — 해석 워커가 죽었을 때와 같은 길(fail(e, false)).
   * 전에는 새 파일 「취소」·Esc가 그 지문 워커까지 끝내 열린 문서의 지문이 null(그 문서의 안내를 기억하지 못함)이었다
   */
  cancel(): void {
    if (![...this.pending.values()].some((p) => !p.print)) return;
    this.fail(new Error('해석을 멈췄습니다'), false);
    this.worker?.terminate();
    this.worker = null;
  }

  dispose(): void {
    const printers = [...this.pending.values()].map((p) => p.printer);
    this.fail(new Error('해석을 멈췄습니다'));
    for (const pw of printers) pw?.terminate();
    this.worker?.terminate();
    this.worker = null;
  }

  private ensure(): Worker {
    if (this.worker) return this.worker;
    // 305차: 출처가 불투명하면(다른 웹페이지가 sandbox에 allow-same-origin 없이 넣음) 모듈 워커를 받을 수 없다(같은 출처만) — 브라우저 영어 오류
    // (「Failed to construct 'Worker'…」·사건이면 303차 조각 받기 실패 — 새로 고침 안내) 대신 사전 글로
    if (globalThis.origin === 'null') throw new Error('이 앱을 넣은 웹페이지가 파일 읽기를 막았습니다. 앱을 따로 열어 여세요.');
    const w = new Worker(new URL('../worker/parse.worker.ts', import.meta.url), { type: 'module', name: 'opencad-skp-parse' });
    /** 303차: 이 워커에서 응답을 받았는지(아래 error 가르기) */
    let heard = false;
    w.onmessage = (ev: MessageEvent<ParseResponse>) => {
      heard = true;
      const m = ev.data;
      const p = this.pending.get(m.id);
      if (!p) return;
      if (m.type === 'progress') {
        p.progress?.(m.fraction, m.stage);
        return;
      }
      // 결과에는 뒤따라 올 지문의 약속을 붙이고 지문까지 기다린다. 273차: 화면이 보이지 않고 버린 결과(「취소」·밀림·옛 판·빈 장면)는 dropPrint로
      // 지문을 버린다(지문 워커를 끝냄 — 전에는 그만둔 큰 파일의 지문을 끝까지 구했다: 결과를 받은 요청은 cancel 밖)
      if (m.type === 'done') {
        p.resolve({ ...m.result, print: new Promise((r) => (p.print = r)), dropPrint: () => this.end(m.id, p, null) } as Parameters<Pending['resolve']>[0]);
        if (m.separatePrint) this.printApart(m.id, p, w);
        return;
      }
      this.pending.delete(m.id);
      if (m.type === 'print') p.print?.(m.digest);
      // 삼각형 파일·견주기는 결과가 끝(지문이 뒤따르지 않는다)
      else if (m.type === 'mesh' || m.type === 'compare') p.resolve(m.result as Parameters<Pending['resolve']>[0]);
      else if (m.type === 'error') p.reject(new Error(m.message));
    };
    // 256차: 워커가 보낸 메시지를 풀지 못해도(messageerror — 그 응답은 오지 않는다) 죽었을 때와 같은 길로(기다리던 요청을 오류로 — 여는 중 덮개가 남지 않게)
    // 303차: 응답 하나 없이 글 없는 error는 워커 스크립트를 받지 못한 것이다(새 판 배포 뒤 옛 탭이 옛 워커 조각을 찾아 404·연결 끊김 — 브라우저는 글 없는 사건만 준다).
    // 조각 받기 실패 글(core.ts isChunkLoadError가 알아본다 — 앱이 새로 고침 안내)로 — 전에는 메모리 글이라 같은 파일을 다시 열어도 같은 실패였다
    w.onerror = w.onmessageerror = (ev: Event) => {
      ev.preventDefault();
      // 341차: 끈 워커(「취소」·뒤 열기·큰 모형 결과 뒤)·이미 오류로 끝낸 워커(error·messageerror가 함께 온 둘째)의 늦은 사건은 버린다 — 그 워커의 요청은 끌 때
      // 이미 끝냈다. 전에는 같음 확인이 없어 그 사이 새 워커로 시작한 뒤 열기의 요청까지 오류로 끝내 뒤 파일 위에 「파일을 열지 못했습니다」가 떴다(NC 327차 꼴)
      if (this.worker !== w) return;
      const lost = !heard && ev.type === 'error' && 'Importing a module script failed (parse worker)';
      this.fail(new Error((ev as ErrorEvent).message || lost || '해석 워커가 멈췄습니다(메모리가 모자랄 수 있습니다)'), false);
      w.terminate();
      this.worker = null;
    };
    this.worker = w;
    return w;
  }

  /**
   * 큰 모형의 지문(34차): 해석 워커에 기다리는 다른 요청(앞 파일의 지문 등)이 없으면 그 워커를 곧바로 끝내고(다음 열기는 새 워커),
   * 지문은 지문 워커에 묻는다. 지문을 받거나 지문 워커가 죽으면(null) 그 워커를 끝낸다
   */
  private printApart(id: number, p: Pending, w: Worker): void {
    if (this.worker === w && this.pending.size === 1) {
      w.terminate();
      this.worker = null;
    }
    const end = (digest: ArrayBuffer | null): void => this.end(id, p, digest);
    let pw: Worker;
    try {
      pw = new Worker(new URL('../worker/print.worker.ts', import.meta.url), { type: 'module', name: 'opencad-skp-print' });
    } catch {
      end(null);
      return;
    }
    p.printer = pw;
    pw.onmessage = (ev: MessageEvent<ParseResponse>) => {
      const m = ev.data;
      if (m && m.type === 'print' && m.id === id) end(m.digest);
    };
    pw.onerror = pw.onmessageerror = (ev: Event) => {
      ev.preventDefault();
      end(null);
    };
    const req: PrintRequest = { id, type: 'print', file: p.file };
    try {
      pw.postMessage(req);
    } catch {
      end(null);
    }
  }

  /** 지문을 끝낸다(받음·지문 워커가 죽음·273차 버린 결과는 null): 지문 워커를 끝내고, 아직 기다리던 요청이면 지문 약속을 한 번 푼다 */
  private end(id: number, p: Pending, digest: ArrayBuffer | null): void {
    p.printer?.terminate();
    if (this.pending.get(id) !== p) return;
    this.pending.delete(id);
    p.print?.(digest);
  }

  /** 기다리던 요청을 실패로(지문은 null로). printers가 false면 지문 워커가 구하는 요청은 그대로 둔다(해석 워커만 죽었을 때) */
  private fail(e: Error, printers = true): void {
    const all = [...this.pending].filter(([, p]) => printers || !p.printer);
    for (const [id] of all) this.pending.delete(id);
    // 결과를 받은 요청은 지문이 null로, 나머지는 실패로(받은 약속에 reject는 아무 일도 하지 않는다)
    for (const [, p] of all) {
      p.print?.(null);
      p.reject(e);
    }
  }
}
