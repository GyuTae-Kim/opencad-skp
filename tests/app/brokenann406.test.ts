/**
 * 406차(작업자가 고름 — NC 388차 꼴: 읽지 못한 값을 경고 없이 건너뛰는 길): 장면 쌓기(scene.ts collectAnnotations)는 점·방향이
 * 그릴 수 없는 값(NaN·무한 — 두 읽기(vffannot dimPoint·readGuidePoint, mfcannot)는 저장된 좌표 칸을 유한 검사 없이 넘기고, 놓는 행렬로
 * 넘쳐도 무한)인 치수·보조선·보조점을 목록·그림에서 경고 없이 뺐다 — 단면 평면만 392~394차가 「깨진 단면」으로 경고했다.
 * 이제 같은 꼴로 사전에 이미 있는 원문 「깨진 치수/보조선/보조점을 건너뛰었습니다」를 한 번씩 낸다(멀쩡한 주석·차례는 그대로).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { SkpDimension, SkpEntities, SkpGuide, SkpModel } from '../../src/model';
import { buildSceneParts } from '../../src/scene';
import { edgesFrom, facesFrom } from '../../src/entities';
import { skpToScene } from '../../src/index';
import { mfcFile, squareEntities } from '../mfcwrite';

const DIM = '깨진 치수를 건너뛰었습니다';
const LINE = '깨진 보조선을 건너뛰었습니다';
const POINT = '깨진 보조점을 건너뛰었습니다';
const BROKEN = [DIM, LINE, POINT];

const at = (x: number, s = 1): Float64Array => Float64Array.from([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, x, 0, 0, 1]);

function ents(o: Partial<SkpEntities> = {}): SkpEntities {
  return { points: new Float64Array(), faces: facesFrom([]), edges: edgesFrom([]), instances: [], ...o };
}

function model(root: SkpEntities, defs: [number, SkpEntities][] = []): SkpModel {
  return {
    materials: new Map(),
    layers: new Map([[1, 'Layer0']]),
    defaultLayer: 1,
    definitions: new Map(defs.map(([id, e]) => [id, { id, name: `정의 ${id}`, entities: e }])),
    root,
    counts: { vertices: 0, edges: 0, faces: 0, instances: 0 },
    warnings: [],
  };
}

const lin = (start: number[] | undefined, end: number[] | undefined, text = ''): SkpDimension => {
  const d: SkpDimension = { kind: 'linear', text, flags: 0, measureAxis: [1, 0, 0] };
  if (start) d.start = start as [number, number, number];
  if (end) d.end = end as [number, number, number];
  return d;
};
const rad = (center: number[] | undefined, arcPoint: number[] | undefined, text = ''): SkpDimension => {
  const d: SkpDimension = { kind: 'radial', text, flags: 0 };
  if (center) d.center = center as [number, number, number];
  if (arcPoint) d.arcPoint = arcPoint as [number, number, number];
  return d;
};
const gl = (point: number[], direction: number[]): SkpGuide => ({ kind: 'line', flags: 0, point: point as [number, number, number], direction: direction as [number, number, number] });
const gp = (point: number[]): SkpGuide => ({ kind: 'point', flags: 0, point: point as [number, number, number] });

const GOOD_DIMS = (): SkpDimension[] => [lin([0, 0, 0], [10, 0, 0], 'a'), rad([0, 0, 0], [5, 0, 0], 'r')];
const GOOD_GUIDES = (): SkpGuide[] => [gl([0, 5, 0], [1, 0, 0]), gp([3, 4, 5])];

const count = (w: readonly string[], s: string): number => w.filter((x) => x === s).length;
const brokenOf = (w: readonly string[]): number[] => BROKEN.map((s) => count(w, s));
const dimTexts = (p: ReturnType<typeof buildSceneParts>): string[] => (p.dimensions ?? []).map((d) => d.text);
const guideIds = (p: ReturnType<typeof buildSceneParts>): number => p.annotationItems?.guides.length ?? 0;

describe('406차 그릴 수 없는 점·방향의 치수·보조선·보조점', () => {
  it('깨진 치수(선형 시작·끝 NaN·무한·없음, 반지름 중심·호 점 NaN·없음)는 빼고 「깨진 치수」 경고 한 번 — 멀쩡한 치수는 그대로', () => {
    const bad = [
      lin([NaN, 0, 0], [10, 0, 0]),
      lin([0, 0, 0], [Infinity, 0, 0]),
      lin(undefined, [10, 0, 0]),
      rad([0, NaN, 0], [5, 0, 0]),
      rad([0, 0, 0], undefined),
    ];
    for (const b of bad) {
      const p = buildSceneParts(model(ents({ dimensions: [...GOOD_DIMS(), b] })), new Map(), 1);
      expect(dimTexts(p), JSON.stringify(b)).toEqual(['a', 'r']);
      expect(brokenOf(p.warnings), JSON.stringify(b)).toEqual([1, 0, 0]);
    }
  });

  it('놓는 행렬로 넘친 치수(배율 2 컴포넌트 안 끝 1e308 — 세계 좌표 무한)도 깨진 치수로 경고, 같은 정의를 여러 번 놓아도 경고는 한 번', () => {
    const inner = ents({ dimensions: [lin([0, 0, 0], [1e308, 0, 0], 'in')] });
    const root = ents({
      dimensions: GOOD_DIMS(),
      instances: [
        { definition: 50, matrix: at(0, 2), flags: 0 },
        { definition: 50, matrix: at(5, 2), flags: 0 },
      ],
    });
    const p = buildSceneParts(model(root, [[50, inner]]), new Map(), 1);
    expect(dimTexts(p)).toEqual(['a', 'r']);
    expect(brokenOf(p.warnings)).toEqual([1, 0, 0]);
  });

  it('깨진 보조선(방향 0 길이·NaN, 기준점 NaN)·깨진 보조점(자리 NaN·무한)은 빼고 저마다 경고 한 번', () => {
    const cases: [SkpGuide, number[]][] = [
      [gl([0, 0, 0], [0, 0, 0]), [0, 1, 0]],
      [gl([0, 0, 0], [NaN, 1, 0]), [0, 1, 0]],
      [gl([NaN, 0, 0], [1, 0, 0]), [0, 1, 0]],
      [gp([NaN, 0, 0]), [0, 0, 1]],
      [gp([0, -Infinity, 0]), [0, 0, 1]],
    ];
    for (const [g, want] of cases) {
      const p = buildSceneParts(model(ents({ guides: [...GOOD_GUIDES(), g, g] })), new Map(), 1);
      expect(guideIds(p), JSON.stringify(g)).toBe(2);
      expect(brokenOf(p.warnings), JSON.stringify(g)).toEqual(want);
    }
  });

  it('멀쩡한 주석만이면 깨진 경고 0 — 치수·보조선 차례 그대로', () => {
    const p = buildSceneParts(model(ents({ dimensions: GOOD_DIMS(), guides: GOOD_GUIDES() })), new Map(), 1);
    expect(dimTexts(p)).toEqual(['a', 'r']);
    expect(guideIds(p)).toBe(2);
    expect(brokenOf(p.warnings)).toEqual([0, 0, 0]);
  });

  it('파일 길(2020 이하 — 보조점 자리 NaN)도 장면 경고에 「깨진 보조점」', () => {
    const open = (point: [number, number, number]) =>
      skpToScene(mfcFile({ schemas: 'v18', root: squareEntities({ guides: [{ kind: 'point', point }] }) }), { name: 'g.skp' });
    expect(count(open([NaN, 0, 0]).warnings ?? [], POINT)).toBe(1);
    expect(count(open([1, 2, 3]).warnings ?? [], POINT)).toBe(0);
  });

  it('정적 가드: 치수·보조선 고리에 경고 셈 없이 값 검사로 건너뛰는 줄 0(숨김 keepLines만)', () => {
    const src = readFileSync(new URL('../../src/scene.ts', import.meta.url), 'utf8');
    const a = src.indexOf('for (const d of ents.dimensions ?? [])');
    const b = src.indexOf('for (const sp of ents.sections ?? [])');
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    const skips = src
      .slice(a, b)
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => /\)\s*continue;$/.test(l));
    expect(skips).toEqual(['if (!keepLines(hidden)) continue;']);
  });
});
