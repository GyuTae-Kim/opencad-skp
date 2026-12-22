/**
 * 일부만 읽은 파일의 알림 글(41차 — 해석 워커가 결과와 함께 보낸다, ParseResult.notice). 40차까지는 화면(app.ts noticeDamage)이 만들었다.
 * 파일을 연 뒤에만 쓰는 글이라 첫 화면 JS에 두지 않고 워커 조각에 둔다. 잘렸거나 깨진 파일·한도에 걸린 모형의 글은 예전과 같고,
 * 글로 한 번 저장되며 깨진 옛 판 파일을 고쳐 읽었으면(mfcmend.ts — 40차) "일부만 보입니다" 대신 고쳐 읽었다고 알린다
 * (고쳐 읽고도 잘리거나 멈추거나 건너뛴 곳이 남았으면 예전처럼 일부만 보인다고).
 * 53차: 파일 이름과 경고 끝의 꾸러미 항목 이름은 파일 글 자리로 둔다(filetext.ts — 사전 틀이 맞지 않아 글을 조각내 옮겨도 이름은 그대로).
 */
import type { Scene3d } from 'opencad-viewer3d/types';
import { releaseName, unsupportedVersion } from '../app/edition';
import { fileText, mix } from '../app/filetext';
import { sceneHasGeometry, type EmptyNotice, type ParseNotice } from '../app/protocol';
import { warningParts } from '../app/warntext';

/**
 * 아직 읽지 못하는 아주 옛 판(SketchUp 3보다 옛 판 — app/edition.ts unsupportedVersion)이면 그 알림, 아니면 null.
 * 62차: 61차까지 화면(app.ts openBlob)이 만들던 글을 위 알림들처럼 워커로 옮겨 첫 화면 JS에서 뺐다(글은 같다)
 */
export function unsupportedNotice(scene: Scene3d, name: string): ParseNotice | null {
  const old = unsupportedVersion(scene);
  if (old === null) return null;
  return {
    title: [`아직 읽지 못하는 판입니다: ${releaseName(old)} (${old})`],
    text: mix`"${fileText(name)}" 파일은 SketchUp 3보다 옛 형식으로 저장되어 있습니다. 이 뷰어는 SketchUp 3~8·2013~2027 파일을 읽습니다. SketchUp 3 이상(가능하면 2021 이상)에서 다시 저장한 뒤 열어 주세요.`,
  };
}

/** 고쳐 읽은 파일의 경고 머리(src/mfcmodel.ts finishPass가 적는 글 — 시험이 실제로 고쳐 읽은 장면으로 본다) */
export const MENDED_HEAD = '글로 한 번 저장되며 깨진 파일을 고쳐 읽었습니다';

/** 장면의 손상·한도 표시(meta.damaged·meta.limited)와 경고 → 알림(없으면 null). name은 화면이 보이는 파일 이름 */
export function damageNotice(scene: Pick<Scene3d, 'warnings' | 'meta'>, name: string): ParseNotice | null {
  const warns = scene.warnings ?? [];
  const meta = scene.meta ?? {};
  if (meta.damaged === true) {
    const why = warns.find((w) => /잘렸|깨져|깨진/.test(w)) ?? warns[0] ?? '';
    if (why.startsWith(MENDED_HEAD) && !warns.some((w) => w !== why && /잘렸|깨져|깨진|멈췄|읽지 못했|건너뛰었/.test(w)))
      return { title: mix`"${fileText(name)}" 파일을 고쳐 읽었습니다`, text: warningParts(why) };
    // 498차(WCAG 3.1.2): 두 문장을 줄 바꿈으로 가른다 — 번역기가 줄마다 옮긴다(사이트 키트 translate). 전에는 틀 「… 그렸습니다. {0}」이 경고를 자리 값으로 그대로 끼워
    // 다른 언어 화면에 둘째 문장이 한국어로 남았다. 알림 칸은 white-space: normal이라 보이는 글은 같다(빈칸 하나)
    return { title: mix`"${fileText(name)}" 파일의 일부만 보입니다`, text: why ? ['파일이 잘렸거나 깨진 곳이 있어 읽을 수 있는 부분만 그렸습니다.\n', ...warningParts(why)] : ['파일이 잘렸거나 깨진 곳이 있어 읽을 수 있는 부분만 그렸습니다.'] };
  }
  if (meta.limited === true) return { title: ['모형이 너무 커서 일부만 그렸습니다'], text: warningParts(warns.find((w) => /한도/.test(w)) ?? '') };
  return null;
}

