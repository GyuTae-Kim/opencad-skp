/**
 * 365차: STEP 360차에서 온 꼴 — 해석 중 크게 미리 잡은 형식 배열을 끝에 subarray로 잘라 문서·장면이 쥐면, 잘린 보기가 큰 버퍼 전체를 문서가 사는 동안 쥔다.
 * 해석 워커가 결과를 창으로 옮길 때도(collectTransfers — 보기마다 그 버퍼를 통째로 옮긴다) 남는 자리까지 창으로 건너가 그대로 남는다.
 * SKP 판정(365차): src의 `subarray(0, …)` 열 자리는 모두 잠깐 쓰는 보기이거나 꼭 맞게 옮겨 담는 자리라 고친 것 0 —
 *   길이를 모르고 쌓는 장면 배열·면/모서리 표는 Grow.done이 꼭 맞는 길이로 줄이고(ArrayBuffer.prototype.transfer — 없으면 복사한 뒤 큰 버퍼를 놓음),
 *   통째 풀기는 out.slice, 저장 항목은 data.slice, 범위 읽기 덩이(256 KiB)의 보기는 항목을 꺼낼 때 복사되고, 옛 판 렌더링 덩어리 값도 slice,
 *   풀기 워커의 끝 조각(1 MiB 블록의 앞 n바이트를 블록째 옮김)은 해석 워커가 곧바로 제 버퍼에 옮겨 담는다(modelstream push·out.set — 쥐지 않음).
 * 이 시험은 그 판정이 깨지지 않게 지킨다:
 * (가) 실제 해석 결과(예제 파일 — 저장·DEFLATE 꾸러미 × 통째 읽기·풀면서 읽기, 해석 워커와 같은 선택)에 큰 모형 줄이기(packSceneAttribs)까지 지난 값에서,
 *     옮김 목록(collectTransfers)의 버퍼마다 그 버퍼를 보는 배열이 덮는 바이트가 버퍼 길이와 같다(남는 바이트 0).
 * (나) 쌓기(Grow.done)·줄이기(resizeTyped — 옮김 길·복사 길)·통째 풀기(inflateRaw — 원래 크기를 모르거나 크게 알 때도)가 내는 배열은 제 버퍼를 꼭 맞게 쥔다.
 * 무늬 손질(prepareSceneTextures — OffscreenCanvas)은 Node에 없어 (가)에서 빠진다(손질한 그림은 캔버스가 새로 만든 버퍼).
 */
import { describe, expect, it } from 'vitest';
import { sampleSkpBytes } from '../src/app/sample';
import { collectTransfers } from '../src/app/protocol';
import { skpFileToScene } from '../src/index';
import { pumpInflate } from '../src/modelstream';
import { packSceneAttribs } from '../src/worker/pack';
import { F32, U32, U8, resizeTyped } from '../src/grow';
import { inflateRaw } from '../src/inflate';
import { nodeDeflate } from './build';

interface Held {
  where: string;
  spans: [number, number][];
}

/** 값 안의 ArrayBuffer마다 그 버퍼를 보는 배열이 덮는 자리(일반 객체·배열·Map·Set을 따라 들어가고, 같은 객체는 한 번만 — collectTransfers와 같은 길) */
function heldBuffers(value: unknown): Map<ArrayBuffer, Held> {
  const out = new Map<ArrayBuffer, Held>();
  const seen = new Set<object>();
  const stack: [unknown, string][] = [[value, '결과']];
  const note = (b: ArrayBuffer, from: number, to: number, where: string): void => {
    const h = out.get(b);
    if (h) h.spans.push([from, to]);
    else out.set(b, { where, spans: [[from, to]] });
  };
  while (stack.length) {
    const [v, where] = stack.pop()!;
    if (v === null || typeof v !== 'object' || seen.has(v)) continue;
    seen.add(v);
    if (v instanceof ArrayBuffer) {
      note(v, 0, v.byteLength, where);
      continue;
    }
    if (ArrayBuffer.isView(v)) {
      if (v.buffer instanceof ArrayBuffer) note(v.buffer, v.byteOffset, v.byteOffset + v.byteLength, where);
      continue;
    }
    if (v instanceof Blob) continue;
    if (v instanceof Map) {
      for (const [k, x] of v) {
        stack.push([k, `${where}.열쇠`]);
        stack.push([x, `${where}.값`]);
      }
      continue;
    }
    if (v instanceof Set) {
      for (const x of v) stack.push([x, `${where}[]`]);
      continue;
    }
    if (Array.isArray(v)) {
      v.forEach((x, i) => {
        if (x !== null && typeof x === 'object') stack.push([x, `${where}[${i}]`]);
      });
      continue;
    }
    for (const [k, x] of Object.entries(v)) if (x !== null && typeof x === 'object') stack.push([x, `${where}.${k}`]);
  }
  return out;
}

