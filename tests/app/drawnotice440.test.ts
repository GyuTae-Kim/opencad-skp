/**
 * 440차(NC 418·420·421차 꼴): 그리지 않을(뺄) 형상 묶음에 그리기 알림(「… 그렸습니다」·「… 칠했습니다」·「… 썼습니다」)이
 * 「… 그리지 않았습니다」와 함께 붙는지 — 셈 0 가드.
 * 앱은 코어 checkScene이 모은 sceneIssues를 거르지 않고 정보 탭 경고 줄(coreIssueText — app.ts d.coreIssues → infotab.ts)로 잇는다.
 * 코어가 놓을 자리(placement — 원점·변환·positions가 깨짐)로 묶음을 빼면 그 묶음의 굵기·크기·법선·색·재질·기준점 알림은 없어야 한다.
 */
import { describe, expect, it } from 'vitest';
import { checkScene, type Scene3d, type SceneIssue } from 'opencad-viewer3d';
import { CORE_ISSUE_TEXT, coreIssueText } from '../../src/app/warntext';

type Code = keyof typeof CORE_ISSUE_TEXT;
const CODES = Object.keys(CORE_ISSUE_TEXT) as Code[];
/** 그렸다·칠했다·썼다고 알리는 코드(묶음을 그린다는 알림) */
const DRAW_TEXT = /그렸습니다|칠했습니다|썼습니다/;
const DRAW_CODES = CODES.filter((c) => DRAW_TEXT.test(CORE_ISSUE_TEXT[c]));

const seg = (): Float32Array => new Float32Array([0, 0, 0, 1, 0, 0]);
const tri = (): Float32Array => new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
const BAD_ORIGIN = [Number.NaN, 0, 0];
const BAD_MATRIX = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, Number.NaN, 0, 0, 1];
const BAD_RGBA = [Number.NaN, 0, 0, 1];

/** 그리기 쪽도 깨진(굵기·크기·법선·색·재질·기준점) 묶음에 놓을 자리까지 깨진 것 다섯과, 그리기 쪽만 깨진 대조 셋 */
function scene(): Scene3d {
  const meshDraw = {
    indices: new Uint32Array([0, 1, 2]),
    normals: new Float32Array(1),
    colors: new Float32Array(1),
    uvs: new Float32Array(1),
    color: BAD_RGBA,
    roughness: Number.NaN,
    billboard: { origin: BAD_ORIGIN },
  };
  return {
    name: 't',
    units: 'mm',
    meshes: [
      { id: 'M', positions: tri(), origin: BAD_ORIGIN, ...meshDraw },
      { id: 'M2', positions: tri(), matrix: BAD_MATRIX, ...meshDraw },
      { id: 'Mc', positions: tri(), indices: new Uint32Array([0, 1, 2]), normals: new Float32Array(1), color: [0.5, 0.5, 0.5, 1] },
    ],
    lines: [
      { id: 'L', positions: seg(), origin: BAD_ORIGIN, width: Number.NaN, color: BAD_RGBA, colors: new Float32Array(1) },
      { id: 'L2', positions: [0, 0, 0, 1, 0, 0], width: Number.NaN },
      { id: 'Lc', positions: seg(), width: Number.NaN },
    ],
    points: [
      { id: 'P', positions: new Float32Array([0, 0, 0]), origin: BAD_ORIGIN, size: Number.NaN, color: BAD_RGBA },
      { id: 'Pc', positions: new Float32Array([0, 0, 0]), size: Number.NaN },
    ],
  } as unknown as Scene3d;
}

describe('뺀 형상 묶음에 그리기 알림이 함께 붙지 않음(440차 — NC 418·420·421 꼴 가드)', () => {
  it('그리기 알림 코드는 여덟(코어 알림 종류가 늘면 여기서 다시 셈)', () => {
    expect(DRAW_CODES).toEqual(['billboard', 'normals', 'colors', 'uvs', 'color', 'material', 'width', 'size']);
  });

  it('놓을 자리로 뺀 묶음 다섯에 그리기 알림 0 — 그 묶음 알림은 placement 하나씩', () => {
    const { scene: out, issues } = checkScene(scene());
    const removed = new Set(issues.filter((i) => i.code === 'placement').map((i) => i.id));
    expect([...removed].sort()).toEqual(['L', 'L2', 'M', 'M2', 'P']);
    const both = issues.filter((i) => removed.has(i.id) && i.code !== 'placement');
    expect(both).toEqual([]);
    for (const id of removed) expect(issues.filter((i) => i.id === id)).toHaveLength(1);
    const kept = [...out.meshes, ...out.lines, ...(out.points ?? [])].map((x) => x.id).sort();
    expect(kept).toEqual(['Lc', 'Mc', 'Pc']);
  });

  it('대조: 놓을 자리가 멀쩡하면 그리기 알림이 그대로(굵기 1·크기 4·평면 음영)', () => {
    const { scene: out, issues } = checkScene(scene());
    const draw = (id: string): string[] => issues.filter((i) => i.id === id && DRAW_CODES.includes(i.code as Code)).map((i) => i.code);
    expect(draw('Lc')).toEqual(['width']);
    expect(draw('Pc')).toEqual(['size']);
    expect(draw('Mc')).toEqual(['normals']);
    expect(out.lines.find((l) => l.id === 'Lc')?.width).toBe(1);
    expect(out.points?.find((p) => p.id === 'Pc')?.size).toBe(4);
  });

  it('정보 탭 경고 줄 글: 뺀 묶음은 「그리지 않았습니다」만, 「그렸습니다·칠했습니다·썼습니다」는 대조 셋에만', () => {
    const { issues } = checkScene(scene());
    const removedIds = new Set(issues.filter((i) => i.code === 'placement').map((i) => i.id));
    const lines = (pick: (i: SceneIssue) => boolean): string[] => issues.filter(pick).map((i) => coreIssueText(i));
    const removedLines = lines((i) => removedIds.has(i.id));
    expect(removedLines).toHaveLength(5);
    for (const t of removedLines) expect(t).toBe('3D 보기: 놓을 자리(원점·변환)가 깨진 형상 묶음을 그리지 않았습니다');
    expect(removedLines.filter((t) => DRAW_TEXT.test(t))).toHaveLength(0);
    expect(lines((i) => !removedIds.has(i.id)).filter((t) => DRAW_TEXT.test(t))).toHaveLength(3);
  });
});