/**
 * 그릴 것이 없는 장면의 알림. 해석기가 까닭(경고)을 남겼거나 깨진 파일이면 "열지 못했습니다"와 첫 경고,
 * 깨지지 않은 SketchUp 파일인데 형상이 없으면 빈 모형이라고 알린다(SketchUp도 빈 화면으로 연다 —
 * 정의만 있고 놓인 것이 없으면 그 수를 함께). 53차: 52차까지 화면(app/protocol.ts)이 만들던 것을 위 알림처럼 워커로 옮기고(첫 화면 JS에서 뺀다),
 * 파일 이름·경고 끝의 꾸러미 항목 이름은 파일 글 자리로 둔다
 */
export function emptySceneNotice(s: Pick<Scene3d, 'warnings' | 'meta'>, name: string): EmptyNotice {
  const meta = (s.meta ?? {}) as { damaged?: boolean; version?: string; definitions?: number };
  const why = s.warnings?.[0];
  if (why || meta.damaged || !meta.version)
    return { kind: 'error', title: mix`"${fileText(name)}" 파일을 열지 못했습니다`, text: why ? warningParts(why) : ['그릴 면이나 모서리를 찾지 못했습니다.'] };
  const defs = meta.definitions ?? 0;
  return {
    kind: 'info',
    title: mix`"${fileText(name)}" 모형이 비어 있습니다`,
    text: [
      defs
        ? `SketchUp 파일은 맞지만 모형에 놓인 형상이 없습니다(컴포넌트 정의 ${defs.toLocaleString('en-US')}개는 있지만 하나도 놓이지 않았습니다).`
        : 'SketchUp 파일은 맞지만 그릴 면·모서리가 없습니다. SketchUp에서 형상을 넣고 저장했는지 확인해 주세요.',
    ],
  };
}

/** 무엇을 켜면 보이는지 — 차례 = 숨은 까닭(1 숨긴 형상 · 2 숨긴 개체 · 3 둘 다) */
const HIDDEN_HOW = [
  '',
  '패널 "태그·재질" 탭의 "숨긴 형상 보기"를 켜면 보입니다.',
  '패널 "태그·재질" 탭의 "숨긴 개체 보기"를 켜면 보입니다.',
  '패널 "태그·재질" 탭의 "숨긴 형상 보기"와 "숨긴 개체 보기"를 켜면 보입니다.',
];

/**
 * 311차(빈 상태 견딤): 그릴 것은 있지만 모두 숨긴 형상(meta.extraItems.hidden — 부드러운 모서리 soft와 함께 화면이 처음에 숨긴다, app/doc.ts itemVisible)인
 * 장면의 안내, 아니면 null. 화면은 문서를 열지만 3D 보기가 빈 채다 — 전에는 알림 없이 빈 화면이었다(「숨긴 형상 보기」 칸은 패널을 열어야 보이고 휴대폰은 닫힌 시트).
 * 무엇이 없는지(보이는 형상)와 어떻게 보는지(「숨긴 형상 보기」)를 빈 모형 안내와 같은 꼴(info)로 알린다. 파일 이름은 파일 글 자리.
 * 552차: 모형 스타일이 숨긴 형상·숨긴 개체를 보이면 처음부터 보이므로 그것은 빼고 보고, 글은 켤 칸의 이름(숨긴 까닭 — SkpExtraItems.hiddenWhy)을 적는다
 */
export function hiddenOnlyNotice(s: Scene3d, name: string): EmptyNotice | null {
  const m = s.meta as { extraItems?: { hidden?: unknown; hiddenWhy?: unknown; soft?: unknown }; style?: { hiddenGeometry?: unknown; hiddenObjects?: unknown } } | undefined;
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  const why = list(m?.extraItems?.hiddenWhy);
  // 스타일이 켜 둔 보기의 까닭은 뺀다(화면 app/doc.ts whyShown과 같은 판정)
  const shown = (m?.style?.hiddenGeometry === true ? 1 : 0) | (m?.style?.hiddenObjects === true ? 2 : 0);
  const off = new Set(list(m?.extraItems?.soft));
  let need = 0;
  list(m?.extraItems?.hidden).forEach((id, i) => {
    const left = Number(why[i] ?? 1) & ~shown;
    if (left) off.add(id);
    need |= left;
  });
  if (!need) return null;
  const on = (item: { id: string }): boolean => !off.has(item.id);
  if (sceneHasGeometry({ ...s, meshes: s.meshes.filter(on), lines: s.lines.filter(on), points: s.points?.filter(on) })) return null;
  return { kind: 'info', title: mix`"${fileText(name)}" 모형의 형상이 모두 숨겨져 있습니다`, text: [HIDDEN_HOW[need]!] };
}
