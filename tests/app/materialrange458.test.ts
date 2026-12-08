// 458차: 파일이 준 「범위가 정해진」 재질 값(불투명도 0~1, 색 칸 0~255, 무늬 크기 > 0)이
// 범위 밖·비유한일 때 그 값이 부호·크기 그대로 그림에 들어가지 않는지 센다(NC 434~436차 꼴).
// 코드: src/materials.ts parseMaterialXml — 알파는 useTrans=1이고 0 < trans < 1일 때만
// max(0.15, trans), 색 칸은 0~255로 자르고 비유한이면 0.8, 무늬 크기는 tileSizeOk 밖이면 1인치.
// 첫 셈 0 — 지금 동작을 가드로 굳힌다(입력 꼴은 tests/pbr.test.ts의 material.xml 머리 그대로).
import { describe, expect, it } from 'vitest';
import { parseMaterialXml } from '../../src/materials';

const xml = (attrs: string, inner = ''): string =>
  `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>\n<materialDocument>\n  <mat:material name="m" ${attrs}>\n${inner}  </mat:material>\n</materialDocument>\n`;

const texture = (x: string, y: string): string =>
  `    <mat:texture textureFilename="a.png" xScale="${x}" yScale="${y}" />\n`;

describe('재질 값 범위 밖(458차)', () => {
  it('입력이 실제 재질로 읽힌다 — 대조(정상 값은 그대로)', () => {
    const m = parseMaterialXml(xml('colorRed="128" colorGreen="64" colorBlue="32" useTrans="1" trans="0.5" hasTexture="0"'));
    expect(m).not.toBeNull();
    expect(m!.name).toBe('m');
    expect(m!.color[0]).toBeCloseTo(128 / 255, 12);
    expect(m!.color[1]).toBeCloseTo(64 / 255, 12);
    expect(m!.color[2]).toBeCloseTo(32 / 255, 12);
    expect(m!.color[3]).toBe(0.5);
    // 아주 옅은 값은 바닥 0.15(설계 — 보이지 않게 되지 않음)
    expect(parseMaterialXml(xml('useTrans="1" trans="0.05" hasTexture="0"'))!.color[3]).toBe(0.15);
  });

  it('불투명도 0~1 밖·비유한은 알파로 쓰지 않고 불투명(1)', () => {
    const bad: string[] = [];
    for (const t of ['-0.5', '-1', '1.5', '2', '1e400', '-1e400', 'abc', '']) {
      const m = parseMaterialXml(xml(`colorRed="10" colorGreen="20" colorBlue="30" useTrans="1" trans="${t}" hasTexture="0"`));
      const a = m?.color[3];
      if (m?.name !== 'm' || a !== 1) bad.push(`${t}→${a}`);
    }
    expect(bad).toEqual([]);
    // useTrans가 1이 아니면 trans가 범위 안이어도 불투명
    expect(parseMaterialXml(xml('useTrans="0" trans="0.5" hasTexture="0"'))!.color[3]).toBe(1);
  });

  it('색 칸 0~255 밖은 잘리고 비유한·빠짐은 기본 0.8 — 늘 0~1', () => {
    const m = parseMaterialXml(xml('colorRed="-20" colorGreen="300" colorBlue="x" hasTexture="0"'))!;
    expect(m.color.slice(0, 3)).toEqual([0, 1, 0.8]);
    const none = parseMaterialXml(xml('hasTexture="0"'))!;
    expect(none.color).toEqual([0.8, 0.8, 0.8, 1]);
    const out: string[] = [];
    for (const v of ['-1e400', '1e400', '-0.5', '256', '9999']) {
      const c = parseMaterialXml(xml(`colorRed="${v}" hasTexture="0"`))!.color[0];
      if (!(Number.isFinite(c) && c >= 0 && c <= 1)) out.push(`${v}→${c}`);
    }
    expect(out).toEqual([]);
  });

  it('무늬 크기 0·음수·수 아님은 1인치 — 정상 값은 그대로', () => {
    const ok = parseMaterialXml(xml('hasTexture="1"', texture('23.5', '13.25')))!;
    expect(ok.texture).toBeDefined();
    expect([ok.texture!.width, ok.texture!.height]).toEqual([23.5, 13.25]);
    const bad: string[] = [];
    for (const [x, y] of [['0', '0'], ['-2', '-3'], ['a', ''], ['1e400', '-1e400']]) {
      const t = parseMaterialXml(xml('hasTexture="1"', texture(x, y)))!.texture;
      if (!t || t.width !== 1 || t.height !== 1) bad.push(`${x},${y}→${t?.width},${t?.height}`);
    }
    expect(bad).toEqual([]);
  });
});