/** 자리들이 덮는 바이트 수(겹친 자리는 한 번) */
function covered(spans: readonly [number, number][]): number {
  const s = [...spans].sort((a, b) => a[0] - b[0]);
  let n = 0;
  let end = -1;
  for (const [a, b] of s) {
    if (b <= end) continue;
    n += b - Math.max(a, end);
    end = b;
  }
  return n;
}

describe('365차 잘린 보기가 큰 버퍼를 쥐지 않는다(STEP 360차 꼴)', () => {
  const stored = sampleSkpBytes();
  const deflated = sampleSkpBytes(nodeDeflate);
  const cases: [string, Uint8Array, number][] = [
    ['저장 꾸러미 · 통째 읽기', stored, Number.POSITIVE_INFINITY],
    ['DEFLATE 꾸러미 · 통째 읽기', deflated, Number.POSITIVE_INFINITY],
    ['DEFLATE 꾸러미 · 풀면서 읽기', deflated, 0],
  ];

  it.each(cases)('(가) %s — 옮김 목록의 버퍼마다 남는 바이트 0', async (what, bytes, streamMin) => {
    const r = await skpFileToScene(new Blob([bytes as BlobPart]), { name: 'slack365.skp', outline: true, extras: true, smooth: true, streamMin, inflate: pumpInflate });
    // 해석 워커와 같게: PBR 그림은 화면 쪽 그림 목록에서 빼고(장면 무늬가 같은 배열을 든다), 큰 모형 줄이기를 지난 장면을 넘긴다
    if (r.images) delete (r.images as { pbr?: unknown }).pbr;
    const packed = packSceneAttribs(r.scene);
    const result = { scene: r.scene, images: r.images, ms: 0 };
    const moved = collectTransfers(result).filter((b): b is ArrayBuffer => b instanceof ArrayBuffer);
    const held = heldBuffers(result);
    const bad: string[] = [];
    let total = 0;
    for (const b of moved) {
      const h = held.get(b);
      total += b.byteLength;
      if (!h) {
        bad.push(`옮기는 버퍼 ${b.byteLength} B를 보는 배열이 없음`);
        continue;
      }
      const slack = b.byteLength - covered(h.spans);
      if (slack) bad.push(`${h.where}: 버퍼 ${b.byteLength} B 가운데 ${slack} B를 아무 배열도 보지 않음(잘린 보기가 큰 버퍼를 쥠)`);
    }
    if (moved.length < 20) bad.push(`옮기는 버퍼 ${moved.length}개 — 예제 장면·그림이 다 오지 않음`);
    if (!r.images?.materials.length) bad.push('재질 그림이 없음 — 그림 길을 보지 못함');
    console.info(`남는365 | ${what} | 옮기는 버퍼 ${moved.length}개 · ${total} B · 줄인 법선 ${packed.normals}·무늬 좌표 ${packed.uvs} | 남는 바이트 어김 ${bad.length}`);
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });

  it('(나) 쌓기·줄이기·통째 풀기가 내는 배열은 제 버퍼를 꼭 맞게 쥔다', () => {
    const bad: string[] = [];
    const fit = (what: string, a: ArrayBufferView): void => {
      if (a.byteOffset !== 0 || a.byteLength !== a.buffer.byteLength) bad.push(`${what}: 배열 ${a.byteLength} B · 버퍼 ${a.buffer.byteLength} B`);
    };
    const fill = <T extends ArrayBufferView>(g: { push(v: number): void; done(): T }): T => {
      for (let i = 0; i < 1000; i++) g.push(i % 200);
      return g.done();
    };
    fit('F32 쌓기', fill(new F32(4)));
    fit('U32 쌓기', fill(new U32(4)));
    fit('U8 쌓기', fill(new U8(4)));
    const grown = (): Float32Array => new Float32Array(4096).fill(1, 0, 1000);
    fit('resizeTyped 옮김 길로 줄이기', resizeTyped(grown(), 1000, 1000, Float32Array, true));
    fit('resizeTyped 복사 길로 줄이기(transfer가 없는 브라우저)', resizeTyped(grown(), 1000, 1000, Float32Array, false));
    const raw = new Uint8Array(50_000).map((_, i) => (i * 7) % 13);
    const comp = nodeDeflate(raw);
    for (const expected of [raw.length, 0, raw.length * 3]) {
      const out = inflateRaw(comp, expected);
      expect(out).toEqual(raw);
      fit(`inflateRaw(원래 크기 ${expected})`, out);
    }
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });
});
