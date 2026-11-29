/**
 * model.dat 풀기 워커(49차): 해석 워커가 띄워 큰 2021+ 모형의 압축된 model.dat를 맡긴다. 파일에서 덩이씩 읽어 내장 풀기로 풀고
 * 풀린 바이트를 모아 해석 워커로 넘긴다 — 풀기와 객체 읽기가 두 스레드에서 겹친다(src/inflatepipe.ts)
 */
import { serveInflate } from '../inflatepipe';

const ctx = self as unknown as DedicatedWorkerGlobalScope;
serveInflate(ctx);

// 256차: 해석 워커가 보낸 메시지를 풀지 못하면(messageerror — 시작·더 보내라 알림이 오지 않아 풀기가 멈춘다) 던져 해석 워커 쪽 Worker의 error 사건으로
// (inflatepipe.ts pipeInflate — 조각을 받기 전이면 같은 스레드에서 처음부터, 받은 뒤면 실패)
ctx.onmessageerror = () => {
  throw new Error('messageerror');
};
