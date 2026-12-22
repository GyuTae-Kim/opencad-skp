// @vitest-environment jsdom
/**
 * 402차(399·401차 360 꼴 — 0~360 각을 정한 소수 자리로 반올림해 0°와 같은 방향이 「360°」 글이 되는 자리)의 남은 각 글: 측정 각도 글(units.ts formatAngle).
 * 첫 셈 0 — 고칠 것 없음, 가드로 굳힘: formatAngle을 부르는 자리는 넷(측정값 칸 app.ts·측정 기록 줄 doc.ts·각도기 팁과 그림 measure.ts)이고
 * 그 각은 모두 planeAngle(measure.ts — atan2(|a×b|, a·b), 늘 0~180) 또는 각도기 결과(protractorResult 하나만 만들고 그 각도 planeAngle)다.
 * 그래서 359.95° 넘게 돈 방향은 「360.0°」가 아니라 0°와 같은 「~ 0.0°」로 보인다. 새 부르는 자리(돌림 각·방위처럼 0~360인 각)가 생기면
 * 아래 정적 셈이 깨지니, 그때 399차 northAngleText·401차 sunAzimuthText처럼 360으로 반올림되면 0으로 맞추는지 본다.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { planeAngle, protractorResult } from '../../src/app/measure';
import { DEFAULT_UNITS, formatAngle, type UnitsDisplay } from '../../src/app/units';

type V = [number, number, number];

const SRC = resolve(__dirname, '../../src');
const UNITS: UnitsDisplay = { ...DEFAULT_UNITS, anglePrecision: 1 };

const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V): V => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};
const comb = (...terms: [number, V][]): V => [0, 1, 2].map((i) => terms.reduce((s, [k, v]) => s + k * v[i]!, 0)) as V;

/** 법선 n 평면의 기준 방향 e1과 그 평면에서 e1을 θ도 돌린 방향(법선 쪽 성분을 섞어 — planeAngle이 평면에 비쳐 잼) */
function plane(n: V): { base: V; turn: (deg: number) => V } {
  const u = norm(n);
  const e1 = norm(cross(u, Math.abs(u[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
  const e2 = cross(u, e1);
  return {
    base: comb([3, e1], [-1, u]),
    turn: (deg) => comb([2 * Math.cos((deg * Math.PI) / 180), e1], [2 * Math.sin((deg * Math.PI) / 180), e2], [5, u]),
  };
}

const NORMALS: V[] = [
  [0, 0, 1],
  [1, 0, 0],
  [0.3, -0.5, 0.81],
];

/** 코드 줄(// 뒤·주석 줄 뺌) */
function codeLines(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.replace(/\/\/.*$/, ''))
    .filter((l) => !/^\s*(\*|\/\*\*?)/.test(l));
}

function tsFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? tsFiles(resolve(dir, e.name)) : e.name.endsWith('.ts') ? [resolve(dir, e.name)] : [],
  );
}

describe('402차: 측정 각도 글 — formatAngle에 드는 각은 0~180(360° 꼴 가드)', () => {
  it('평면 셋 × 0~360°를 0.01° 간격으로 돈 방향: planeAngle은 0~180이고 돈 각과 360−돈 각 가운데 작은 쪽', () => {
    const bad: string[] = [];
    for (const n of NORMALS) {
      const p = plane(n);
      for (let i = 0; i <= 36000; i++) {
        const deg = i / 100;
        const a = planeAngle(p.base, p.turn(deg), n);
        if (!(a >= 0 && a <= 180) || Math.abs(a - Math.min(deg, 360 - deg)) > 1e-6) bad.push(`${n} ${deg} → ${a}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('359.95° 넘게 돈 방향(0.0001° 간격)은 「360.0°」가 아니라 0°와 같은 「~ 0.0°」 — 0~360 모든 글에 360 0', () => {
    const p = plane(NORMALS[2]!);
    const wrap: string[] = [];
    for (let k = 1; k <= 500; k++) wrap.push(formatAngle(planeAngle(p.base, p.turn(359.95 + k / 10000), NORMALS[2]!), UNITS));
    expect(new Set(wrap)).toEqual(new Set(wrap.map((t) => (t.startsWith('~') ? '~ 0.0°' : '0.0°'))));
    expect(wrap.filter((t) => t.startsWith('~')).length).toBeGreaterThan(0);
    const all = new Set<string>();
    for (let i = 0; i <= 36000; i++) all.add(formatAngle(planeAngle(p.base, p.turn(i / 100), NORMALS[2]!), UNITS));
    expect([...all].filter((t) => !/^(~ )?\d{1,3}\.\d°$/.test(t) || Number(t.replace(/[~ °]/g, '')) > 180)).toEqual([]);
    expect([...all].filter((t) => t.includes('360'))).toEqual([]);
  });

  it('각도기 결과(protractorResult)의 각도 0~180 — 측정 기록 줄·결과 그림 글의 각', () => {
    const c: V = [10, -4, 7];
    const bad: string[] = [];
    for (const n of NORMALS) {
      const p = plane(n);
      for (let i = 0; i <= 720; i++) {
        const r = protractorResult(c, comb([1, c], [1, p.base]), comb([1, c], [1, p.turn(i / 2)]), n);
        if (!(r.angle >= 0 && r.angle <= 180)) bad.push(`${n} ${i / 2} → ${r.angle}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('정적 셈: formatAngle 부르는 자리 넷·그 각의 출처(planeAngle·각도기 결과) — 새 자리가 생기면 360 꼴을 다시 센다', () => {
    const calls: string[] = [];
    const angCalls: string[] = [];
    const liveAngles: string[] = [];
    let protractorMade = 0;
    let degFromPlane = 0;
    for (const file of tsFiles(SRC)) {
      const name = relative(SRC, file).split('\\').join('/');
      for (const line of codeLines(readFileSync(file, 'utf8'))) {
        if (/^\s*import\b/.test(line) || /function formatAngle\(/.test(line)) continue;
        for (const m of line.matchAll(/\bformatAngle\(([^,)]*)/g)) calls.push(`${name}: ${m[1]!.trim()}`);
        if (name === 'app/measure.ts') {
          for (const m of line.matchAll(/\bang\(([^)]*)\)/g)) angCalls.push(m[1]!.trim());
          for (const m of line.matchAll(/\blive = ([^;]*angle[^;]*);/gi)) liveAngles.push(m[1]!.trim());
          if (/const deg = planeAngle\(/.test(line)) degFromPlane++;
        }
        if (/kind: 'protractor',/.test(line)) {
          protractorMade++;
          expect(line).toMatch(/angle: planeAngle\(/);
        }
      }
    }
    expect(calls.sort()).toEqual(['app/app.ts: value', 'app/doc.ts: m.angle', 'app/measure.ts: deg', 'app/measure.ts: planeAngle(sub(base'].sort());
    // measure.ts의 ang(deg, 세 점)은 formatAngle(deg) — 점은 좌표 잡음 셈에만 씀(548차) — 결과 각(r.angle)과 각도기 진행 각(const deg = planeAngle(…))
    expect(angCalls.sort()).toEqual(['deg, c, base, cur', 'r.angle, r.center, r.a, r.b']);
    expect(degFromPlane).toBe(1);
    // app.ts 측정값 칸 value(kind 'angle')는 notifyLive의 각도기 갈래: planeAngle 또는 결과 각
    expect(liveAngles.sort()).toEqual(['planeAngle(sub(base, c), sub(this.hoverPoint, c), this.normal)', 'r.angle']);
    // 각도기 결과는 protractorResult 하나만 만든다(doc.ts 측정 기록의 m.angle도 이것)
    expect(protractorMade).toBe(1);
  });

  it('자기 확인: 0~360 각이 그대로 들면 359.96°는 「~ 360.0°」 — 이 꼴이 가드하는 글', () => {
    expect(formatAngle(359.96, UNITS)).toBe('~ 360.0°');
    expect(formatAngle(0.04, UNITS)).toBe('~ 0.0°');
  });
});
