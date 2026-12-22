/**
 * 424차(작업자가 고름 — 422·423차가 다음 차례로 둔 「1바이트 깃발 칸을 길이 검사 없이 읽는 다른 자리」).
 * `TlvReader.flag`는 칸이 있으면 0바이트 칸을 거짓으로, 긴 칸을 첫 바이트로 읽는다. 0바이트의 거짓이 기본값을 덮어 그림이
 * 바뀌는 자리를 src에서 모두 세니 0이었다:
 * - `.flag(`를 쓰는 자리는 모두 기본이 거짓인 칸이다(`?? false`·`!r.flag(`·참일 때만·길이 1일 때만) — 0바이트 = 칸 없음과 같은 값.
 * - 모형 기본 정렬 칸(dimAlignedText)은 0바이트면 false를 쓰지만, 화면은 `alignedText === true`일 때만 정렬해 false = 칸 없음.
 * - 기본이 참인 칸(카메라 원근·장면 애니메이션 포함)은 `.flag(`를 쓰지 않고 0바이트를 참으로 읽는다. 그림자 네 깃발은 길이 1일 때만 쓴다.
 * - 렌더링 덩어리 깃발(mfcview)은 고정 덩어리의 자리(길이 칸 없음), 장면 전환(vffcommon)은 형 있는 속성이라 상관없다.
 * 그래서 고치지 않고 이 가드로 굳힌다. 긴 칸(2바이트 넘음)을 첫 바이트로 읽는 것은 422차 결정 거리(모형 기본 정렬 칸 2바이트 초과)와
 * 같은 판단 거리라 그대로 둔다(그림자 깃발만 이미 길이 1).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { TlvReader, type TlvNode } from '../../src/tlv';
import { TAG } from '../../src/vfftags';
import { readCamera, readShadowInfo } from '../../src/vffroot';

const SRC = fileURLToPath(new URL('../../src', import.meta.url));

/** [u16 꼬리표][u32 길이][내용] */
function tlv(tag: number, body: Uint8Array = new Uint8Array()): Uint8Array {
  const out = new Uint8Array(6 + body.length);
  const dv = new DataView(out.buffer);
  dv.setUint16(0, tag, true);
  dv.setUint32(2, body.length, true);
  out.set(body, 6);
  return out;
}

/** 칸 묶음 하나(내용이 null이면 그 칸 없음) */
function record(fields: [tag: number, body: Uint8Array | null][]): { r: TlvReader; n: TlvNode } {
  const parts = fields.flatMap(([tag, body]) => (body === null ? [] : [tlv(tag, body)]));
  let size = 0;
  for (const p of parts) size += p.length;
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return { r: new TlvReader(all), n: { tag: 0, start: 0, end: all.length } };
}

const EMPTY = new Uint8Array();
const ON = new Uint8Array([1]);
const OFF = new Uint8Array([0]);
const LONG = new Uint8Array([1, 1]);

describe('TlvReader.flag — 칸 없음·0바이트·1바이트', () => {
  it('칸이 없으면 undefined, 0바이트 칸은 거짓, 1바이트는 그 값', () => {
    const { r, n } = record([
      [0x0101, EMPTY],
      [0x0102, OFF],
      [0x0103, ON],
    ]);
    expect(r.flag(r.firstSafe(n, 0x0100))).toBeUndefined();
    expect(r.flag(r.firstSafe(n, 0x0101))).toBe(false);
    expect(r.flag(r.firstSafe(n, 0x0102))).toBe(false);
    expect(r.flag(r.firstSafe(n, 0x0103))).toBe(true);
  });
});

describe('카메라 — 기본이 참인 원근 칸과 기본이 거짓인 두 점 투시 칸', () => {
  const camera = (perspective: Uint8Array | null, twoPoint: Uint8Array | null) => {
    const { r, n } = record([
      [TAG.CAMERA_PERSPECTIVE, perspective],
      [TAG.CAMERA_TWO_POINT, twoPoint],
    ]);
    const warns: string[] = [];
    const cam = readCamera(r, n, (m) => warns.push(m));
    expect(warns).toEqual([]);
    return cam!;
  };

  it('원근 칸이 0바이트면 칸 없음과 같이 원근(평행 투영으로 바뀌지 않음)', () => {
    expect(camera(null, null).perspective).toBe(true);
    expect(camera(EMPTY, null).perspective).toBe(true);
    expect(camera(OFF, null).perspective).toBe(false);
  });

  it('두 점 투시 칸이 0바이트면 칸 없음과 같이 거짓', () => {
    expect(camera(null, null).twoPoint).toBe(false);
    expect(camera(null, EMPTY).twoPoint).toBe(false);
    expect(camera(null, ON).twoPoint).toBe(true);
  });
});

