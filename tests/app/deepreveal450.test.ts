/**
 * 450차(449차가 코드 읽기로 남긴 것 (1) — 장면에서 다시 보이는 숨김 인스턴스의 깊이 상한, 가드).
 * src/scene.ts의 reveal(모형에서 숨겼지만 어떤 장면에서 보이는 인스턴스를 그 장면용 묶음에 한 번 더 쓰는 길)은 MAX_DEPTH(64)에서
 * 셈 없이 돌아간다. 그 장면으로 바꾸면 상한 아래 맨 끝 형상이 경고 없이 빠지는지 센다.
 * reveal은 숨긴 형상(extras)과 모델 트리가 있을 때만 돈다 — 그때는 본 그리기 길도 같은 숨김 인스턴스 안으로 같은 깊이로 내려가
 * 상한에서 셈(cycles)을 하나 올린다. 그래서 reveal이 따로 세지 않아도 경고가 하나 나와야 하고, 두 번 세면 안 된다.
 * 449차 사슬(정의 n겹 — 자기 품기 아님, 겹마다 x로 10씩 옮김, 맨 끝 정의에 면 하나)의 뿌리 배치를 모형에서 숨기고(깃발 7)
 * 장면 하나에서만 보이게(장면 깃발 모두 — 숨긴 개체 쓰기 포함, 그 장면의 숨김 목록 비움) 하여 장면이 있을 때·없을 때를 견준다:
 * - 64겹(상한 안, 대조): 장면이 있으면 reveal이 맨 끝 면·모서리를 제자리(x ≥ 640)에 한 번 더 써 그런 배열이 늘고, 「너무 깊은」 경고가 없다.
 * - 65겹: 장면이 있어도 맨 끝 형상은 어디에도 들어가지 않고(x ≥ 640 배열 0), 그 빠짐은 본 그리기 길과 같은 경고 셈 하나에 든다.
 * - 숨긴 형상(extras)을 끄면 reveal 묶음은 깊이와 상관없이 만들지 않는다(64·65겹 모두 형상 0·경고 없음 — 대조).
 */
import { describe, expect, it } from 'vitest';
import type { SkpMaterialInfo } from '../../src/materials';
import { readModelDat } from '../../src/model';
import { buildSceneParts, type SceneParts } from '../../src/scene';
import { edge, entities, face, instance, modelDat, vertex } from '../build';

const NO_MATS = new Map<string, SkpMaterialInfo>();

/** x로 dx 옮기는 배치(3×3 + 옮김 + 배율) */
const move = (dx: number): number[] => [1, 0, 0, 0, 1, 0, 0, 0, 1, dx, 0, 0, 1];

/** 정점 4·모서리 4·면 1(z = 0 위 10×10 네모) */
function quad(id: number): { vertices: Uint8Array[]; edges: Uint8Array[]; faces: Uint8Array[] } {
  const P: [number, number, number][] = [
    [0, 0, 0],
    [10, 0, 0],
    [10, 10, 0],
    [0, 10, 0],
  ];
  return {
    vertices: P.map((p, i) => vertex(id + i, ...p)),
    edges: [0, 1, 2, 3].map((i) => edge(id + 4 + i, id + i, id + ((i + 1) % 4))),
    faces: [face(id + 8, [0, 0, 1, 0], [[0, 1, 2, 3].map((i) => [id + 4 + i, false] as [number, boolean])])],
  };
}

/** 숨긴 뿌리 배치의 영속 id(장면 숨김 목록이 가리키는 값) */
const PID = 4242;

/**
 * 정의 n겹 사슬 — 뿌리 배치는 모형에서 숨김(깃발 7). page면 그 배치를 다시 보이는 장면 하나를 둔다
 * (장면 깃발은 모든 깃발 — 숨긴 개체 쓰기 포함, 그 장면의 숨김 목록은 비어 있음). 모델 트리를 함께 만든다(reveal은 트리 노드로 잇는다).
 */
function scene(n: number, extras: boolean, page: boolean): SceneParts {
  const defs: { name: string; entities: Uint8Array }[] = [];
  for (let i = 0; i < n; i++) {
    const id = 1000 + i;
    const body = i === n - 1 ? quad(5000) : { components: [instance(3000 + i, id + 1, move(10))] };
    defs.push({ name: `사슬 ${i}`, entities: entities(id, body) });
  }
  const m = readModelDat(modelDat({ definitions: defs, root: entities(undefined, { components: [instance(13, 1000, move(10), { flags: 7 })] }) }));
  m.root.instances[0]!.pid = PID;
  if (page) m.pages = [...(m.pages ?? []), { name: '장면 1', flags: -1, hiddenIds: [] } as unknown as NonNullable<typeof m.pages>[number]];
  return buildSceneParts(m, NO_MATS, 1, { extras, outline: true });
}

/** 장면 값 안의 Float32 배열(세 수씩) 가운데 x ≥ 640 인 값이 든 배열 수 — 맨 끝 면·모서리가 제자리에 들어간 묶음 수 */
function farArrays(v: unknown): number {
  let n = 0;
  const seen = new Set<unknown>();
  const walk = (x: unknown): void => {
    if (x === null || typeof x !== 'object' || seen.has(x)) return;
    seen.add(x);
    if (x instanceof Float32Array) {
      for (let i = 0; i < x.length; i += 3)
        if (x[i]! >= 640) {
          n++;
          break;
        }
      return;
    }
    if (ArrayBuffer.isView(x)) return;
    if (x instanceof Map) {
      for (const k of x.values()) walk(k);
      return;
    }
    for (const k of Object.values(x as Record<string, unknown>)) walk(k);
  };
  walk(v);
  return n;
}

const DEEP = '자기 자신을 품거나 너무 깊은 인스턴스 1개를 건너뛰었습니다';
const deepWarnings = (p: SceneParts): string[] => p.warnings.filter((w) => w.includes('너무 깊은'));

describe('450차: 장면에서 다시 보이는 숨김 인스턴스 아래 깊이 상한(64)', () => {
  it('64겹(상한 안 — 대조): 장면이 있으면 reveal이 맨 끝 형상을 제자리에 한 번 더 쓰고 「너무 깊은」 경고가 없다', () => {
    const plain = scene(64, true, false);
    const shown = scene(64, true, true);
    expect(farArrays(plain)).toBeGreaterThan(0);
    expect(farArrays(shown)).toBeGreaterThan(farArrays(plain));
    expect(deepWarnings(plain)).toEqual([]);
    expect(deepWarnings(shown)).toEqual([]);
  });

  it('65겹: 장면이 있어도 맨 끝 형상은 들어가지 않고, 그 빠짐은 경고 셈 하나에 든다(reveal이 두 번 세지 않음)', () => {
    for (const page of [false, true]) {
      const p = scene(65, true, page);
      // 첫 셈: 맨 끝 면·모서리(x 650~660)가 든 배열 수 · 「너무 깊은」 경고
      expect(farArrays(p), `장면 ${page}`).toBe(0);
      expect(deepWarnings(p), `장면 ${page}`).toEqual([DEEP]);
    }
  });

  it('숨긴 형상을 끄면 reveal 묶음은 깊이와 상관없이 만들지 않는다(64·65겹 — 형상 0·경고 없음)', () => {
    for (const n of [64, 65]) {
      const p = scene(n, false, true);
      expect(farArrays(p), `${n}겹`).toBe(0);
      expect(p.stats.triangles, `${n}겹`).toBe(0);
      expect(deepWarnings(p), `${n}겹`).toEqual([]);
    }
  });
});
