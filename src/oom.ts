/**
 * 기기 메모리가 모자라 난 오류인지(269차 — 사용자 정책: 처리는 로컬이니 파일 크기로 거절하거나 자르지 않고, 기기가 못 잡으면 메모리 부족으로 안내).
 * 해석기는 이 오류를 「읽지 못했습니다」·「만들지 못했습니다」·앞부분만 읽음(손상)·「객체가 너무 깊게 겹쳤습니다」로 감싸지 않고 그대로 던지고,
 * 해석 워커는 영어 원문 대신 이미 있는 메모리 글로 답한다(worker/parse.worker.ts).
 * 꼴: 큰 배열·버퍼를 잡지 못함(V8 「Array buffer allocation failed」·「Invalid array length」·「Invalid typed array length」·「Invalid string length」,
 * Safari 「Out of memory」·「Array size is not a small enough positive integer」, Firefox 「allocation size overflow」·「out of memory」 — 글로 던지기도 한다),
 * 결과를 옮기다 모자람(DataCloneError 「Data cannot be cloned, out of memory」). 호출 스택 넘침(RangeError 「Maximum call stack size exceeded」)은 메모리가 아니다(깊은 파일)
 */
const OUT_OF_MEMORY = /allocation failed|out of memory|invalid (typed )?array length|invalid string length|not a small enough positive integer|allocation size overflow/i;
/** 음수 길이(V8 `new Uint8Array(-1)` → 「Invalid typed array length: -1」)는 메모리와 상관없이 늘 던지는 망가진 파일의 쓰레기 길이라 메모리가 아니다(앞부분 살리기·손상 알림 길로). 숫자 없는 꼴·양수 길이는 메모리로 둔다 */
const NEGATIVE_LENGTH = /invalid (typed )?array length: -\d/i;

export function isOutOfMemory(e: unknown): boolean {
  const text = e instanceof Error ? e.message : typeof e === 'string' ? e : '';
  return OUT_OF_MEMORY.test(text) && !NEGATIVE_LENGTH.test(text);
}
