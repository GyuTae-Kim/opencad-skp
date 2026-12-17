// 458차: 파일이 준 「범위가 정해진」 재질 값(불투명도 0~1, 색 칸 0~255, 무늬 크기 > 0)이
// 범위 밖·비유한일 때 그 값이 부호·크기 그대로 그림에 들어가지 않는지 센다(NC 434~436차 꼴).
// 코드: src/materials.ts parseMaterialXml — 알파는 useTrans=1이고 0 < trans ≤ 1일 때만(512차부터 trans 1도)
// max(0.15, 1 − trans)(511차부터 — trans는 투명도), 색 칸은 0~255로 자르고 비유한이면 0.8, 무늬 크기는 tileSizeOk 밖이면 1인치.
// 첫 셈 0 — 지금 동작을 가드로 굳힌다(입력 꼴은 tests/pbr.test.ts의 material.xml 머리 그대로).
import { describe, expect, it } from 'vitest';
import { skpToScene } from '../../src/index';
import { parseMaterialXml } from '../../src/materials';
import { mfcOf, vffOf, type Model } from '../twowriters';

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
    // 아주 옅은 값(투명도 0.95 — 불투명도 0.05)은 바닥 0.15(설계 — 보이지 않게 되지 않음)
    expect(parseMaterialXml(xml('useTrans="1" trans="0.95" hasTexture="0"'))!.color[3]).toBe(0.15);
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

// 511차: 2021+ material.xml의 trans는 투명도다(알파 = 1 − trans). 510차까지는 trans를 알파로 써, 반투명 재질이 거꾸로(유리 20 %가 80 %) 보였다.
// 근거: SketchUp C API 표준 파일 alpha_material(2026판 — 비공개 참조 해석기의 기대값, 읽기만 함)은 trans="0.65000000000000002"이고
// C API 기대값 alpha(불투명도)가 0.35 — 같은 모형의 3~2020판(CMaterial 투명도 칸)도 0.35다.
describe('511차: material.xml trans는 투명도', () => {
  it('C API 표준 파일의 trans 0.65 → 불투명도 0.35, 이름에 불투명도를 적은 실제 재질도 이름대로', () => {
    expect(parseMaterialXml(xml('colorRed="120" colorGreen="180" colorBlue="220" trans="0.65000000000000002" useTrans="1" hasTexture="0"'))!.color[3]).toBeCloseTo(0.35, 12);
    // 실제 2021+ 파일의 유리 재질(이름의 % = 불투명도): clear 20 % → trans 0.8, frosted 75 % → 0.25, smoke 30 % → 0.7
    const got = ['0.8', '0.25', '0.7'].map((t) => parseMaterialXml(xml(`useTrans="1" trans="${t}" hasTexture="0"`))!.color[3]);
    expect(got.map((a) => Math.round(a * 100) / 100)).toEqual([0.2, 0.75, 0.3]);
  });

  it('같은 반투명 재질을 2021+ 꼴과 2020 이하 꼴로 적으면 같은 불투명도로 그린다', () => {
    const model: Model = {
      materials: [{ name: '유리', rgb: [150, 200, 232], opacity: 0.35 }],
      layers: [{ name: 'Layer0' }],
      root: { pts: [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]], faces: [{ loops: [[0, 1, 2, 3]], mat: 0 }] },
    };
    for (const bytes of [vffOf(model), mfcOf(model)]) {
      const sc = skpToScene(bytes, { name: 't' });
      const stat = (sc.meta!.materialStats as { name: string; color: number[] }[]).find((m) => m.name === '유리')!;
      expect(stat.color[3]).toBeCloseTo(0.35, 12);
      expect(sc.meshes.some((m) => Math.abs((m.color[3] ?? 1) - 0.35) < 1e-12)).toBe(true);
    }
  });
});

// 512차: 불투명도 0(useTrans=1·trans=1 — 투명도 1)인 재질은 두 꼴 모두 꽉 찬 불투명(알파 1)으로 그렸다. 불투명도 0.05(투명도 0.95)는 바닥 0.15인데
// 그보다 더 투명한 0만 거꾸로 막힌 면이었다(해석기가 0 < 불투명도일 때만 알파를 썼다). SketchUp 도움말 「Editing Materials」: 불투명도
// 「0 is fully transparent」 — 그래서 불투명도 0도 0.05처럼 바닥 0.15(458차 설계 — 보이지 않게 되지는 않음). 투명도 0~1 밖은 그대로 불투명(458차 범위).
describe('512차: 불투명도 0(투명도 1) 재질', () => {
  it('material.xml trans 1은 바닥 0.15 — useTrans 0·1 초과(범위 밖)는 그대로 불투명', () => {
    expect(parseMaterialXml(xml('useTrans="1" trans="1" hasTexture="0"'))!.color[3]).toBe(0.15);
    expect(parseMaterialXml(xml('useTrans="1" trans="1.0" hasTexture="0"'))!.color[3]).toBe(0.15);
    expect(parseMaterialXml(xml('useTrans="0" trans="1" hasTexture="0"'))!.color[3]).toBe(1);
    expect(parseMaterialXml(xml('useTrans="1" trans="1.0001" hasTexture="0"'))!.color[3]).toBe(1);
  });

  it.each([
    [0, 0.15],
    [0.05, 0.15],
    [-0.5, 1],
    [1.5, 1],
  ])('불투명도 %s 재질을 2021+ 꼴과 2020 이하 꼴로 적으면 둘 다 알파 %s(재질 목록·그물)', (opacity, want) => {
    const model: Model = {
      materials: [{ name: '유리', rgb: [150, 200, 232], opacity }],
      layers: [{ name: 'Layer0' }],
      root: { pts: [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]], faces: [{ loops: [[0, 1, 2, 3]], mat: 0 }] },
    };
    const got: string[] = [];
    for (const [form, bytes] of [['2021+', vffOf(model)], ['2020 이하', mfcOf(model)]] as const) {
      const sc = skpToScene(bytes, { name: 't' });
      const stat = (sc.meta!.materialStats as { name: string; color: number[] }[]).find((m) => m.name === '유리')!;
      const mesh = sc.meshes.map((m) => m.color[3] ?? 1);
      got.push(`${form} 재질 ${stat.color[3]} 그물 ${mesh.join(',')}`);
    }
    expect(got).toEqual([`2021+ 재질 ${want} 그물 ${want}`, `2020 이하 재질 ${want} 그물 ${want}`]);
  });
});