describe('그림자 네 깃발 — 길이 1일 때만 쓰고 아니면 기본값 그대로', () => {
  const FLAGS = [
    ['display', TAG.SHADOW_DISPLAY],
    ['onFaces', TAG.SHADOW_ON_FACES],
    ['onGround', TAG.SHADOW_ON_GROUND],
    ['useSun', TAG.SHADOW_USE_SUN],
  ] as const;

  for (const [key, tag] of FLAGS) {
    it(`${key}: 0바이트·2바이트 칸은 칸 없음과 같고 1바이트는 그 값`, () => {
      const read = (body: Uint8Array | null): unknown => {
        const { r, n } = record([[tag, body]]);
        return readShadowInfo(r, n)[key];
      };
      expect(read(null)).toBeUndefined();
      expect(read(EMPTY)).toBeUndefined();
      expect(read(LONG)).toBeUndefined();
      expect(read(ON)).toBe(true);
      expect(read(OFF)).toBe(false);
    });
  }
});

function sources(): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const walk = (dir: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (p.endsWith('.ts')) out.set(p.slice(SRC.length + 1), readFileSync(p, 'utf8').split('\n'));
    }
  };
  walk(SRC);
  return out;
}

/** 0바이트 칸의 거짓이 칸 없음과 같은 그림을 내는 꼴(기본이 거짓인 칸) */
const SAFE: [form: RegExp, why: string][] = [
  [/\w\.flag\([^;]*\)\s*\?\?\s*false/, '`?? false` — 칸 없음도 거짓'],
  [/!\w+\.flag\(/, '`!flag` — 칸 없음도 참(숨김 아님)'],
  [/if \(\w+\.flag\(/, '참일 때만 씀 — 칸 없음도 쓰지 않음'],
  [/alignedNode\.end - alignedNode\.start === 1\) d\.alignedText = \w+\.flag\(alignedNode\) === true/, '길이 1일 때만(422차)'],
  [/set\('dimAlignedText', \w+\.flag\(/, '화면은 `alignedText === true`일 때만 정렬 — false = 칸 없음'],
];

describe('정적 가드 — src의 `.flag(` 자리', () => {
  const src = sources();

  it('`.flag(`를 쓰는 줄은 모두 기본이 거짓인 꼴이고 `?? true`는 없다', () => {
    const lines: string[] = [];
    for (const [file, text] of src) text.forEach((line, i) => /\.flag\(/.test(line) && lines.push(`${file}:${i + 1}: ${line.trim()}`));
    expect(lines.some((l) => l.includes('CAMERA_TWO_POINT'))).toBe(true);
    expect(lines.filter((l) => !SAFE.some(([form]) => form.test(l)))).toEqual([]);
    expect(lines.filter((l) => /\.flag\([^;]*\?\?\s*true/.test(l))).toEqual([]);
  });

  it('기본이 참인 TLV 깃발(카메라 원근·장면 애니메이션 포함)은 0바이트를 참으로 읽는다', () => {
    const root = src.get('vffroot.ts')!.join('\n');
    expect(root).toContain('p ? p.end === p.start || r.b[p.start] !== 0 : true');
    expect(root).toContain('!inAnim || inAnim.end === inAnim.start || r.b[inAnim.start] !== 0');
    expect(root).toContain('n && n.end - n.start === 1 ? r.b[n.start] !== 0 : undefined');
  });

  it('치수 정렬은 참일 때만 — 모형 기본 정렬 칸의 0바이트 false가 칸 없음과 같은 그림', () => {
    expect(src.get(join('app', 'annotations.ts'))!.join('\n')).toContain('if (o.alignedText === true) {\n        item.dir = dir;');
  });
});
